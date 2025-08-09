const express = require('express');
const { body, validationResult } = require('express-validator');
const { getDatabase } = require('../database/init');
const { authenticate, requireProjectOwner } = require('../middleware/auth');
const { compileLimiter } = require('../middleware/rateLimiter');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { TaskQueue } = require('../services/redis');
const logger = require('../utils/logger');
const Docker = require('dockerode');
const fs = require('fs').promises;
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const router = express.Router();
const docker = new Docker();
const compileQueue = new TaskQueue('compile_queue');

// 编译验证规则
const compileValidation = [
  body('project_id')
    .isInt({ min: 1 })
    .withMessage('Project ID must be a positive integer'),
  body('main_file_id')
    .isInt({ min: 1 })
    .withMessage('Main file ID must be a positive integer'),
  body('testbench_file_id')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Testbench file ID must be a positive integer'),
  body('compile_options')
    .optional()
    .isObject()
    .withMessage('Compile options must be an object')
];

// 仿真验证规则
const simulationValidation = [
  body('compile_id')
    .isInt({ min: 1 })
    .withMessage('Compile ID must be a positive integer'),
  body('simulation_time')
    .optional()
    .isInt({ min: 1, max: 10000 })
    .withMessage('Simulation time must be between 1 and 10000'),
  body('time_unit')
    .optional()
    .isIn(['ns', 'us', 'ms'])
    .withMessage('Time unit must be one of: ns, us, ms')
];

// 编译代码
router.post('/compile', authenticate, compileLimiter, compileValidation, asyncHandler(async (req, res) => {
  // 检查验证错误
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError('Validation failed', 400, 'VALIDATION_ERROR');
  }
  
  const { project_id, main_file_id, testbench_file_id, compile_options = {} } = req.body;
  const db = getDatabase();
  
  // 检查项目权限
  const project = await new Promise((resolve, reject) => {
    const sql = `
      SELECT p.*, u.username
      FROM projects p
      JOIN users u ON p.user_id = u.id
      WHERE p.id = ?
    `;
    
    db.get(sql, [project_id], (err, project) => {
      if (err) reject(err);
      else resolve(project);
    });
  });
  
  if (!project) {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }
  
  if (project.user_id !== req.user.id) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  // 获取主文件
  const mainFile = await new Promise((resolve, reject) => {
    db.get(
      'SELECT * FROM files WHERE id = ? AND project_id = ?',
      [main_file_id, project_id],
      (err, file) => {
        if (err) reject(err);
        else resolve(file);
      }
    );
  });
  
  if (!mainFile) {
    throw new AppError('Main file not found', 404, 'FILE_NOT_FOUND');
  }
  
  // 获取testbench文件（如果指定）
  let testbenchFile = null;
  if (testbench_file_id) {
    testbenchFile = await new Promise((resolve, reject) => {
      db.get(
        'SELECT * FROM files WHERE id = ? AND project_id = ?',
        [testbench_file_id, project_id],
        (err, file) => {
          if (err) reject(err);
          else resolve(file);
        }
      );
    });
    
    if (!testbenchFile) {
      throw new AppError('Testbench file not found', 404, 'TESTBENCH_NOT_FOUND');
    }
  }
  
  // 获取项目所有文件
  const projectFiles = await new Promise((resolve, reject) => {
    db.all(
      'SELECT * FROM files WHERE project_id = ?',
      [project_id],
      (err, files) => {
        if (err) reject(err);
        else resolve(files);
      }
    );
  });
  
  // 创建编译记录
  const compileId = await new Promise((resolve, reject) => {
    const sql = `
      INSERT INTO compile_records (
        user_id, project_id, main_file_id, testbench_file_id, 
        status, compile_options, created_at
      )
      VALUES (?, ?, ?, ?, 'pending', ?, CURRENT_TIMESTAMP)
    `;
    
    db.run(sql, [
      req.user.id,
      project_id,
      main_file_id,
      testbench_file_id,
      JSON.stringify(compile_options)
    ], function(err) {
      if (err) {
        reject(err);
      } else {
        resolve(this.lastID);
      }
    });
  });
  
  // 添加编译任务到队列
  const taskData = {
    compileId,
    userId: req.user.id,
    projectId: project_id,
    project,
    mainFile,
    testbenchFile,
    projectFiles,
    compileOptions: compile_options
  };
  
  await compileQueue.addTask(taskData);
  
  logger.compileLog('Compile task queued', {
    compileId,
    userId: req.user.id,
    projectId: project_id,
    mainFileId: main_file_id,
    testbenchFileId: testbench_file_id
  });
  
  res.status(202).json({
    success: true,
    message: 'Compile task queued successfully',
    data: {
      compile_id: compileId,
      status: 'pending'
    }
  });
}));

