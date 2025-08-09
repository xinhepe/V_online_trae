const express = require('express');
const { body, validationResult } = require('express-validator');
const { getDatabase } = require('../database/init');
const { authenticate, checkAIQuota, incrementAIQuota } = require('../middleware/auth');
const { aiLimiter } = require('../middleware/rateLimiter');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { TaskQueue } = require('../services/redis');
const logger = require('../utils/logger');
const axios = require('axios');

const router = express.Router();
const aiQueue = new TaskQueue('ai_queue');

// DeepSeek API配置
const DEEPSEEK_API_URL = process.env.DEEPSEEK_API_URL || 'https://api.deepseek.com';
const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY;

// AI请求验证规则
const aiRequestValidation = [
  body('message')
    .isLength({ min: 1, max: 2000 })
    .trim()
    .withMessage('Message must be 1-2000 characters'),
  body('context')
    .optional()
    .isObject()
    .withMessage('Context must be an object'),
  body('type')
    .isIn(['chat', 'analyze', 'optimize', 'debug', 'explain'])
    .withMessage('Type must be one of: chat, analyze, optimize, debug, explain')
];

// 代码分析验证规则
const codeAnalysisValidation = [
  body('file_id')
    .isInt({ min: 1 })
    .withMessage('File ID must be a positive integer'),
  body('analysis_type')
    .isIn(['syntax', 'logic', 'performance', 'style', 'security'])
    .withMessage('Analysis type must be one of: syntax, logic, performance, style, security')
];

