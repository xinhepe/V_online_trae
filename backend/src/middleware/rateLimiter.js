const rateLimit = require('express-rate-limit');
const { getRedisClient } = require('../services/redis');
const logger = require('../utils/logger');

// Redis存储器
class RedisStore {
  constructor(options = {}) {
    this.prefix = options.prefix || 'rl:';
    this.expiry = options.expiry || 60;
  }
  
  async increment(key) {
    try {
      const client = getRedisClient();
      const fullKey = this.prefix + key;
      
      const current = await client.incr(fullKey);
      
      if (current === 1) {
        await client.expire(fullKey, this.expiry);
      }
      
      const ttl = await client.ttl(fullKey);
      
      return {
        totalHits: current,
        resetTime: new Date(Date.now() + ttl * 1000)
      };
    } catch (error) {
      logger.error('Redis rate limiter error:', error);
      // 如果Redis出错，允许请求通过
      return {
        totalHits: 1,
        resetTime: new Date(Date.now() + this.expiry * 1000)
      };
    }
  }
  
  async decrement(key) {
    try {
      const client = getRedisClient();
      const fullKey = this.prefix + key;
      await client.decr(fullKey);
    } catch (error) {
      logger.error('Redis rate limiter decrement error:', error);
    }
  }
  
  async resetKey(key) {
    try {
      const client = getRedisClient();
      const fullKey = this.prefix + key;
      await client.del(fullKey);
    } catch (error) {
      logger.error('Redis rate limiter reset error:', error);
    }
  }
}

// 基础速率限制配置
const createRateLimiter = (options = {}) => {
  const defaultOptions = {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000, // 15分钟
    max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 100,
    message: {
      success: false,
      error: {
        message: 'Too many requests, please try again later',
        code: 'RATE_LIMIT_EXCEEDED'
      }
    },
    standardHeaders: true,
    legacyHeaders: false,
    store: new RedisStore({
      prefix: options.prefix || 'rl:',
      expiry: Math.ceil((options.windowMs || 15 * 60 * 1000) / 1000)
    }),
    keyGenerator: (req) => {
      // 优先使用用户ID，其次使用IP
      return req.user?.id ? `user:${req.user.id}` : `ip:${req.ip}`;
    },
    handler: (req, res) => {
      logger.logSecurity('RATE_LIMIT_EXCEEDED', req.user?.id, {
        ip: req.ip,
        userAgent: req.get('User-Agent'),
        url: req.url
      });
      
      res.status(429).json(options.message || defaultOptions.message);
    },
    ...options
  };
  
  return rateLimit(defaultOptions);
};

// 通用API速率限制
const generalLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, // 15分钟
  max: 100, // 每15分钟100个请求
  prefix: 'rl:general:'
});

// 严格速率限制
const strictLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, // 15分钟
  max: 10, // 每15分钟10个请求
  prefix: 'rl:general:'
});

// 认证相关的严格限制
const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, // 15分钟
  max: 5, // 每15分钟5次登录尝试
  prefix: 'rl:auth:',
  message: {
    success: false,
    error: {
      message: 'Too many authentication attempts, please try again later',
      code: 'AUTH_RATE_LIMIT_EXCEEDED'
    }
  }
});

// AI请求限制
const aiLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000, // 1小时
  max: (req) => {
    // 根据用户类型设置不同限制
    if (req.user?.is_member) {
      return 100; // 会员用户每小时100次
    }
    return 20; // 免费用户每小时20次
  },
  prefix: 'rl:ai:',
  message: {
    success: false,
    error: {
      message: 'AI request quota exceeded, please upgrade to premium or try again later',
      code: 'AI_QUOTA_EXCEEDED'
    }
  }
});

// 编译请求限制
const compileLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000, // 10分钟
  max: (req) => {
    if (req.user?.is_member) {
      return 50; // 会员用户每10分钟50次编译
    }
    return 10; // 免费用户每10分钟10次编译
  },
  prefix: 'rl:compile:',
  message: {
    success: false,
    error: {
      message: 'Compilation quota exceeded, please try again later',
      code: 'COMPILE_QUOTA_EXCEEDED'
    }
  }
});

// 文件上传限制
const uploadLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000, // 1小时
  max: 20, // 每小时20次上传
  prefix: 'rl:upload:',
  message: {
    success: false,
    error: {
      message: 'Upload quota exceeded, please try again later',
      code: 'UPLOAD_QUOTA_EXCEEDED'
    }
  }
});

// 代码转换限制
const convertLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000, // 1小时
  max: (req) => {
    if (req.user?.is_member) {
      return 30; // 会员用户每小时30次转换
    }
    return 5; // 免费用户每小时5次转换
  },
  prefix: 'rl:convert:',
  message: {
    success: false,
    error: {
      message: 'Code conversion quota exceeded, please try again later',
      code: 'CONVERT_QUOTA_EXCEEDED'
    }
  }
});

// 项目创建限制
const projectCreateLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000, // 1小时
  max: (req) => {
    if (req.user?.is_member) {
      return 20; // 会员用户每小时20个项目
    }
    return 5; // 免费用户每小时5个项目
  },
  prefix: 'rl:project:',
  message: {
    success: false,
    error: {
      message: 'Project creation quota exceeded, please try again later',
      code: 'PROJECT_CREATE_QUOTA_EXCEEDED'
    }
  }
});

// 文件创建限制
const fileCreateLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000, // 1小时
  max: (req) => {
    if (req.user?.is_member) {
      return 100; // 会员用户每小时100个文件
    }
    return 30; // 免费用户每小时30个文件
  },
  prefix: 'rl:file:',
  message: {
    success: false,
    error: {
      message: 'File creation quota exceeded, please try again later',
      code: 'FILE_CREATE_QUOTA_EXCEEDED'
    }
  }
});

// IP白名单检查
function createIPWhitelist(whitelist = []) {
  return (req, res, next) => {
    const clientIP = req.ip || req.connection.remoteAddress;
    
    if (whitelist.length > 0 && !whitelist.includes(clientIP)) {
      logger.logSecurity('IP_NOT_WHITELISTED', null, {
        ip: clientIP,
        userAgent: req.get('User-Agent')
      });
      
      return res.status(403).json({
        success: false,
        error: {
          message: 'Access denied',
          code: 'IP_NOT_ALLOWED'
        }
      });
    }
    
    next();
  };
}

// 动态速率限制（根据服务器负载调整）
function createDynamicLimiter(baseOptions = {}) {
  return (req, res, next) => {
    // 获取系统负载（简化版本）
    const loadAvg = require('os').loadavg()[0];
    const cpuCount = require('os').cpus().length;
    const loadPercentage = (loadAvg / cpuCount) * 100;
    
    // 根据负载调整限制
    let multiplier = 1;
    if (loadPercentage > 80) {
      multiplier = 0.5; // 高负载时减少50%限制
    } else if (loadPercentage > 60) {
      multiplier = 0.7; // 中等负载时减少30%限制
    }
    
    const adjustedMax = Math.floor((baseOptions.max || 100) * multiplier);
    
    const limiter = createRateLimiter({
      ...baseOptions,
      max: adjustedMax
    });
    
    limiter(req, res, next);
  };
}

module.exports = {
  generalLimiter,
  strictLimiter,
  authLimiter,
  aiLimiter,
  compileLimiter,
  uploadLimiter,
  convertLimiter,
  projectCreateLimiter,
  fileCreateLimiter,
  createRateLimiter,
  createIPWhitelist,
  createDynamicLimiter,
  RedisStore
};