const express = require('express');
const { body, validationResult } = require('express-validator');
const { getDatabase } = require('../database/init');
const { authenticate, requireProjectOwner } = require('../middleware/auth');
const { generalLimiter } = require('../middleware/rateLimiter');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const router = express.Router();

// 项目验证规则
const projectValidation = [
  body('name')
    .isLength({ min: 1, max: 100 })
    .trim()
    .withMessage('Project name must be 1-100 characters'),
  body('description')
    .optional()
    .isLength({ max: 500 })
    .withMessage('Description must not exceed 500 characters'),
  body('language')
    .isIn(['verilog', 'vhdl'])
    .withMessage('Language must be either verilog or vhdl'),
  body('is_public')
    .optional()
    .isBoolean()
    .withMessage('is_public must be a boolean')
];

// 获取项目列表
router.get('/', authenticate, generalLimiter, asyncHandler(async (req, res) => {
  const { 
    page = 1, 
    limit = 20, 
    search = '', 
    language = '', 
    is_public = '',
    my_projects = 'false'
  } = req.query;
  
  const offset = (parseInt(page) - 1) * parseInt(limit);
  const db = getDatabase();
  
  // 构建查询条件
  let whereClause = 'WHERE 1=1';
  const params = [];
  
  // 如果只查看自己的项目
  if (my_projects === 'true') {
    whereClause += ' AND p.user_id = ?';
    params.push(req.user.id);
  } else {
    // 否则只显示公开项目或自己的项目
    whereClause += ' AND (p.is_public = 1 OR p.user_id = ?)';
    params.push(req.user.id);
  }
  
  if (search) {
    whereClause += ' AND (p.name LIKE ? OR p.description LIKE ?)';
    params.push(`%${search}%`, `%${search}%`);
  }
  
  if (language) {
    whereClause += ' AND p.language = ?';
    params.push(language);
  }
  
  if (is_public !== '') {
    whereClause += ' AND p.is_public = ?';
    params.push(is_public === 'true' ? 1 : 0);
  }
  
  // 获取项目列表
  const projects = await new Promise((resolve, reject) => {
    const sql = `
      SELECT p.id, p.name, p.description, p.language, p.is_public, 
             p.created_at, p.updated_at, p.user_id,
             u.username as owner_username,
             COUNT(f.id) as file_count
      FROM projects p
      LEFT JOIN users u ON p.user_id = u.id
      LEFT JOIN files f ON p.id = f.project_id
      ${whereClause}
      GROUP BY p.id, p.name, p.description, p.language, p.is_public, 
               p.created_at, p.updated_at, p.user_id, u.username
      ORDER BY p.updated_at DESC
      LIMIT ? OFFSET ?
    `;
    
    db.all(sql, [...params, parseInt(limit), offset], (err, projects) => {
      if (err) reject(err);
      else resolve(projects);
    });
  });
  
  // 获取总数
  const total = await new Promise((resolve, reject) => {
    const countSql = `
      SELECT COUNT(DISTINCT p.id) as count 
      FROM projects p
      LEFT JOIN users u ON p.user_id = u.id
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
      projects: projects.map(project => ({
        ...project,
        is_owner: project.user_id === req.user.id
      })),
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    }
  });
}));

// 获取单个项目详情
router.get('/:id', authenticate, generalLimiter, asyncHandler(async (req, res) => {
  const projectId = parseInt(req.params.id);
  const db = getDatabase();
  
  // 获取项目信息
  const project = await new Promise((resolve, reject) => {
    const sql = `
      SELECT p.id, p.name, p.description, p.language, p.is_public, 
             p.created_at, p.updated_at, p.user_id,
             u.username as owner_username
      FROM projects p
      LEFT JOIN users u ON p.user_id = u.id
      WHERE p.id = ?
    `;
    
    db.get(sql, [projectId], (err, project) => {
      if (err) reject(err);
      else resolve(project);
    });
  });
  
  if (!project) {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }
  
  // 检查访问权限
  if (!project.is_public && project.user_id !== req.user.id) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  // 获取项目文件
  const files = await new Promise((resolve, reject) => {
    const sql = `
      SELECT id, name, folder, created_at, updated_at
      FROM files 
      WHERE project_id = ?
      ORDER BY folder, name
    `;
    
    db.all(sql, [projectId], (err, files) => {
      if (err) reject(err);
      else resolve(files);
    });
  });
  
  // 获取项目统计信息
  const stats = await new Promise((resolve, reject) => {
    const sql = `
      SELECT 
        (SELECT COUNT(*) FROM compile_records WHERE project_id = ?) as compile_count,
        (SELECT COUNT(*) FROM simulation_records WHERE project_id = ?) as simulation_count,
        (SELECT MAX(created_at) FROM compile_records WHERE project_id = ?) as last_compile_at
    `;
    
    db.get(sql, [projectId, projectId, projectId], (err, stats) => {
      if (err) reject(err);
      else resolve(stats);
    });
  });
  
  res.json({
    success: true,
    data: {
      project: {
        ...project,
        is_owner: project.user_id === req.user.id,
        files,
        stats
      }
    }
  });
}));

// 创建新项目
router.post('/', authenticate, generalLimiter, projectValidation, asyncHandler(async (req, res) => {
  // 检查验证错误
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError('Validation failed', 400, 'VALIDATION_ERROR');
  }
  
  const { name, description, language, is_public = false } = req.body;
  const userId = req.user.id;
  
  const db = getDatabase();
  
  // 检查用户是否已有同名项目
  const existingProject = await new Promise((resolve, reject) => {
    db.get(
      'SELECT id FROM projects WHERE user_id = ? AND name = ?',
      [userId, name],
      (err, project) => {
        if (err) reject(err);
        else resolve(project);
      }
    );
  });
  
  if (existingProject) {
    throw new AppError('Project with this name already exists', 400, 'PROJECT_EXISTS');
  }
  
  // 创建项目
  const projectId = await new Promise((resolve, reject) => {
    const sql = `
      INSERT INTO projects (user_id, name, description, language, is_public)
      VALUES (?, ?, ?, ?, ?)
    `;
    
    db.run(sql, [userId, name, description, language, is_public], function(err) {
      if (err) {
        reject(err);
      } else {
        resolve(this.lastID);
      }
    });
  });
  
  logger.info('Project created', {
    projectId,
    userId,
    name,
    language
  });
  
  res.status(201).json({
    success: true,
    message: 'Project created successfully',
    data: {
      project: {
        id: projectId,
        name,
        description,
        language,
        is_public,
        user_id: userId,
        created_at: new Date().toISOString()
      }
    }
  });
}));

// 更新项目
router.put('/:id', authenticate, requireProjectOwner, projectValidation, asyncHandler(async (req, res) => {
  // 检查验证错误
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError('Validation failed', 400, 'VALIDATION_ERROR');
  }
  
  const projectId = parseInt(req.params.id);
  const { name, description, language, is_public } = req.body;
  
  const db = getDatabase();
  
  // 检查是否有同名项目（排除当前项目）
  const existingProject = await new Promise((resolve, reject) => {
    db.get(
      'SELECT id FROM projects WHERE user_id = ? AND name = ? AND id != ?',
      [req.user.id, name, projectId],
      (err, project) => {
        if (err) reject(err);
        else resolve(project);
      }
    );
  });
  
  if (existingProject) {
    throw new AppError('Project with this name already exists', 400, 'PROJECT_EXISTS');
  }
  
  // 更新项目
  await new Promise((resolve, reject) => {
    const sql = `
      UPDATE projects 
      SET name = ?, description = ?, language = ?, is_public = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `;
    
    db.run(sql, [name, description, language, is_public, projectId], (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
  
  logger.info('Project updated', {
    projectId,
    userId: req.user.id,
    updates: { name, description, language, is_public }
  });
  
  res.json({
    success: true,
    message: 'Project updated successfully'
  });
}));

// 删除项目
router.delete('/:id', authenticate, requireProjectOwner, asyncHandler(async (req, res) => {
  const projectId = parseInt(req.params.id);
  const db = getDatabase();
  
  // 获取项目信息用于日志
  const project = await new Promise((resolve, reject) => {
    db.get('SELECT name FROM projects WHERE id = ?', [projectId], (err, project) => {
      if (err) reject(err);
      else resolve(project);
    });
  });
  
  // 删除项目（级联删除会自动处理相关数据）
  await new Promise((resolve, reject) => {
    db.run('DELETE FROM projects WHERE id = ?', [projectId], (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
  
  logger.info('Project deleted', {
    projectId,
    userId: req.user.id,
    projectName: project?.name
  });
  
  res.json({
    success: true,
    message: 'Project deleted successfully'
  });
}));

// 获取项目文件列表
router.get('/:id/files', authenticate, generalLimiter, asyncHandler(async (req, res) => {
  const projectId = parseInt(req.params.id);
  const { folder } = req.query;
  
  const db = getDatabase();
  
  // 检查项目访问权限
  const project = await new Promise((resolve, reject) => {
    db.get(
      'SELECT user_id, is_public FROM projects WHERE id = ?',
      [projectId],
      (err, project) => {
        if (err) reject(err);
        else resolve(project);
      }
    );
  });
  
  if (!project) {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }
  
  if (!project.is_public && project.user_id !== req.user.id) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  // 构建查询条件
  let whereClause = 'WHERE project_id = ?';
  const params = [projectId];
  
  if (folder) {
    whereClause += ' AND folder = ?';
    params.push(folder);
  }
  
  // 获取文件列表
  const files = await new Promise((resolve, reject) => {
    const sql = `
      SELECT id, name, folder, created_at, updated_at
      FROM files 
      ${whereClause}
      ORDER BY folder, name
    `;
    
    db.all(sql, params, (err, files) => {
      if (err) reject(err);
      else resolve(files);
    });
  });
  
  res.json({
    success: true,
    data: {
      files
    }
  });
}));

// 获取项目的testbench文件列表
router.get('/:id/testbenches', authenticate, generalLimiter, asyncHandler(async (req, res) => {
  const projectId = parseInt(req.params.id);
  const db = getDatabase();
  
  // 检查项目访问权限
  const project = await new Promise((resolve, reject) => {
    db.get(
      'SELECT user_id, is_public FROM projects WHERE id = ?',
      [projectId],
      (err, project) => {
        if (err) reject(err);
        else resolve(project);
      }
    );
  });
  
  if (!project) {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }
  
  if (!project.is_public && project.user_id !== req.user.id) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  // 获取testbench文件列表
  const testbenches = await new Promise((resolve, reject) => {
    const sql = `
      SELECT id, name, created_at, updated_at
      FROM files 
      WHERE project_id = ? AND folder = 'testbench'
      ORDER BY name
    `;
    
    db.all(sql, [projectId], (err, files) => {
      if (err) reject(err);
      else resolve(files);
    });
  });
  
  res.json({
    success: true,
    data: {
      testbenches
    }
  });
}));

// 复制项目
router.post('/:id/clone', authenticate, generalLimiter, [
  body('name')
    .isLength({ min: 1, max: 100 })
    .trim()
    .withMessage('Project name must be 1-100 characters')
], asyncHandler(async (req, res) => {
  const sourceProjectId = parseInt(req.params.id);
  const { name } = req.body;
  
  // 检查验证错误
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError('Validation failed', 400, 'VALIDATION_ERROR');
  }
  
  const db = getDatabase();
  
  // 检查源项目访问权限
  const sourceProject = await new Promise((resolve, reject) => {
    db.get(
      'SELECT * FROM projects WHERE id = ?',
      [sourceProjectId],
      (err, project) => {
        if (err) reject(err);
        else resolve(project);
      }
    );
  });
  
  if (!sourceProject) {
    throw new AppError('Source project not found', 404, 'PROJECT_NOT_FOUND');
  }
  
  if (!sourceProject.is_public && sourceProject.user_id !== req.user.id) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  // 检查新项目名称是否已存在
  const existingProject = await new Promise((resolve, reject) => {
    db.get(
      'SELECT id FROM projects WHERE user_id = ? AND name = ?',
      [req.user.id, name],
      (err, project) => {
        if (err) reject(err);
        else resolve(project);
      }
    );
  });
  
  if (existingProject) {
    throw new AppError('Project with this name already exists', 400, 'PROJECT_EXISTS');
  }
  
  // 创建新项目
  const newProjectId = await new Promise((resolve, reject) => {
    const sql = `
      INSERT INTO projects (user_id, name, description, language, is_public)
      VALUES (?, ?, ?, ?, ?)
    `;
    
    db.run(sql, [
      req.user.id,
      name,
      `Cloned from ${sourceProject.name}`,
      sourceProject.language,
      false
    ], function(err) {
      if (err) {
        reject(err);
      } else {
        resolve(this.lastID);
      }
    });
  });
  
  // 复制文件
  const sourceFiles = await new Promise((resolve, reject) => {
    db.all(
      'SELECT name, content, folder FROM files WHERE project_id = ?',
      [sourceProjectId],
      (err, files) => {
        if (err) reject(err);
        else resolve(files);
      }
    );
  });
  
  for (const file of sourceFiles) {
    await new Promise((resolve, reject) => {
      const sql = `
        INSERT INTO files (project_id, name, content, folder)
        VALUES (?, ?, ?, ?)
      `;
      
      db.run(sql, [newProjectId, file.name, file.content, file.folder], (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }
  
  logger.info('Project cloned', {
    sourceProjectId,
    newProjectId,
    userId: req.user.id,
    newName: name
  });
  
  res.status(201).json({
    success: true,
    message: 'Project cloned successfully',
    data: {
      project: {
        id: newProjectId,
        name,
        description: `Cloned from ${sourceProject.name}`,
        language: sourceProject.language,
        is_public: false
      }
    }
  });
}));

module.exports = router;