// AI聊天
router.post('/chat', authenticate, aiLimiter, checkAIQuota, aiRequestValidation, asyncHandler(async (req, res) => {
  // 检查验证错误
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError('Validation failed', 400, 'VALIDATION_ERROR');
  }
  
  const { message, context = {}, type = 'chat' } = req.body;
  const db = getDatabase();
  
  // 创建AI聊天记录
  const chatId = await new Promise((resolve, reject) => {
    const sql = `
      INSERT INTO ai_chat_records (
        user_id, message, context, type, status, created_at
      )
      VALUES (?, ?, ?, ?, 'pending', CURRENT_TIMESTAMP)
    `;
    
    db.run(sql, [
      req.user.id,
      message,
      JSON.stringify(context),
      type
    ], function(err) {
      if (err) {
        reject(err);
      } else {
        resolve(this.lastID);
      }
    });
  });
  
  try {
    // 构建AI请求
    const aiRequest = await buildAIRequest(message, context, type, req.user.id);
    
    // 调用DeepSeek API
    const response = await axios.post(`${DEEPSEEK_API_URL}/v1/chat/completions`, aiRequest, {
      headers: {
        'Authorization': `Bearer ${DEEPSEEK_API_KEY}`,
        'Content-Type': 'application/json'
      },
      timeout: 30000
    });
    
    const aiResponse = response.data.choices[0].message.content;
    const tokensUsed = response.data.usage?.total_tokens || 0;
    
    // 更新聊天记录
    await new Promise((resolve, reject) => {
      const sql = `
        UPDATE ai_chat_records 
        SET response = ?, status = 'success', tokens_used = ?, completed_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `;
      
      db.run(sql, [aiResponse, tokensUsed, chatId], (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
    
    // 增加AI配额使用量
    await incrementAIQuota(req.user.id);
    
    logger.aiLog('AI chat completed', {
      chatId,
      userId: req.user.id,
      type,
      tokensUsed,
      messageLength: message.length,
      responseLength: aiResponse.length
    });
    
    res.json({
      success: true,
      data: {
        chat_id: chatId,
        response: aiResponse,
        tokens_used: tokensUsed
      }
    });
    
  } catch (error) {
    // 更新聊天记录为失败状态
    await new Promise((resolve, reject) => {
      const sql = `
        UPDATE ai_chat_records 
        SET status = 'failed', error_message = ?, completed_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `;
      
      db.run(sql, [error.message, chatId], (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
    
    logger.error('AI chat failed', {
      chatId,
      userId: req.user.id,
      error: error.message,
      type
    });
    
    throw new AppError('AI service temporarily unavailable', 503, 'AI_SERVICE_ERROR');
  }
}));

// 代码分析
router.post('/analyze', authenticate, aiLimiter, checkAIQuota, codeAnalysisValidation, asyncHandler(async (req, res) => {
  // 检查验证错误
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError('Validation failed', 400, 'VALIDATION_ERROR');
  }
  
  const { file_id, analysis_type } = req.body;
  const db = getDatabase();
  
  // 获取文件信息
  const file = await new Promise((resolve, reject) => {
    const sql = `
      SELECT f.*, p.user_id, p.language, p.is_public
      FROM files f
      JOIN projects p ON f.project_id = p.id
      WHERE f.id = ?
    `;
    
    db.get(sql, [file_id], (err, file) => {
      if (err) reject(err);
      else resolve(file);
    });
  });
  
  if (!file) {
    throw new AppError('File not found', 404, 'FILE_NOT_FOUND');
  }
  
  // 检查访问权限
  if (!file.is_public && file.user_id !== req.user.id) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  // 创建AI聊天记录
  const chatId = await new Promise((resolve, reject) => {
    const sql = `
      INSERT INTO ai_chat_records (
        user_id, message, context, type, status, created_at
      )
      VALUES (?, ?, ?, 'analyze', 'pending', CURRENT_TIMESTAMP)
    `;
    
    const context = {
      file_id,
      analysis_type,
      language: file.language,
      file_name: file.name
    };
    
    db.run(sql, [
      req.user.id,
      `Analyze ${analysis_type} for file: ${file.name}`,
      JSON.stringify(context)
    ], function(err) {
      if (err) {
        reject(err);
      } else {
        resolve(this.lastID);
      }
    });
  });
  
  try {
    // 构建代码分析请求
    const analysisPrompt = buildAnalysisPrompt(file, analysis_type);
    
    const aiRequest = {
      model: 'deepseek-coder',
      messages: [
        {
          role: 'system',
          content: getAnalysisSystemPrompt(analysis_type, file.language)
        },
        {
          role: 'user',
          content: analysisPrompt
        }
      ],
      temperature: 0.1,
      max_tokens: 2000
    };
    
    // 调用DeepSeek API
    const response = await axios.post(`${DEEPSEEK_API_URL}/v1/chat/completions`, aiRequest, {
      headers: {
        'Authorization': `Bearer ${DEEPSEEK_API_KEY}`,
        'Content-Type': 'application/json'
      },
      timeout: 30000
    });
    
    const analysisResult = response.data.choices[0].message.content;
    const tokensUsed = response.data.usage?.total_tokens || 0;
    
    // 更新聊天记录
    await new Promise((resolve, reject) => {
      const sql = `
        UPDATE ai_chat_records 
        SET response = ?, status = 'success', tokens_used = ?, completed_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `;
      
      db.run(sql, [analysisResult, tokensUsed, chatId], (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
    
    // 增加AI配额使用量
    await incrementAIQuota(req.user.id);
    
    logger.aiLog('Code analysis completed', {
      chatId,
      userId: req.user.id,
      fileId: file_id,
      analysisType: analysis_type,
      tokensUsed
    });
    
    res.json({
      success: true,
      data: {
        chat_id: chatId,
        analysis: analysisResult,
        analysis_type,
        file_name: file.name,
        tokens_used: tokensUsed
      }
    });
    
  } catch (error) {
    // 更新聊天记录为失败状态
    await new Promise((resolve, reject) => {
      const sql = `
        UPDATE ai_chat_records 
        SET status = 'failed', error_message = ?, completed_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `;
      
      db.run(sql, [error.message, chatId], (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
    
    logger.error('Code analysis failed', {
      chatId,
      userId: req.user.id,
      fileId: file_id,
      error: error.message
    });
    
    throw new AppError('AI analysis service temporarily unavailable', 503, 'AI_SERVICE_ERROR');
  }
}));

// 获取AI聊天历史
router.get('/history', authenticate, asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, type } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);
  const db = getDatabase();
  
  // 构建查询条件
  let whereClause = 'WHERE user_id = ?';
  const params = [req.user.id];
  
  if (type) {
    whereClause += ' AND type = ?';
    params.push(type);
  }
  
  // 获取聊天历史
  const chatHistory = await new Promise((resolve, reject) => {
    const sql = `
      SELECT id, message, response, type, status, tokens_used, 
             created_at, completed_at
      FROM ai_chat_records
      ${whereClause}
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?
    `;
    
    db.all(sql, [...params, parseInt(limit), offset], (err, records) => {
      if (err) reject(err);
      else resolve(records);
    });
  });
  
  // 获取总数
  const total = await new Promise((resolve, reject) => {
    const countSql = `
      SELECT COUNT(*) as count 
      FROM ai_chat_records
      ${whereClause}
    `;
    
    db.get(countSql, params, (err, result) => {
      if (err) reject(err);
      else resolve(result.count);
    });
  });
  
  res.json({
    success: true,
    data: {
      chats: chatHistory,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    }
  });
}));

// 获取AI使用统计
router.get('/stats', authenticate, asyncHandler(async (req, res) => {
  const db = getDatabase();
  
  // 获取用户AI使用统计
  const stats = await new Promise((resolve, reject) => {
    const sql = `
      SELECT 
        COUNT(*) as total_requests,
        COUNT(CASE WHEN status = 'success' THEN 1 END) as successful_requests,
        COUNT(CASE WHEN status = 'failed' THEN 1 END) as failed_requests,
        SUM(CASE WHEN status = 'success' THEN tokens_used ELSE 0 END) as total_tokens,
        COUNT(CASE WHEN type = 'chat' THEN 1 END) as chat_requests,
        COUNT(CASE WHEN type = 'analyze' THEN 1 END) as analysis_requests,
        COUNT(CASE WHEN DATE(created_at) = DATE('now') THEN 1 END) as today_requests
      FROM ai_chat_records
      WHERE user_id = ?
    `;
    
    db.get(sql, [req.user.id], (err, stats) => {
      if (err) reject(err);
      else resolve(stats);
    });
  });
  
  // 获取今日配额使用情况
  const quotaInfo = await new Promise((resolve, reject) => {
    const sql = `
      SELECT ai_quota_used, ai_quota_date
      FROM users
      WHERE id = ?
    `;
    
    db.get(sql, [req.user.id], (err, user) => {
      if (err) reject(err);
      else resolve(user);
    });
  });
  
  const today = new Date().toISOString().split('T')[0];
  const quotaUsed = quotaInfo.ai_quota_date === today ? quotaInfo.ai_quota_used : 0;
  const quotaLimit = req.user.is_member ? 
    parseInt(process.env.AI_MEMBER_DAILY_QUOTA) || 100 : 
    parseInt(process.env.AI_FREE_DAILY_QUOTA) || 10;
  
  res.json({
    success: true,
    data: {
      usage_stats: {
        total_requests: stats.total_requests || 0,
        successful_requests: stats.successful_requests || 0,
        failed_requests: stats.failed_requests || 0,
        total_tokens: stats.total_tokens || 0,
        chat_requests: stats.chat_requests || 0,
        analysis_requests: stats.analysis_requests || 0,
        today_requests: stats.today_requests || 0
      },
      quota_info: {
        used: quotaUsed,
        limit: quotaLimit,
        remaining: Math.max(0, quotaLimit - quotaUsed),
        reset_date: today
      }
    }
  });
}));

// 删除AI聊天记录
router.delete('/history/:id', authenticate, asyncHandler(async (req, res) => {
  const chatId = parseInt(req.params.id);
  const db = getDatabase();
  
  // 检查聊天记录权限
  const chatRecord = await new Promise((resolve, reject) => {
    db.get(
      'SELECT user_id FROM ai_chat_records WHERE id = ?',
      [chatId],
      (err, record) => {
        if (err) reject(err);
        else resolve(record);
      }
    );
  });
  
  if (!chatRecord) {
    throw new AppError('Chat record not found', 404, 'CHAT_NOT_FOUND');
  }
  
  if (chatRecord.user_id !== req.user.id) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  // 删除聊天记录
  await new Promise((resolve, reject) => {
    db.run('DELETE FROM ai_chat_records WHERE id = ?', [chatId], (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
  
  logger.aiLog('AI chat record deleted', {
    chatId,
    userId: req.user.id
  });
  
  res.json({
    success: true,
    message: 'Chat record deleted successfully'
  });
}));

// 辅助函数：构建AI请求
async function buildAIRequest(message, context, type, userId) {
  const systemPrompts = {
    chat: 'You are a helpful AI assistant specializing in Verilog and VHDL hardware description languages. Provide clear, accurate, and helpful responses.',
    analyze: 'You are an expert code analyzer for Verilog and VHDL. Analyze the provided code and give detailed insights.',
    optimize: 'You are a hardware design optimization expert. Suggest improvements for better performance, area, or power consumption.',
    debug: 'You are a debugging expert for Verilog and VHDL. Help identify and fix issues in the code.',
    explain: 'You are an educational AI that explains Verilog and VHDL concepts clearly and comprehensively.'
  };
  
  const messages = [
    {
      role: 'system',
      content: systemPrompts[type] || systemPrompts.chat
    }
  ];
  
  // 添加上下文信息
  if (context.project_id) {
    const db = getDatabase();
    const project = await new Promise((resolve, reject) => {
      db.get('SELECT name, language FROM projects WHERE id = ?', [context.project_id], (err, project) => {
        if (err) reject(err);
        else resolve(project);
      });
    });
    
    if (project) {
      messages.push({
        role: 'system',
        content: `Context: Working on project "${project.name}" using ${project.language.toUpperCase()}.`
      });
    }
  }
  
  messages.push({
    role: 'user',
    content: message
  });
  
  return {
    model: 'deepseek-coder',
    messages,
    temperature: type === 'analyze' ? 0.1 : 0.7,
    max_tokens: 2000
  };
}

// 辅助函数：构建代码分析提示
function buildAnalysisPrompt(file, analysisType) {
  const prompts = {
    syntax: `Please analyze the syntax of this ${file.language.toUpperCase()} code and identify any syntax errors or warnings:\n\n${file.content}`,
    logic: `Please analyze the logic of this ${file.language.toUpperCase()} code and identify potential logical issues or improvements:\n\n${file.content}`,
    performance: `Please analyze this ${file.language.toUpperCase()} code for performance optimization opportunities:\n\n${file.content}`,
    style: `Please review the coding style of this ${file.language.toUpperCase()} code and suggest improvements:\n\n${file.content}`,
    security: `Please analyze this ${file.language.toUpperCase()} code for potential security issues or vulnerabilities:\n\n${file.content}`
  };
  
  return prompts[analysisType] || prompts.syntax;
}

// 辅助函数：获取分析系统提示
function getAnalysisSystemPrompt(analysisType, language) {
  const basePrompt = `You are an expert ${language.toUpperCase()} code analyzer.`;
  
  const specificPrompts = {
    syntax: `${basePrompt} Focus on syntax errors, warnings, and compliance with ${language.toUpperCase()} standards.`,
    logic: `${basePrompt} Focus on logical correctness, potential race conditions, and design flaws.`,
    performance: `${basePrompt} Focus on optimization opportunities for better timing, area utilization, and power consumption.`,
    style: `${basePrompt} Focus on code readability, naming conventions, and best practices.`,
    security: `${basePrompt} Focus on potential security vulnerabilities and safe coding practices.`
  };
  
  return specificPrompts[analysisType] || specificPrompts.syntax;
}

module.exports = router;