// 获取编译状态
router.get('/compile/:id/status', authenticate, asyncHandler(async (req, res) => {
  const compileId = parseInt(req.params.id);
  const db = getDatabase();
  
  // 获取编译记录
  const compileRecord = await new Promise((resolve, reject) => {
    const sql = `
      SELECT cr.*, p.name as project_name, mf.name as main_file_name, tf.name as testbench_file_name
      FROM compile_records cr
      JOIN projects p ON cr.project_id = p.id
      JOIN files mf ON cr.main_file_id = mf.id
      LEFT JOIN files tf ON cr.testbench_file_id = tf.id
      WHERE cr.id = ?
    `;
    
    db.get(sql, [compileId], (err, record) => {
      if (err) reject(err);
      else resolve(record);
    });
  });
  
  if (!compileRecord) {
    throw new AppError('Compile record not found', 404, 'COMPILE_NOT_FOUND');
  }
  
  // 检查访问权限
  if (compileRecord.user_id !== req.user.id) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  res.json({
    success: true,
    data: {
      compile: {
        id: compileRecord.id,
        status: compileRecord.status,
        project_name: compileRecord.project_name,
        main_file_name: compileRecord.main_file_name,
        testbench_file_name: compileRecord.testbench_file_name,
        compile_output: compileRecord.compile_output,
        error_message: compileRecord.error_message,
        created_at: compileRecord.created_at,
        completed_at: compileRecord.completed_at
      }
    }
  });
}));

// 运行仿真
router.post('/simulate', authenticate, compileLimiter, simulationValidation, asyncHandler(async (req, res) => {
  // 检查验证错误
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError('Validation failed', 400, 'VALIDATION_ERROR');
  }
  
  const { compile_id, simulation_time = 1000, time_unit = 'ns' } = req.body;
  const db = getDatabase();
  
  // 检查编译记录
  const compileRecord = await new Promise((resolve, reject) => {
    db.get(
      'SELECT * FROM compile_records WHERE id = ?',
      [compile_id],
      (err, record) => {
        if (err) reject(err);
        else resolve(record);
      }
    );
  });
  
  if (!compileRecord) {
    throw new AppError('Compile record not found', 404, 'COMPILE_NOT_FOUND');
  }
  
  if (compileRecord.user_id !== req.user.id) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  if (compileRecord.status !== 'success') {
    throw new AppError('Compilation must be successful before simulation', 400, 'COMPILE_NOT_SUCCESS');
  }
  
  // 创建仿真记录
  const simulationId = await new Promise((resolve, reject) => {
    const sql = `
      INSERT INTO simulation_records (
        user_id, project_id, compile_id, simulation_time, time_unit, 
        status, created_at
      )
      VALUES (?, ?, ?, ?, ?, 'pending', CURRENT_TIMESTAMP)
    `;
    
    db.run(sql, [
      req.user.id,
      compileRecord.project_id,
      compile_id,
      simulation_time,
      time_unit
    ], function(err) {
      if (err) {
        reject(err);
      } else {
        resolve(this.lastID);
      }
    });
  });
  
  // 添加仿真任务到队列
  const taskData = {
    simulationId,
    compileId: compile_id,
    userId: req.user.id,
    projectId: compileRecord.project_id,
    simulationTime: simulation_time,
    timeUnit: time_unit
  };
  
  await compileQueue.addTask(taskData, 'simulation');
  
  logger.compileLog('Simulation task queued', {
    simulationId,
    compileId: compile_id,
    userId: req.user.id,
    simulationTime: simulation_time,
    timeUnit: time_unit
  });
  
  res.status(202).json({
    success: true,
    message: 'Simulation task queued successfully',
    data: {
      simulation_id: simulationId,
      status: 'pending'
    }
  });
}));

