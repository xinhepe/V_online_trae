const jwt = require('jsonwebtoken');
const { getDatabase } = require('../database/init');
const { AppError } = require('./errorHandler');
const logger = require('../utils/logger');

// 生成JWT token
function generateToken(payload) {
  return jwt.sign(
    payload,
    process.env.JWT_SECRET,
    {
      expiresIn: process.env.JWT_EXPIRES_IN || '7d',
      issuer: 'v-online',
      audience: 'v-online-users'
    }
  );
}

// 验证JWT token
function verifyToken(token) {
  return jwt.verify(token, process.env.JWT_SECRET, {
    issuer: 'v-online',
    audience: 'v-online-users'
  });
}

// 从请求中提取token
function extractToken(req) {
  let token = null;
  
  // 从Authorization header中提取
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.substring(7);
  }
  
  // 从cookie中提取（如果有的话）
  if (!token && req.cookies && req.cookies.token) {
    token = req.cookies.token;
  }
  
  return token;
}

// 获取用户信息
function getUserById(userId) {
  return new Promise((resolve, reject) => {
    const db = getDatabase();
    const sql = `
      SELECT id, username, email, role, is_member, member_expires_at,
             ai_quota_used, ai_quota_reset_date, created_at
      FROM users 
      WHERE id = ?
    `;
    
    db.get(sql, [userId], (err, user) => {
      if (err) {
        reject(err);
      } else {
        resolve(user);
      }
    });
  });
}

// 检查会员状态
function checkMembershipStatus(user) {
  if (!user.is_member) {
    return false;
  }
  
  if (user.member_expires_at) {
    const expiresAt = new Date(user.member_expires_at);
    return expiresAt > new Date();
  }
  
  return true;
}

// 更新用户最后活动时间
function updateLastActivity(userId) {
  const db = getDatabase();
  const sql = 'UPDATE users SET updated_at = CURRENT_TIMESTAMP WHERE id = ?';
  
  db.run(sql, [userId], (err) => {
    if (err) {
      logger.error('Failed to update user last activity:', err);
    }
  });
}

// 认证中间件
const authenticate = async (req, res, next) => {
  try {
    const token = extractToken(req);
    
    if (!token) {
      throw new AppError('Access token required', 401, 'TOKEN_REQUIRED');
    }
    
    // 验证token
    const decoded = verifyToken(token);
    
    // 获取用户信息
    const user = await getUserById(decoded.userId);
    
    if (!user) {
      throw new AppError('User not found', 401, 'USER_NOT_FOUND');
    }
    
    // 检查会员状态
    user.is_active_member = checkMembershipStatus(user);
    
    // 将用户信息添加到请求对象
    req.user = user;
    req.token = token;
    
    // 更新最后活动时间
    updateLastActivity(user.id);
    
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      next(new AppError('Invalid token', 401, 'INVALID_TOKEN'));
    } else if (error.name === 'TokenExpiredError') {
      next(new AppError('Token expired', 401, 'TOKEN_EXPIRED'));
    } else {
      next(error);
    }
  }
};

// 可选认证中间件（不强制要求登录）
const optionalAuth = async (req, res, next) => {
  try {
    const token = extractToken(req);
    
    if (token) {
      const decoded = verifyToken(token);
      const user = await getUserById(decoded.userId);
      
      if (user) {
        user.is_active_member = checkMembershipStatus(user);
        req.user = user;
        req.token = token;
        updateLastActivity(user.id);
      }
    }
    
    next();
  } catch (error) {
    // 可选认证失败时不阻止请求，但记录日志
    logger.warn('Optional authentication failed:', error.message);
    next();
  }
};

// 角色检查中间件
const requireRole = (roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'AUTH_REQUIRED'));
    }
    
    const userRoles = Array.isArray(req.user.role) ? req.user.role : [req.user.role];
    const requiredRoles = Array.isArray(roles) ? roles : [roles];
    
    const hasRole = requiredRoles.some(role => userRoles.includes(role));
    
    if (!hasRole) {
      logger.logSecurity('INSUFFICIENT_PERMISSIONS', req.user.id, {
        requiredRoles,
        userRoles,
        url: req.url
      });
      
      return next(new AppError('Insufficient permissions', 403, 'INSUFFICIENT_PERMISSIONS'));
    }
    
    next();
  };
};

// 会员检查中间件
const requireMembership = (req, res, next) => {
  if (!req.user) {
    return next(new AppError('Authentication required', 401, 'AUTH_REQUIRED'));
  }
  
  if (!req.user.is_active_member) {
    return next(new AppError('Premium membership required', 403, 'MEMBERSHIP_REQUIRED'));
  }
  
  next();
};

