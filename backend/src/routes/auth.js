const express = require('express');
const bcrypt = require('bcryptjs');
const { body, validationResult } = require('express-validator');
const { getDatabase } = require('../database/init');
const { generateToken, authenticate } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimiter');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const router = express.Router();

// 注册验证规则
const registerValidation = [
  body('username')
    .isLength({ min: 3, max: 50 })
    .matches(/^[a-zA-Z0-9_]+$/)
    .withMessage('Username must be 3-50 characters and contain only letters, numbers, and underscores'),
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email'),
  body('password')
    .isLength({ min: 6 })
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('Password must be at least 6 characters with at least one uppercase letter, one lowercase letter, and one number')
];

// 登录验证规则
const loginValidation = [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email'),
  body('password')
    .notEmpty()
    .withMessage('Password is required')
];

// 用户注册
router.post('/register', authLimiter, registerValidation, asyncHandler(async (req, res) => {
  // 检查验证错误
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError('Validation failed', 400, 'VALIDATION_ERROR');
  }
  
  const { username, email, password } = req.body;
  
  const db = getDatabase();
  
  // 检查用户是否已存在
  const existingUser = await new Promise((resolve, reject) => {
    db.get(
      'SELECT id FROM users WHERE email = ? OR username = ?',
      [email, username],
      (err, user) => {
        if (err) reject(err);
        else resolve(user);
      }
    );
  });
  
  if (existingUser) {
    throw new AppError('User already exists', 400, 'USER_EXISTS');
  }
  
  // 加密密码
  const saltRounds = 12;
  const passwordHash = await bcrypt.hash(password, saltRounds);
  
  // 创建用户
  const userId = await new Promise((resolve, reject) => {
    const sql = `
      INSERT INTO users (username, email, password_hash, role, is_member)
      VALUES (?, ?, ?, 'user', FALSE)
    `;
    
    db.run(sql, [username, email, passwordHash], function(err) {
      if (err) {
        reject(err);
      } else {
        resolve(this.lastID);
      }
    });
  });
  
  // 生成JWT token
  const token = generateToken({
    userId,
    username,
    email,
    role: 'user'
  });
  
  logger.info('User registered successfully', {
    userId,
    username,
    email
  });
  
  res.status(201).json({
    success: true,
    message: 'User registered successfully',
    data: {
      user: {
        id: userId,
        username,
        email,
        role: 'user',
        is_member: false
      },
      token
    }
  });
}));

// 用户登录
router.post('/login', authLimiter, loginValidation, asyncHandler(async (req, res) => {
  // 检查验证错误
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError('Validation failed', 400, 'VALIDATION_ERROR');
  }
  
  const { email, password } = req.body;
  
  const db = getDatabase();
  
  // 查找用户
  const user = await new Promise((resolve, reject) => {
    const sql = `
      SELECT id, username, email, password_hash, role, is_member, 
             member_expires_at, ai_quota_used, ai_quota_reset_date
      FROM users 
      WHERE email = ?
    `;
    
    db.get(sql, [email], (err, user) => {
      if (err) reject(err);
      else resolve(user);
    });
  });
  
  if (!user) {
    logger.logSecurity('LOGIN_ATTEMPT_INVALID_EMAIL', null, {
      email,
      ip: req.ip,
      userAgent: req.get('User-Agent')
    });
    throw new AppError('Invalid credentials', 401, 'INVALID_CREDENTIALS');
  }
  
  // 验证密码
  const isPasswordValid = await bcrypt.compare(password, user.password_hash);
  
  if (!isPasswordValid) {
    logger.logSecurity('LOGIN_ATTEMPT_INVALID_PASSWORD', user.id, {
      email,
      ip: req.ip,
      userAgent: req.get('User-Agent')
    });
    throw new AppError('Invalid credentials', 401, 'INVALID_CREDENTIALS');
  }
  
  // 检查会员状态
  let isActiveMember = user.is_member;
  if (user.member_expires_at) {
    const expiresAt = new Date(user.member_expires_at);
    isActiveMember = isActiveMember && expiresAt > new Date();
  }
  
  // 生成JWT token
  const token = generateToken({
    userId: user.id,
    username: user.username,
    email: user.email,
    role: user.role
  });
  
  logger.info('User logged in successfully', {
    userId: user.id,
    username: user.username,
    email: user.email
  });
  
  res.json({
    success: true,
    message: 'Login successful',
    data: {
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
        is_member: user.is_member,
        is_active_member: isActiveMember,
        member_expires_at: user.member_expires_at,
        ai_quota_used: user.ai_quota_used,
        ai_quota_reset_date: user.ai_quota_reset_date
      },
      token
    }
  });
}));

