const express = require('express');
const { body, validationResult } = require('express-validator');
const { getDatabase } = require('../database/init');
const { authenticate } = require('../middleware/auth');
const { convertLimiter } = require('../middleware/rateLimiter');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { TaskQueue } = require('../services/redis');
const logger = require('../utils/logger');
const Docker = require('dockerode');
const fs = require('fs').promises;
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const router = express.Router();
const docker = new Docker();
const convertQueue = new TaskQueue('convert_queue');

// 转换验证规则
const convertValidation = [
  body('source_code')
    .isLength({ min: 1, max: 100000 })
    .withMessage('Source code must be 1-100000 characters'),
  body('source_language')
    .isIn(['verilog', 'vhdl'])
    .withMessage('Source language must be either verilog or vhdl'),
  body('target_language')
    .isIn(['verilog', 'vhdl'])
    .withMessage('Target language must be either verilog or vhdl'),
  body('file_name')
    .optional()
    .isLength({ min: 1, max: 100 })
    .withMessage('File name must be 1-100 characters')
];

// 文件转换验证规则
const fileConvertValidation = [
  body('file_id')
    .isInt({ min: 1 })
    .withMessage('File ID must be a positive integer'),
  body('target_language')
    .isIn(['verilog', 'vhdl'])
    .withMessage('Target language must be either verilog or vhdl'),
  body('save_to_project')
    .optional()
    .isBoolean()
    .withMessage('save_to_project must be a boolean')
];

// 代码转换
router.post('/convert', authenticate, convertLimiter, convertValidation, asyncHandler(async (req, res) => {
  // 检查验证错误
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError('Validation failed', 400, 'VALIDATION_ERROR');
  }
  
  const { source_code, source_language, target_language, file_name } = req.body;
  
  // 检查源语言和目标语言不能相同
  if (source_language === target_language) {
    throw new AppError('Source and target languages cannot be the same', 400, 'SAME_LANGUAGE');
  }
  
  const db = getDatabase();
  
  // 创建转换记录
  const convertId = await new Promise((resolve, reject) => {
    const sql = `
      INSERT INTO conversion_records (
        user_id, source_language, target_language, source_code, 
        file_name, status, created_at
      )
      VALUES (?, ?, ?, ?, ?, 'pending', CURRENT_TIMESTAMP)
    `;
    
    db.run(sql, [
      req.user.id,
      source_language,
      target_language,
      source_code,
      file_name || 'untitled'
    ], function(err) {
      if (err) {
        reject(err);
      } else {
        resolve(this.lastID);
      }
    });
  });
  
  // 添加转换任务到队列
  const taskData = {
    convertId,
    userId: req.user.id,
    sourceCode: source_code,
    sourceLanguage: source_language,
    targetLanguage: target_language,
    fileName: file_name || 'untitled'
  };
  
  await convertQueue.addTask(taskData);
  
  logger.info('Code conversion task queued', {
    convertId,
    userId: req.user.id,
    sourceLanguage: source_language,
    targetLanguage: target_language,
    codeLength: source_code.length
  });
  
  res.status(202).json({
    success: true,
    message: 'Code conversion task queued successfully',
    data: {
      convert_id: convertId,
      status: 'pending'
    }
  });
}));