// 项目所有者检查中间件
const requireProjectOwner = async (req, res, next) => {
  try {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'AUTH_REQUIRED'));
    }
    
    const projectId = req.params.id || req.params.projectId;
    
    if (!projectId) {
      return next(new AppError('Project ID required', 400, 'PROJECT_ID_REQUIRED'));
    }
    
    const db = getDatabase();
    const sql = 'SELECT user_id FROM projects WHERE id = ?';
    
    db.get(sql, [projectId], (err, project) => {
      if (err) {
        return next(err);
      }
      
      if (!project) {
        return next(new AppError('Project not found', 404, 'PROJECT_NOT_FOUND'));
      }
      
      if (project.user_id !== req.user.id && req.user.role !== 'admin') {
        logger.logSecurity('UNAUTHORIZED_PROJECT_ACCESS', req.user.id, {
          projectId,
          projectOwnerId: project.user_id
        });
        
        return next(new AppError('Access denied', 403, 'ACCESS_DENIED'));
      }
      
      req.project = project;
      next();
    });
  } catch (error) {
    next(error);
  }
};

// AI配额检查中间件
const checkAIQuota = async (req, res, next) => {
  try {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'AUTH_REQUIRED'));
    }
    
    const today = new Date().toISOString().split('T')[0];
    const resetDate = req.user.ai_quota_reset_date;
    
    // 检查是否需要重置配额
    if (resetDate !== today) {
      const db = getDatabase();
      const sql = `
        UPDATE users 
        SET ai_quota_used = 0, ai_quota_reset_date = ? 
        WHERE id = ?
      `;
      
      await new Promise((resolve, reject) => {
        db.run(sql, [today, req.user.id], (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
      
      req.user.ai_quota_used = 0;
      req.user.ai_quota_reset_date = today;
    }
    
    // 检查配额限制
    const maxQuota = req.user.is_active_member ? 
      parseInt(process.env.AI_MEMBER_DAILY_QUOTA) || 100 :
      parseInt(process.env.AI_FREE_DAILY_QUOTA) || 20;
    
    if (req.user.ai_quota_used >= maxQuota) {
      return next(new AppError('Daily AI quota exceeded', 429, 'AI_QUOTA_EXCEEDED'));
    }
    
    next();
  } catch (error) {
    next(error);
  }
};

// 增加AI配额使用量
const incrementAIQuota = async (userId) => {
  try {
    const db = getDatabase();
    const sql = 'UPDATE users SET ai_quota_used = ai_quota_used + 1 WHERE id = ?';
    
    await new Promise((resolve, reject) => {
      db.run(sql, [userId], (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  } catch (error) {
    logger.error('Failed to increment AI quota:', error);
  }
};

// 检查文件权限中间件
const checkFilePermission = async (req, res, next) => {
  try {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'AUTH_REQUIRED'));
    }
    
    const fileId = req.params.fileId;
    
    if (!fileId) {
      return next(new AppError('File ID required', 400, 'FILE_ID_REQUIRED'));
    }
    
    const db = getDatabase();
    const sql = `
      SELECT f.project_id, p.user_id, p.is_public
      FROM files f
      JOIN projects p ON f.project_id = p.id
      WHERE f.id = ?
    `;
    
    db.get(sql, [fileId], (err, result) => {
      if (err) {
        return next(err);
      }
      
      if (!result) {
        return next(new AppError('File not found', 404, 'FILE_NOT_FOUND'));
      }
      
      // 项目所有者有权限
      if (result.user_id === req.user.id) {
        return next();
      }
      
      // 公开项目允许读取
      if (result.is_public && req.method === 'GET') {
        return next();
      }
      
      // 管理员有权限
      if (req.user.role === 'admin') {
        return next();
      }
      
      logger.logSecurity('UNAUTHORIZED_FILE_ACCESS', req.user.id, {
        fileId,
        projectId: result.project_id,
        projectOwnerId: result.user_id
      });
      
      return next(new AppError('Access denied', 403, 'ACCESS_DENIED'));
     });
   } catch (error) {
     next(error);
   }
 };

module.exports = {
  generateToken,
  verifyToken,
  authenticate,
  optionalAuth,
  requireRole,
  requireMembership,
  requireProjectOwner,
  checkFilePermission,
  checkAIQuota,
  incrementAIQuota,
  getUserById,
  checkMembershipStatus
};