// 获取当前用户信息
router.get('/me', authenticate, asyncHandler(async (req, res) => {
  const user = req.user;
  
  res.json({
    success: true,
    data: {
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
        is_member: user.is_member,
        is_active_member: user.is_active_member,
        member_expires_at: user.member_expires_at,
        ai_quota_used: user.ai_quota_used,
        ai_quota_reset_date: user.ai_quota_reset_date,
        created_at: user.created_at
      }
    }
  });
}));

// 刷新token
router.post('/refresh', authenticate, asyncHandler(async (req, res) => {
  const user = req.user;
  
  // 生成新的token
  const newToken = generateToken({
    userId: user.id,
    username: user.username,
    email: user.email,
    role: user.role
  });
  
  res.json({
    success: true,
    message: 'Token refreshed successfully',
    data: {
      token: newToken
    }
  });
}));

// 修改密码
router.put('/password', authenticate, [
  body('currentPassword')
    .notEmpty()
    .withMessage('Current password is required'),
  body('newPassword')
    .isLength({ min: 6 })
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('New password must be at least 6 characters with at least one uppercase letter, one lowercase letter, and one number')
], asyncHandler(async (req, res) => {
  // 检查验证错误
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError('Validation failed', 400, 'VALIDATION_ERROR');
  }
  
  const { currentPassword, newPassword } = req.body;
  const userId = req.user.id;
  
  const db = getDatabase();
  
  // 获取当前密码哈希
  const user = await new Promise((resolve, reject) => {
    db.get('SELECT password_hash FROM users WHERE id = ?', [userId], (err, user) => {
      if (err) reject(err);
      else resolve(user);
    });
  });
  
  // 验证当前密码
  const isCurrentPasswordValid = await bcrypt.compare(currentPassword, user.password_hash);
  
  if (!isCurrentPasswordValid) {
    throw new AppError('Current password is incorrect', 400, 'INVALID_CURRENT_PASSWORD');
  }
  
  // 加密新密码
  const saltRounds = 12;
  const newPasswordHash = await bcrypt.hash(newPassword, saltRounds);
  
  // 更新密码
  await new Promise((resolve, reject) => {
    const sql = 'UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?';
    
    db.run(sql, [newPasswordHash, userId], (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
  
  logger.logSecurity('PASSWORD_CHANGED', userId, {
    ip: req.ip,
    userAgent: req.get('User-Agent')
  });
  
  res.json({
    success: true,
    message: 'Password updated successfully'
  });
}));

// 用户登出（客户端处理，服务端记录日志）
router.post('/logout', authenticate, asyncHandler(async (req, res) => {
  logger.info('User logged out', {
    userId: req.user.id,
    username: req.user.username
  });
  
  res.json({
    success: true,
    message: 'Logged out successfully'
  });
}));

// 验证token有效性
router.get('/verify', authenticate, asyncHandler(async (req, res) => {
  res.json({
    success: true,
    message: 'Token is valid',
    data: {
      valid: true,
      user: {
        id: req.user.id,
        username: req.user.username,
        role: req.user.role
      }
    }
  });
}));

module.exports = router;