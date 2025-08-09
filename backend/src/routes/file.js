const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs').promises;
const { body, validationResult } = require('express-validator');
const { getDatabase } = require('../database/init');
const { authenticate, requireProjectOwner } = require('../middleware/auth');
const { generalLimiter, uploadLimiter } = require('../middleware/rateLimiter');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const router = express.Router();

// 配置multer用于文件上传
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadPath = process.env.UPLOAD_PATH || './uploads';
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: parseInt(process.env.UPLOAD_MAX_SIZE) || 10 * 1024 * 1024, // 10MB
  },
  fileFilter: (req, file, cb) => {
    // 允许的文件类型
    const allowedTypes = ['.v', '.vh', '.vhd', '.vhdl', '.sv', '.txt'];
    const ext = path.extname(file.originalname).toLowerCase();
    
    if (allowedTypes.includes(ext)) {
      cb(null, true);
    } else {
      cb(new AppError('Invalid file type', 400, 'INVALID_FILE_TYPE'), false);
    }
  }
});

// 文件验证规则
const fileValidation = [
  body('name')
    .isLength({ min: 1, max: 100 })
    .trim()
    .withMessage('File name must be 1-100 characters')
    .matches(/^[a-zA-Z0-9_.-]+$/)
    .withMessage('File name can only contain letters, numbers, underscores, dots, and hyphens'),
  body('content')
    .optional()
    .isLength({ max: 1000000 })
    .withMessage('File content must not exceed 1MB'),
  body('folder')
    .optional()
    .isIn(['src', 'testbench', 'include', 'docs'])
    .withMessage('Folder must be one of: src, testbench, include, docs')
];