// 获取仿真状态
router.get('/simulate/:id/status', authenticate, asyncHandler(async (req, res) => {
  const simulationId = parseInt(req.params.id);
  const db = getDatabase();
  
  // 获取仿真记录
  const simulationRecord = await new Promise((resolve, reject) => {
    const sql = `
      SELECT sr.*, p.name as project_name
      FROM simulation_records sr
      JOIN projects p ON sr.project_id = p.id
      WHERE sr.id = ?
    `;
    
    db.get(sql, [simulationId], (err, record) => {
      if (err) reject(err);
      else resolve(record);
    });
  });
  
  if (!simulationRecord) {
    throw new AppError('Simulation record not found', 404, 'SIMULATION_NOT_FOUND');
  }
  
  // 检查访问权限
  if (simulationRecord.user_id !== req.user.id) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  res.json({
    success: true,
    data: {
      simulation: {
        id: simulationRecord.id,
        status: simulationRecord.status,
        project_name: simulationRecord.project_name,
        simulation_time: simulationRecord.simulation_time,
        time_unit: simulationRecord.time_unit,
        vcd_file_path: simulationRecord.vcd_file_path,
        simulation_output: simulationRecord.simulation_output,
        error_message: simulationRecord.error_message,
        created_at: simulationRecord.created_at,
        completed_at: simulationRecord.completed_at
      }
    }
  });
}));

// 获取编译历史
router.get('/history', authenticate, asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, project_id } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);
  const db = getDatabase();
  
  // 构建查询条件
  let whereClause = 'WHERE cr.user_id = ?';
  const params = [req.user.id];
  
  if (project_id) {
    whereClause += ' AND cr.project_id = ?';
    params.push(parseInt(project_id));
  }
  
  // 获取编译历史
  const compileHistory = await new Promise((resolve, reject) => {
    const sql = `
      SELECT cr.id, cr.status, cr.created_at, cr.completed_at,
             p.name as project_name, mf.name as main_file_name, tf.name as testbench_file_name
      FROM compile_records cr
      JOIN projects p ON cr.project_id = p.id
      JOIN files mf ON cr.main_file_id = mf.id
      LEFT JOIN files tf ON cr.testbench_file_id = tf.id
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
      FROM compile_records cr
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
      compiles: compileHistory,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    }
  });
}));

// 获取仿真历史
router.get('/simulations', authenticate, asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, project_id } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);
  const db = getDatabase();
  
  // 构建查询条件
  let whereClause = 'WHERE sr.user_id = ?';
  const params = [req.user.id];
  
  if (project_id) {
    whereClause += ' AND sr.project_id = ?';
    params.push(parseInt(project_id));
  }
  
  // 获取仿真历史
  const simulationHistory = await new Promise((resolve, reject) => {
    const sql = `
      SELECT sr.id, sr.status, sr.simulation_time, sr.time_unit, 
             sr.created_at, sr.completed_at, sr.vcd_file_path,
             p.name as project_name
      FROM simulation_records sr
      JOIN projects p ON sr.project_id = p.id
      ${whereClause}
      ORDER BY sr.created_at DESC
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
      FROM simulation_records sr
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
      simulations: simulationHistory,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    }
  });
}));