// 文件转换
router.post('/convert-file', authenticate, convertLimiter, fileConvertValidation, asyncHandler(async (req, res) => {
  // 检查验证错误
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError('Validation failed', 400, 'VALIDATION_ERROR');
  }
  
  const { file_id, target_language, save_to_project = false } = req.body;
  const db = getDatabase();
  
  // 获取文件信息
  const file = await new Promise((resolve, reject) => {
    const sql = `
      SELECT f.*, p.user_id, p.language as project_language, p.is_public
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
  
  // 检查源语言和目标语言不能相同
  if (file.project_language === target_language) {
    throw new AppError('File is already in the target language', 400, 'SAME_LANGUAGE');
  }
  
  // 创建转换记录
  const convertId = await new Promise((resolve, reject) => {
    const sql = `
      INSERT INTO conversion_records (
        user_id, source_language, target_language, source_code, 
        file_name, file_id, save_to_project, status, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', CURRENT_TIMESTAMP)
    `;
    
    db.run(sql, [
      req.user.id,
      file.project_language,
      target_language,
      file.content,
      file.name,
      file_id,
      save_to_project ? 1 : 0
    ], function(err) {
      if (err) {
        reject(err);
      } else {
        resolve(this.lastID);
      }
    });
  });
  
  // 添加转换任务到队列
  const taskData = {
    convertId,
    userId: req.user.id,
    sourceCode: file.content,
    sourceLanguage: file.project_language,
    targetLanguage: target_language,
    fileName: file.name,
    fileId: file_id,
    projectId: file.project_id,
    saveToProject: save_to_project
  };
  
  await convertQueue.addTask(taskData);
  
  logger.info('File conversion task queued', {
    convertId,
    userId: req.user.id,
    fileId: file_id,
    sourceLanguage: file.project_language,
    targetLanguage: target_language,
    saveToProject: save_to_project
  });
  
  res.status(202).json({
    success: true,
    message: 'File conversion task queued successfully',
    data: {
      convert_id: convertId,
      status: 'pending'
    }
  });
}));

// 获取转换状态
router.get('/convert/:id/status', authenticate, asyncHandler(async (req, res) => {
  const convertId = parseInt(req.params.id);
  const db = getDatabase();
  
  // 获取转换记录
  const convertRecord = await new Promise((resolve, reject) => {
    const sql = `
      SELECT cr.*, f.name as original_file_name, p.name as project_name
      FROM conversion_records cr
      LEFT JOIN files f ON cr.file_id = f.id
      LEFT JOIN projects p ON f.project_id = p.id
      WHERE cr.id = ?
    `;
    
    db.get(sql, [convertId], (err, record) => {
      if (err) reject(err);
      else resolve(record);
    });
  });
  
  if (!convertRecord) {
    throw new AppError('Conversion record not found', 404, 'CONVERT_NOT_FOUND');
  }
  
  // 检查访问权限
  if (convertRecord.user_id !== req.user.id) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  res.json({
    success: true,
    data: {
      conversion: {
        id: convertRecord.id,
        status: convertRecord.status,
        source_language: convertRecord.source_language,
        target_language: convertRecord.target_language,
        file_name: convertRecord.file_name,
        original_file_name: convertRecord.original_file_name,
        project_name: convertRecord.project_name,
        converted_code: convertRecord.converted_code,
        conversion_log: convertRecord.conversion_log,
        error_message: convertRecord.error_message,
        created_at: convertRecord.created_at,
        completed_at: convertRecord.completed_at
      }
    }
  });
}));

// 获取转换历史
router.get('/history', authenticate, asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, source_language, target_language } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);
  const db = getDatabase();
  
  // 构建查询条件
  let whereClause = 'WHERE cr.user_id = ?';
  const params = [req.user.id];
  
  if (source_language) {
    whereClause += ' AND cr.source_language = ?';
    params.push(source_language);
  }
  
  if (target_language) {
    whereClause += ' AND cr.target_language = ?';
    params.push(target_language);
  }
  
  // 获取转换历史
  const convertHistory = await new Promise((resolve, reject) => {
    const sql = `
      SELECT cr.id, cr.status, cr.source_language, cr.target_language, 
             cr.file_name, cr.created_at, cr.completed_at,
             f.name as original_file_name, p.name as project_name
      FROM conversion_records cr
      LEFT JOIN files f ON cr.file_id = f.id
      LEFT JOIN projects p ON f.project_id = p.id
      ${whereClause}
      ORDER BY cr.created_at DESC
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
      FROM conversion_records cr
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
      conversions: convertHistory,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    }
  });
}));

// 下载转换后的代码
router.get('/convert/:id/download', authenticate, asyncHandler(async (req, res) => {
  const convertId = parseInt(req.params.id);
  const db = getDatabase();
  
  // 获取转换记录
  const convertRecord = await new Promise((resolve, reject) => {
    db.get(
      'SELECT * FROM conversion_records WHERE id = ?',
      [convertId],
      (err, record) => {
        if (err) reject(err);
        else resolve(record);
      }
    );
  });
  
  if (!convertRecord) {
    throw new AppError('Conversion record not found', 404, 'CONVERT_NOT_FOUND');
  }
  
  if (convertRecord.user_id !== req.user.id) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  if (convertRecord.status !== 'success' || !convertRecord.converted_code) {
    throw new AppError('Converted code not available', 404, 'CODE_NOT_AVAILABLE');
  }
  
  // 生成文件名
  const fileExtension = convertRecord.target_language === 'verilog' ? '.v' : '.vhd';
  const fileName = convertRecord.file_name.replace(/\.[^/.]+$/, '') + fileExtension;
  
  // 设置响应头
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  res.setHeader('Content-Type', 'text/plain');
  
  res.send(convertRecord.converted_code);
}));