// 获取文件内容
router.get('/:id', authenticate, generalLimiter, asyncHandler(async (req, res) => {
  const fileId = parseInt(req.params.id);
  const db = getDatabase();
  
  // 获取文件信息
  const file = await new Promise((resolve, reject) => {
    const sql = `
      SELECT f.*, p.user_id, p.is_public
      FROM files f
      JOIN projects p ON f.project_id = p.id
      WHERE f.id = ?
    `;
    
    db.get(sql, [fileId], (err, file) => {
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
  
  res.json({
    success: true,
    data: {
      file: {
        id: file.id,
        name: file.name,
        content: file.content,
        folder: file.folder,
        project_id: file.project_id,
        created_at: file.created_at,
        updated_at: file.updated_at,
        is_owner: file.user_id === req.user.id
      }
    }
  });
}));

// 创建新文件
router.post('/', authenticate, generalLimiter, fileValidation, asyncHandler(async (req, res) => {
  // 检查验证错误
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError('Validation failed', 400, 'VALIDATION_ERROR');
  }
  
  const { project_id, name, content = '', folder = 'src' } = req.body;
  const db = getDatabase();
  
  // 检查项目权限
  const project = await new Promise((resolve, reject) => {
    db.get(
      'SELECT user_id FROM projects WHERE id = ?',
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
  
  // 检查文件名是否已存在
  const existingFile = await new Promise((resolve, reject) => {
    db.get(
      'SELECT id FROM files WHERE project_id = ? AND name = ? AND folder = ?',
      [project_id, name, folder],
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
    
    db.run(sql, [project_id, name, content, folder], function(err) {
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
  
  logger.info('File created', {
    fileId,
    projectId: project_id,
    userId: req.user.id,
    fileName: name,
    folder
  });
  
  res.status(201).json({
    success: true,
    message: 'File created successfully',
    data: {
      file: {
        id: fileId,
        name,
        content,
        folder,
        project_id,
        created_at: new Date().toISOString()
      }
    }
  });
}));

// 更新文件内容
router.put('/:id', authenticate, generalLimiter, [
  body('content')
    .isLength({ max: 1000000 })
    .withMessage('File content must not exceed 1MB')
], asyncHandler(async (req, res) => {
  // 检查验证错误
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError('Validation failed', 400, 'VALIDATION_ERROR');
  }
  
  const fileId = parseInt(req.params.id);
  const { content } = req.body;
  const db = getDatabase();
  
  // 检查文件权限
  const file = await new Promise((resolve, reject) => {
    const sql = `
      SELECT f.project_id, p.user_id
      FROM files f
      JOIN projects p ON f.project_id = p.id
      WHERE f.id = ?
    `;
    
    db.get(sql, [fileId], (err, file) => {
      if (err) reject(err);
      else resolve(file);
    });
  });
  
  if (!file) {
    throw new AppError('File not found', 404, 'FILE_NOT_FOUND');
  }
  
  if (file.user_id !== req.user.id) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  // 更新文件内容
  await new Promise((resolve, reject) => {
    const sql = `
      UPDATE files 
      SET content = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `;
    
    db.run(sql, [content, fileId], (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
  
  // 更新项目的updated_at
  await new Promise((resolve, reject) => {
    db.run(
      'UPDATE projects SET updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [file.project_id],
      (err) => {
        if (err) reject(err);
        else resolve();
      }
    );
  });
  
  logger.info('File updated', {
    fileId,
    projectId: file.project_id,
    userId: req.user.id,
    contentLength: content.length
  });
  
  res.json({
    success: true,
    message: 'File updated successfully'
  });
}));

// 重命名文件
router.patch('/:id/rename', authenticate, generalLimiter, [
  body('name')
    .isLength({ min: 1, max: 100 })
    .trim()
    .withMessage('File name must be 1-100 characters')
    .matches(/^[a-zA-Z0-9_.-]+$/)
    .withMessage('File name can only contain letters, numbers, underscores, dots, and hyphens')
], asyncHandler(async (req, res) => {
  // 检查验证错误
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError('Validation failed', 400, 'VALIDATION_ERROR');
  }
  
  const fileId = parseInt(req.params.id);
  const { name } = req.body;
  const db = getDatabase();
  
  // 检查文件权限
  const file = await new Promise((resolve, reject) => {
    const sql = `
      SELECT f.project_id, f.folder, f.name as old_name, p.user_id
      FROM files f
      JOIN projects p ON f.project_id = p.id
      WHERE f.id = ?
    `;
    
    db.get(sql, [fileId], (err, file) => {
      if (err) reject(err);
      else resolve(file);
    });
  });
  
  if (!file) {
    throw new AppError('File not found', 404, 'FILE_NOT_FOUND');
  }
  
  if (file.user_id !== req.user.id) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  // 检查新文件名是否已存在
  const existingFile = await new Promise((resolve, reject) => {
    db.get(
      'SELECT id FROM files WHERE project_id = ? AND name = ? AND folder = ? AND id != ?',
      [file.project_id, name, file.folder, fileId],
      (err, existingFile) => {
        if (err) reject(err);
        else resolve(existingFile);
      }
    );
  });
  
  if (existingFile) {
    throw new AppError('File with this name already exists in the folder', 400, 'FILE_EXISTS');
  }
  
  // 重命名文件
  await new Promise((resolve, reject) => {
    const sql = `
      UPDATE files 
      SET name = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `;
    
    db.run(sql, [name, fileId], (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
  
  // 更新项目的updated_at
  await new Promise((resolve, reject) => {
    db.run(
      'UPDATE projects SET updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [file.project_id],
      (err) => {
        if (err) reject(err);
        else resolve();
      }
    );
  });
  
  logger.info('File renamed', {
    fileId,
    projectId: file.project_id,
    userId: req.user.id,
    oldName: file.old_name,
    newName: name
  });
  
  res.json({
    success: true,
    message: 'File renamed successfully'
  });
}));

// 移动文件到不同文件夹
router.patch('/:id/move', authenticate, generalLimiter, [
  body('folder')
    .isIn(['src', 'testbench', 'include', 'docs'])
    .withMessage('Folder must be one of: src, testbench, include, docs')
], asyncHandler(async (req, res) => {
  // 检查验证错误
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError('Validation failed', 400, 'VALIDATION_ERROR');
  }
  
  const fileId = parseInt(req.params.id);
  const { folder } = req.body;
  const db = getDatabase();
  
  // 检查文件权限
  const file = await new Promise((resolve, reject) => {
    const sql = `
      SELECT f.project_id, f.name, f.folder as old_folder, p.user_id
      FROM files f
      JOIN projects p ON f.project_id = p.id
      WHERE f.id = ?
    `;
    
    db.get(sql, [fileId], (err, file) => {
      if (err) reject(err);
      else resolve(file);
    });
  });
  
  if (!file) {
    throw new AppError('File not found', 404, 'FILE_NOT_FOUND');
  }
  
  if (file.user_id !== req.user.id) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  // 检查目标文件夹是否已有同名文件
  const existingFile = await new Promise((resolve, reject) => {
    db.get(
      'SELECT id FROM files WHERE project_id = ? AND name = ? AND folder = ?',
      [file.project_id, file.name, folder],
      (err, existingFile) => {
        if (err) reject(err);
        else resolve(existingFile);
      }
    );
  });
  
  if (existingFile) {
    throw new AppError('File with this name already exists in the target folder', 400, 'FILE_EXISTS');
  }
  
  // 移动文件
  await new Promise((resolve, reject) => {
    const sql = `
      UPDATE files 
      SET folder = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `;
    
    db.run(sql, [folder, fileId], (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
  
  // 更新项目的updated_at
  await new Promise((resolve, reject) => {
    db.run(
      'UPDATE projects SET updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [file.project_id],
      (err) => {
        if (err) reject(err);
        else resolve();
      }
    );
  });
  
  logger.info('File moved', {
    fileId,
    projectId: file.project_id,
    userId: req.user.id,
    fileName: file.name,
    oldFolder: file.old_folder,
    newFolder: folder
  });
  
  res.json({
    success: true,
    message: 'File moved successfully'
  });
}));

// 删除文件
router.delete('/:id', authenticate, generalLimiter, asyncHandler(async (req, res) => {
  const fileId = parseInt(req.params.id);
  const db = getDatabase();
  
  // 检查文件权限
  const file = await new Promise((resolve, reject) => {
    const sql = `
      SELECT f.project_id, f.name, f.folder, p.user_id
      FROM files f
      JOIN projects p ON f.project_id = p.id
      WHERE f.id = ?
    `;
    
    db.get(sql, [fileId], (err, file) => {
      if (err) reject(err);
      else resolve(file);
    });
  });
  
  if (!file) {
    throw new AppError('File not found', 404, 'FILE_NOT_FOUND');
  }
  
  if (file.user_id !== req.user.id) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  // 删除文件
  await new Promise((resolve, reject) => {
    db.run('DELETE FROM files WHERE id = ?', [fileId], (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
  
  // 更新项目的updated_at
  await new Promise((resolve, reject) => {
    db.run(
      'UPDATE projects SET updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [file.project_id],
      (err) => {
        if (err) reject(err);
        else resolve();
      }
    );
  });
  
  logger.info('File deleted', {
    fileId,
    projectId: file.project_id,
    userId: req.user.id,
    fileName: file.name,
    folder: file.folder
  });
  
  res.json({
    success: true,
    message: 'File deleted successfully'
  });
}));

// 上传文件
router.post('/upload', authenticate, uploadLimiter, upload.single('file'), asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new AppError('No file uploaded', 400, 'NO_FILE');
  }
  
  const { project_id, folder = 'src' } = req.body;
  
  if (!project_id) {
    throw new AppError('Project ID is required', 400, 'MISSING_PROJECT_ID');
  }
  
  const db = getDatabase();
  
  // 检查项目权限
  const project = await new Promise((resolve, reject) => {
    db.get(
      'SELECT user_id FROM projects WHERE id = ?',
      [project_id],
      (err, project) => {
        if (err) reject(err);
        else resolve(project);
      }
    );
  });
  
  if (!project) {
    // 删除上传的文件
    await fs.unlink(req.file.path).catch(() => {});
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }
  
  if (project.user_id !== req.user.id) {
    // 删除上传的文件
    await fs.unlink(req.file.path).catch(() => {});
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  try {
    // 读取文件内容
    const content = await fs.readFile(req.file.path, 'utf8');
    const fileName = req.file.originalname;
    
    // 检查文件名是否已存在
    const existingFile = await new Promise((resolve, reject) => {
      db.get(
        'SELECT id FROM files WHERE project_id = ? AND name = ? AND folder = ?',
        [project_id, fileName, folder],
        (err, file) => {
          if (err) reject(err);
          else resolve(file);
        }
      );
    });
    
    if (existingFile) {
      throw new AppError('File with this name already exists in the folder', 400, 'FILE_EXISTS');
    }
    
    // 创建文件记录
    const fileId = await new Promise((resolve, reject) => {
      const sql = `
        INSERT INTO files (project_id, name, content, folder)
        VALUES (?, ?, ?, ?)
      `;
      
      db.run(sql, [project_id, fileName, content, folder], function(err) {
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
    
    logger.info('File uploaded', {
      fileId,
      projectId: project_id,
      userId: req.user.id,
      fileName,
      folder,
      fileSize: req.file.size
    });
    
    res.status(201).json({
      success: true,
      message: 'File uploaded successfully',
      data: {
        file: {
          id: fileId,
          name: fileName,
          folder,
          project_id,
          size: req.file.size,
          created_at: new Date().toISOString()
        }
      }
    });
    
  } finally {
    // 删除临时文件
    await fs.unlink(req.file.path).catch(() => {});
  }
}));

// 下载文件
router.get('/:id/download', authenticate, generalLimiter, asyncHandler(async (req, res) => {
  const fileId = parseInt(req.params.id);
  const db = getDatabase();
  
  // 获取文件信息
  const file = await new Promise((resolve, reject) => {
    const sql = `
      SELECT f.name, f.content, p.user_id, p.is_public
      FROM files f
      JOIN projects p ON f.project_id = p.id
      WHERE f.id = ?
    `;
    
    db.get(sql, [fileId], (err, file) => {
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
  
  // 设置响应头
  res.setHeader('Content-Disposition', `attachment; filename="${file.name}"`);
  res.setHeader('Content-Type', 'text/plain');
  
  res.send(file.content);
}));

// 批量删除文件
router.delete('/batch', authenticate, generalLimiter, [
  body('file_ids')
    .isArray({ min: 1 })
    .withMessage('file_ids must be a non-empty array')
    .custom((value) => {
      if (!value.every(id => Number.isInteger(id) && id > 0)) {
        throw new Error('All file IDs must be positive integers');
      }
      return true;
    })
], asyncHandler(async (req, res) => {
  // 检查验证错误
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError('Validation failed', 400, 'VALIDATION_ERROR');
  }
  
  const { file_ids } = req.body;
  const db = getDatabase();
  
  // 检查所有文件的权限
  const files = await new Promise((resolve, reject) => {
    const placeholders = file_ids.map(() => '?').join(',');
    const sql = `
      SELECT f.id, f.name, f.project_id, p.user_id
      FROM files f
      JOIN projects p ON f.project_id = p.id
      WHERE f.id IN (${placeholders})
    `;
    
    db.all(sql, file_ids, (err, files) => {
      if (err) reject(err);
      else resolve(files);
    });
  });
  
  if (files.length !== file_ids.length) {
    throw new AppError('Some files not found', 404, 'FILES_NOT_FOUND');
  }
  
  // 检查权限
  const unauthorizedFiles = files.filter(file => file.user_id !== req.user.id);
  if (unauthorizedFiles.length > 0) {
    throw new AppError('Access denied for some files', 403, 'ACCESS_DENIED');
  }
  
  // 删除文件
  await new Promise((resolve, reject) => {
    const placeholders = file_ids.map(() => '?').join(',');
    const sql = `DELETE FROM files WHERE id IN (${placeholders})`;
    
    db.run(sql, file_ids, (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
  
  // 更新相关项目的updated_at
  const projectIds = [...new Set(files.map(file => file.project_id))];
  for (const projectId of projectIds) {
    await new Promise((resolve, reject) => {
      db.run(
        'UPDATE projects SET updated_at = CURRENT_TIMESTAMP WHERE id = ?',
        [projectId],
        (err) => {
          if (err) reject(err);
          else resolve();
        }
      );
    });
  }
  
  logger.info('Files batch deleted', {
    fileIds: file_ids,
    userId: req.user.id,
    fileNames: files.map(f => f.name)
  });
  
  res.json({
    success: true,
    message: `${file_ids.length} files deleted successfully`
  });
}));

module.exports = router;