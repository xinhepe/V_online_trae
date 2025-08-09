const logger = require('../utils/logger');

// 自定义错误类
class AppError extends Error {
  constructor(message, statusCode, code = null) {
    super(message);
    this.statusCode = statusCode;
    this.status = `${statusCode}`.startsWith('4') ? 'fail' : 'error';
    this.isOperational = true;
    this.code = code;
    
    Error.captureStackTrace(this, this.constructor);
  }
}

// 处理数据库错误
function handleDatabaseError(err) {
  if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
    const field = err.message.includes('username') ? 'username' : 
                  err.message.includes('email') ? 'email' : 'field';
    return new AppError(`${field} already exists`, 400, 'DUPLICATE_ENTRY');
  }
  
  if (err.code === 'SQLITE_CONSTRAINT_FOREIGN_KEY') {
    return new AppError('Referenced record does not exist', 400, 'FOREIGN_KEY_CONSTRAINT');
  }
  
  if (err.code === 'SQLITE_CONSTRAINT_CHECK') {
    return new AppError('Invalid data format', 400, 'CHECK_CONSTRAINT');
  }
  
  return new AppError('Database operation failed', 500, 'DATABASE_ERROR');
}

// 处理JWT错误
function handleJWTError(err) {
  if (err.name === 'JsonWebTokenError') {
    return new AppError('Invalid token', 401, 'INVALID_TOKEN');
  }
  
  if (err.name === 'TokenExpiredError') {
    return new AppError('Token expired', 401, 'TOKEN_EXPIRED');
  }
  
  return new AppError('Authentication failed', 401, 'AUTH_ERROR');
}

// 处理验证错误
function handleValidationError(err) {
  const errors = err.array ? err.array() : [{ msg: err.message }];
  const message = errors.map(error => error.msg).join(', ');
  return new AppError(`Validation error: ${message}`, 400, 'VALIDATION_ERROR');
}

// 处理文件上传错误
function handleMulterError(err) {
  if (err.code === 'LIMIT_FILE_SIZE') {
    return new AppError('File too large', 400, 'FILE_TOO_LARGE');
  }
  
  if (err.code === 'LIMIT_FILE_COUNT') {
    return new AppError('Too many files', 400, 'TOO_MANY_FILES');
  }
  
  if (err.code === 'LIMIT_UNEXPECTED_FILE') {
    return new AppError('Unexpected file field', 400, 'UNEXPECTED_FILE');
  }
  
  return new AppError('File upload failed', 400, 'UPLOAD_ERROR');
}

// 处理Redis错误
function handleRedisError(err) {
  if (err.code === 'ECONNREFUSED') {
    return new AppError('Service temporarily unavailable', 503, 'SERVICE_UNAVAILABLE');
  }
  
  return new AppError('Cache service error', 500, 'CACHE_ERROR');
}

// 发送错误响应
function sendErrorResponse(err, res) {
  const { statusCode, message, code, stack } = err;
  
  // 开发环境返回详细错误信息
  if (process.env.NODE_ENV === 'development') {
    return res.status(statusCode).json({
      success: false,
      error: {
        message,
        code,
        stack,
        statusCode
      }
    });
  }
  
  // 生产环境只返回必要信息
  if (err.isOperational) {
    return res.status(statusCode).json({
      success: false,
      error: {
        message,
        code
      }
    });
  }
  
  // 未知错误，返回通用错误信息
  return res.status(500).json({
    success: false,
    error: {
      message: 'Something went wrong',
      code: 'INTERNAL_ERROR'
    }
  });
}

// 主错误处理中间件
function errorHandler(err, req, res, next) {
  let error = { ...err };
  error.message = err.message;
  
  // 记录错误日志
  logger.error('Error occurred:', {
    message: err.message,
    stack: err.stack,
    url: req.url,
    method: req.method,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    userId: req.user?.id
  });
  
  // 处理不同类型的错误
  if (err.code && err.code.startsWith('SQLITE')) {
    error = handleDatabaseError(err);
  } else if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    error = handleJWTError(err);
  } else if (err.name === 'ValidationError' || (err.array && typeof err.array === 'function')) {
    error = handleValidationError(err);
  } else if (err.code && err.code.startsWith('LIMIT_')) {
    error = handleMulterError(err);
  } else if (err.code === 'ECONNREFUSED' || err.message.includes('Redis')) {
    error = handleRedisError(err);
  } else if (!err.statusCode) {
    // 未处理的错误，设置为500
    error = new AppError('Internal server error', 500, 'INTERNAL_ERROR');
  }
  
  sendErrorResponse(error, res);
}

// 处理未捕获的异步错误
function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

// 404处理器
function notFoundHandler(req, res, next) {
  const error = new AppError(`Route ${req.originalUrl} not found`, 404, 'NOT_FOUND');
  next(error);
}

module.exports = {
  AppError,
  errorHandler,
  asyncHandler,
  notFoundHandler
};