// 保存转换结果到项目
router.post('/convert/:id/save', authenticate, [
  body('project_id')
    .isInt({ min: 1 })
    .withMessage('Project ID must be a positive integer'),
  body('file_name')
    .optional()
    .isLength({ min: 1, max: 100 })
    .withMessage('File name must be 1-100 characters'),
  body('folder')
    .optional()
    .isIn(['src', 'testbench', 'include', 'docs'])
    .withMessage('Folder must be one of: src, testbench, include, docs')
], asyncHandler(async (req, res) => {
  // 检查验证错误
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError('Validation failed', 400, 'VALIDATION_ERROR');
  }
  
  const convertId = parseInt(req.params.id);
  const { project_id, file_name, folder = 'src' } = req.body;
  const db = getDatabase();
  
  // 获取转换记录
  const convertRecord = await new Promise((resolve, reject) => {
    db.get(
      'SELECT * FROM conversion_records WHERE id = ?',
      [convertId],
      (err, record) => {
        if (err) reject(err);
        else resolve(record);
      }
    );
  });
  
  if (!convertRecord) {
    throw new AppError('Conversion record not found', 404, 'CONVERT_NOT_FOUND');
  }
  
  if (convertRecord.user_id !== req.user.id) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  if (convertRecord.status !== 'success' || !convertRecord.converted_code) {
    throw new AppError('Converted code not available', 404, 'CODE_NOT_AVAILABLE');
  }
  
  // 检查项目权限
  const project = await new Promise((resolve, reject) => {
    db.get(
      'SELECT user_id, language FROM projects WHERE id = ?',
      [project_id],
      (err, project) => {
        if (err) reject(err);
        else resolve(project);
      }
    );
  });
  
  if (!project) {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }
  
  if (project.user_id !== req.user.id) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  // 检查项目语言是否匹配
  if (project.language !== convertRecord.target_language) {
    throw new AppError('Project language does not match converted code language', 400, 'LANGUAGE_MISMATCH');
  }
  
  // 生成文件名
  const finalFileName = file_name || (
    convertRecord.file_name.replace(/\.[^/.]+$/, '') + 
    (convertRecord.target_language === 'verilog' ? '.v' : '.vhd')
  );
  
  // 检查文件名是否已存在
  const existingFile = await new Promise((resolve, reject) => {
    db.get(
      'SELECT id FROM files WHERE project_id = ? AND name = ? AND folder = ?',
      [project_id, finalFileName, folder],
      (err, file) => {
        if (err) reject(err);
        else resolve(file);
      }
    );
  });
  
  if (existingFile) {
    throw new AppError('File with this name already exists in the folder', 400, 'FILE_EXISTS');
  }
  
  // 创建文件
  const fileId = await new Promise((resolve, reject) => {
    const sql = `
      INSERT INTO files (project_id, name, content, folder)
      VALUES (?, ?, ?, ?)
    `;
    
    db.run(sql, [project_id, finalFileName, convertRecord.converted_code, folder], function(err) {
      if (err) {
        reject(err);
      } else {
        resolve(this.lastID);
      }
    });
  });
  
  // 更新项目的updated_at
  await new Promise((resolve, reject) => {
    db.run(
      'UPDATE projects SET updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [project_id],
      (err) => {
        if (err) reject(err);
        else resolve();
      }
    );
  });
  
  logger.info('Converted code saved to project', {
    convertId,
    fileId,
    projectId: project_id,
    userId: req.user.id,
    fileName: finalFileName,
    folder
  });
  
  res.status(201).json({
    success: true,
    message: 'Converted code saved to project successfully',
    data: {
      file: {
        id: fileId,
        name: finalFileName,
        folder,
        project_id
      }
    }
  });
}));

// 删除转换记录
router.delete('/convert/:id', authenticate, asyncHandler(async (req, res) => {
  const convertId = parseInt(req.params.id);
  const db = getDatabase();
  
  // 检查转换记录权限
  const convertRecord = await new Promise((resolve, reject) => {
    db.get(
      'SELECT user_id FROM conversion_records WHERE id = ?',
      [convertId],
      (err, record) => {
        if (err) reject(err);
        else resolve(record);
      }
    );
  });
  
  if (!convertRecord) {
    throw new AppError('Conversion record not found', 404, 'CONVERT_NOT_FOUND');
  }
  
  if (convertRecord.user_id !== req.user.id) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  // 删除转换记录
  await new Promise((resolve, reject) => {
    db.run('DELETE FROM conversion_records WHERE id = ?', [convertId], (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
  
  logger.info('Conversion record deleted', {
    convertId,
    userId: req.user.id
  });
  
  res.json({
    success: true,
    message: 'Conversion record deleted successfully'
  });
}));

// 获取支持的转换类型
router.get('/supported-conversions', (req, res) => {
  res.json({
    success: true,
    data: {
      conversions: [
        {
          from: 'verilog',
          to: 'vhdl',
          description: 'Convert Verilog code to VHDL',
          supported_features: [
            'Module declarations',
            'Port definitions',
            'Wire and reg declarations',
            'Always blocks',
            'Assign statements',
            'Basic operators',
            'Conditional statements'
          ]
        },
        {
          from: 'vhdl',
          to: 'verilog',
          description: 'Convert VHDL code to Verilog',
          supported_features: [
            'Entity declarations',
            'Architecture definitions',
            'Signal declarations',
            'Process blocks',
            'Concurrent assignments',
            'Basic operators',
            'Conditional statements'
          ]
        }
      ],
      limitations: [
        'Complex behavioral code may require manual review',
        'Some language-specific features may not have direct equivalents',
        'Generated code should be tested and verified',
        'Comments and formatting may not be preserved'
      ]
    }
  });
});

module.exports = router;