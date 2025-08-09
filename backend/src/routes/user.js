const express = require('express');
const { body, validationResult } = require('express-validator');
const { getDatabase } = require('../database/init');
const { authenticate, requireRole } = require('../middleware/auth');
const { generalLimiter } = require('../middleware/rateLimiter');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const router = express.Router();

// 获取用户列表（管理员功能）
router.get('/', authenticate, requireRole('admin'), generalLimiter, asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, search = '', role = '', is_member = '' } = req.query;
  
  const offset = (parseInt(page) - 1) * parseInt(limit);
  const db = getDatabase();
  
  // 构建查询条件
  let whereClause = 'WHERE 1=1';
  const params = [];
  
  if (search) {
    whereClause += ' AND (username LIKE ? OR email LIKE ?)';
    params.push(`%${search}%`, `%${search}%`);
  }
  
  if (role) {
    whereClause += ' AND role = ?';
    params.push(role);
  }
  
  if (is_member !== '') {
    whereClause += ' AND is_member = ?';
    params.push(is_member === 'true' ? 1 : 0);
  }
  
  // 获取用户列表
  const users = await new Promise((resolve, reject) => {
    const sql = `
      SELECT id, username, email, role, is_member, member_expires_at,
             ai_quota_used, ai_quota_reset_date, created_at, updated_at
      FROM users 
      ${whereClause}
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?
    `;
    
    db.all(sql, [...params, parseInt(limit), offset], (err, users) => {
      if (err) reject(err);
      else resolve(users);
    });
  });
  
  // 获取总数
  const total = await new Promise((resolve, reject) => {
    const countSql = `SELECT COUNT(*) as count FROM users ${whereClause}`;
    
    db.get(countSql, params, (err, result) => {
      if (err) reject(err);
      else resolve(result.count);
    });
  });
  
  res.json({
    success: true,
    data: {
      users: users.map(user => ({
        ...user,
        is_active_member: user.is_member && (!user.member_expires_at || new Date(user.member_expires_at) > new Date())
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

// 获取单个用户信息
router.get('/:id', authenticate, generalLimiter, asyncHandler(async (req, res) => {
  const userId = parseInt(req.params.id);
  
  // 检查权限：只能查看自己的信息或管理员可以查看所有
  if (req.user.id !== userId && req.user.role !== 'admin') {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  const db = getDatabase();
  
  const user = await new Promise((resolve, reject) => {
    const sql = `
      SELECT id, username, email, role, is_member, member_expires_at,
             ai_quota_used, ai_quota_reset_date, created_at, updated_at
      FROM users 
      WHERE id = ?
    `;
    
    db.get(sql, [userId], (err, user) => {
      if (err) reject(err);
      else resolve(user);
    });
  });
  
  if (!user) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }
  
  // 获取用户统计信息
  const stats = await new Promise((resolve, reject) => {
    const sql = `
      SELECT 
        (SELECT COUNT(*) FROM projects WHERE user_id = ?) as project_count,
        (SELECT COUNT(*) FROM compile_records WHERE user_id = ?) as compile_count,
        (SELECT COUNT(*) FROM ai_chat_records WHERE user_id = ?) as ai_chat_count
    `;
    
    db.get(sql, [userId, userId, userId], (err, stats) => {
      if (err) reject(err);
      else resolve(stats);
    });
  });
  
  res.json({
    success: true,
    data: {
      user: {
        ...user,
        is_active_member: user.is_member && (!user.member_expires_at || new Date(user.member_expires_at) > new Date()),
        stats
      }
    }
  });
}));

// 更新用户信息
router.put('/:id', authenticate, [
  body('username')
    .optional()
    .isLength({ min: 3, max: 50 })
    .matches(/^[a-zA-Z0-9_]+$/)
    .withMessage('Username must be 3-50 characters and contain only letters, numbers, and underscores'),
  body('email')
    .optional()
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email')
], asyncHandler(async (req, res) => {
  const userId = parseInt(req.params.id);
  
  // 检查权限：只能修改自己的信息或管理员可以修改所有
  if (req.user.id !== userId && req.user.role !== 'admin') {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  // 检查验证错误
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError('Validation failed', 400, 'VALIDATION_ERROR');
  }
  
  const { username, email } = req.body;
  const db = getDatabase();
  
  // 检查用户是否存在
  const existingUser = await new Promise((resolve, reject) => {
    db.get('SELECT id FROM users WHERE id = ?', [userId], (err, user) => {
      if (err) reject(err);
      else resolve(user);
    });
  });
  
  if (!existingUser) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }
  
  // 检查用户名和邮箱是否已被其他用户使用
  if (username || email) {
    const duplicateUser = await new Promise((resolve, reject) => {
      let sql = 'SELECT id FROM users WHERE id != ?';
      const params = [userId];
      
      if (username && email) {
        sql += ' AND (username = ? OR email = ?)';
        params.push(username, email);
      } else if (username) {
        sql += ' AND username = ?';
        params.push(username);
      } else if (email) {
        sql += ' AND email = ?';
        params.push(email);
      }
      
      db.get(sql, params, (err, user) => {
        if (err) reject(err);
        else resolve(user);
      });
    });
    
    if (duplicateUser) {
      throw new AppError('Username or email already exists', 400, 'DUPLICATE_USER');
    }
  }
  
  // 构建更新语句
  const updates = [];
  const params = [];
  
  if (username) {
    updates.push('username = ?');
    params.push(username);
  }
  
  if (email) {
    updates.push('email = ?');
    params.push(email);
  }
  
  if (updates.length === 0) {
    throw new AppError('No fields to update', 400, 'NO_UPDATES');
  }
  
  updates.push('updated_at = CURRENT_TIMESTAMP');
  params.push(userId);
  
  // 执行更新
  await new Promise((resolve, reject) => {
    const sql = `UPDATE users SET ${updates.join(', ')} WHERE id = ?`;
    
    db.run(sql, params, (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
  
  logger.info('User updated', {
    userId,
    updatedBy: req.user.id,
    updates: { username, email }
  });
  
  res.json({
    success: true,
    message: 'User updated successfully'
  });
}));

// 更新用户角色（管理员功能）
router.put('/:id/role', authenticate, requireRole('admin'), [
  body('role')
    .isIn(['user', 'admin'])
    .withMessage('Role must be either user or admin')
], asyncHandler(async (req, res) => {
  const userId = parseInt(req.params.id);
  const { role } = req.body;
  
  // 检查验证错误
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError('Validation failed', 400, 'VALIDATION_ERROR');
  }
  
  // 不能修改自己的角色
  if (req.user.id === userId) {
    throw new AppError('Cannot modify your own role', 400, 'CANNOT_MODIFY_OWN_ROLE');
  }
  
  const db = getDatabase();
  
  // 检查用户是否存在
  const user = await new Promise((resolve, reject) => {
    db.get('SELECT id, role FROM users WHERE id = ?', [userId], (err, user) => {
      if (err) reject(err);
      else resolve(user);
    });
  });
  
  if (!user) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }
  
  // 更新角色
  await new Promise((resolve, reject) => {
    const sql = 'UPDATE users SET role = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?';
    
    db.run(sql, [role, userId], (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
  
  logger.logSecurity('USER_ROLE_CHANGED', req.user.id, {
    targetUserId: userId,
    oldRole: user.role,
    newRole: role
  });
  
  res.json({
    success: true,
    message: 'User role updated successfully'
  });
}));

// 更新会员状态（管理员功能）
router.put('/:id/membership', authenticate, requireRole('admin'), [
  body('is_member')
    .isBoolean()
    .withMessage('is_member must be a boolean'),
  body('member_expires_at')
    .optional()
    .isISO8601()
    .withMessage('member_expires_at must be a valid date')
], asyncHandler(async (req, res) => {
  const userId = parseInt(req.params.id);
  const { is_member, member_expires_at } = req.body;
  
  // 检查验证错误
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError('Validation failed', 400, 'VALIDATION_ERROR');
  }
  
  const db = getDatabase();
  
  // 检查用户是否存在
  const user = await new Promise((resolve, reject) => {
    db.get('SELECT id FROM users WHERE id = ?', [userId], (err, user) => {
      if (err) reject(err);
      else resolve(user);
    });
  });
  
  if (!user) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }
  
  // 更新会员状态
  await new Promise((resolve, reject) => {
    const sql = `
      UPDATE users 
      SET is_member = ?, member_expires_at = ?, updated_at = CURRENT_TIMESTAMP 
      WHERE id = ?
    `;
    
    db.run(sql, [is_member, member_expires_at || null, userId], (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
  
  logger.logSecurity('USER_MEMBERSHIP_CHANGED', req.user.id, {
    targetUserId: userId,
    is_member,
    member_expires_at
  });
  
  res.json({
    success: true,
    message: 'User membership updated successfully'
  });
}));

// 删除用户（管理员功能）
router.delete('/:id', authenticate, requireRole('admin'), asyncHandler(async (req, res) => {
  const userId = parseInt(req.params.id);
  
  // 不能删除自己
  if (req.user.id === userId) {
    throw new AppError('Cannot delete your own account', 400, 'CANNOT_DELETE_SELF');
  }
  
  const db = getDatabase();
  
  // 检查用户是否存在
  const user = await new Promise((resolve, reject) => {
    db.get('SELECT id, username FROM users WHERE id = ?', [userId], (err, user) => {
      if (err) reject(err);
      else resolve(user);
    });
  });
  
  if (!user) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }
  
  // 删除用户（级联删除会自动处理相关数据）
  await new Promise((resolve, reject) => {
    db.run('DELETE FROM users WHERE id = ?', [userId], (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
  
  logger.logSecurity('USER_DELETED', req.user.id, {
    deletedUserId: userId,
    deletedUsername: user.username
  });
  
  res.json({
    success: true,
    message: 'User deleted successfully'
  });
}));

// 重置用户AI配额（管理员功能）
router.post('/:id/reset-ai-quota', authenticate, requireRole('admin'), asyncHandler(async (req, res) => {
  const userId = parseInt(req.params.id);
  const db = getDatabase();
  
  // 检查用户是否存在
  const user = await new Promise((resolve, reject) => {
    db.get('SELECT id FROM users WHERE id = ?', [userId], (err, user) => {
      if (err) reject(err);
      else resolve(user);
    });
  });
  
  if (!user) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }
  
  // 重置AI配额
  await new Promise((resolve, reject) => {
    const sql = `
      UPDATE users 
      SET ai_quota_used = 0, ai_quota_reset_date = date('now'), updated_at = CURRENT_TIMESTAMP 
      WHERE id = ?
    `;
    
    db.run(sql, [userId], (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
  
  logger.info('AI quota reset', {
    userId,
    resetBy: req.user.id
  });
  
  res.json({
    success: true,
    message: 'AI quota reset successfully'
  });
}));

module.exports = router;