// 下载VCD文件
router.get('/simulate/:id/vcd', authenticate, asyncHandler(async (req, res) => {
  const simulationId = parseInt(req.params.id);
  const db = getDatabase();
  
  // 获取仿真记录
  const simulationRecord = await new Promise((resolve, reject) => {
    db.get(
      'SELECT * FROM simulation_records WHERE id = ?',
      [simulationId],
      (err, record) => {
        if (err) reject(err);
        else resolve(record);
      }
    );
  });
  
  if (!simulationRecord) {
    throw new AppError('Simulation record not found', 404, 'SIMULATION_NOT_FOUND');
  }
  
  if (simulationRecord.user_id !== req.user.id) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  if (simulationRecord.status !== 'success' || !simulationRecord.vcd_file_path) {
    throw new AppError('VCD file not available', 404, 'VCD_NOT_AVAILABLE');
  }
  
  try {
    // 读取VCD文件
    const vcdContent = await fs.readFile(simulationRecord.vcd_file_path, 'utf8');
    
    // 设置响应头
    res.setHeader('Content-Disposition', `attachment; filename="simulation_${simulationId}.vcd"`);
    res.setHeader('Content-Type', 'text/plain');
    
    res.send(vcdContent);
  } catch (error) {
    logger.error('Failed to read VCD file', {
      simulationId,
      vcdPath: simulationRecord.vcd_file_path,
      error: error.message
    });
    
    throw new AppError('Failed to read VCD file', 500, 'VCD_READ_ERROR');
  }
}));

// 删除编译记录
router.delete('/compile/:id', authenticate, asyncHandler(async (req, res) => {
  const compileId = parseInt(req.params.id);
  const db = getDatabase();
  
  // 检查编译记录权限
  const compileRecord = await new Promise((resolve, reject) => {
    db.get(
      'SELECT user_id FROM compile_records WHERE id = ?',
      [compileId],
      (err, record) => {
        if (err) reject(err);
        else resolve(record);
      }
    );
  });
  
  if (!compileRecord) {
    throw new AppError('Compile record not found', 404, 'COMPILE_NOT_FOUND');
  }
  
  if (compileRecord.user_id !== req.user.id) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  // 删除编译记录（级联删除会处理相关仿真记录）
  await new Promise((resolve, reject) => {
    db.run('DELETE FROM compile_records WHERE id = ?', [compileId], (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
  
  logger.compileLog('Compile record deleted', {
    compileId,
    userId: req.user.id
  });
  
  res.json({
    success: true,
    message: 'Compile record deleted successfully'
  });
}));

// 删除仿真记录
router.delete('/simulate/:id', authenticate, asyncHandler(async (req, res) => {
  const simulationId = parseInt(req.params.id);
  const db = getDatabase();
  
  // 检查仿真记录权限
  const simulationRecord = await new Promise((resolve, reject) => {
    db.get(
      'SELECT user_id, vcd_file_path FROM simulation_records WHERE id = ?',
      [simulationId],
      (err, record) => {
        if (err) reject(err);
        else resolve(record);
      }
    );
  });
  
  if (!simulationRecord) {
    throw new AppError('Simulation record not found', 404, 'SIMULATION_NOT_FOUND');
  }
  
  if (simulationRecord.user_id !== req.user.id) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  // 删除VCD文件
  if (simulationRecord.vcd_file_path) {
    try {
      await fs.unlink(simulationRecord.vcd_file_path);
    } catch (error) {
      logger.warn('Failed to delete VCD file', {
        simulationId,
        vcdPath: simulationRecord.vcd_file_path,
        error: error.message
      });
    }
  }
  
  // 删除仿真记录
  await new Promise((resolve, reject) => {
    db.run('DELETE FROM simulation_records WHERE id = ?', [simulationId], (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
  
  logger.compileLog('Simulation record deleted', {
    simulationId,
    userId: req.user.id
  });
  
  res.json({
    success: true,
    message: 'Simulation record deleted successfully'
  });
}));

module.exports = router;