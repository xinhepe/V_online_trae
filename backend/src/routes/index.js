const express = require('express');
const router = express.Router();
const { generalLimiter } = require('../middleware/rateLimiter');
const logger = require('../utils/logger');

// 导入各个路由模块
const authRoutes = require('./auth');
const projectRoutes = require('./projects');
const fileRoutes = require('./files');
const compileRoutes = require('./compile');
const userRoutes = require('./users');

// API版本信息
router.get('/', generalLimiter, (req, res) => {
  res.json({
    success: true,
    message: 'HDL Online IDE API',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    endpoints: {
      auth: '/api/auth',
      projects: '/api/projects',
      files: '/api/files',
      compile: '/api/compile',
      users: '/api/users',
      ai: '/api/ai',
      convert: '/api/convert'
    }
  });
});

// 健康检查
router.get('/health', (req, res) => {
  res.json({
    success: true,
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    version: process.version
  });
});

// 系统状态
router.get('/status', generalLimiter, async (req, res) => {
  try {
    const os = require('os');
    
    res.json({
      success: true,
      data: {
        server: {
          uptime: process.uptime(),
          memory: process.memoryUsage(),
          cpu_usage: process.cpuUsage(),
          node_version: process.version,
          platform: process.platform,
          arch: process.arch
        },
        system: {
          hostname: os.hostname(),
          type: os.type(),
          platform: os.platform(),
          arch: os.arch(),
          release: os.release(),
          uptime: os.uptime(),
          loadavg: os.loadavg(),
          totalmem: os.totalmem(),
          freemem: os.freemem(),
          cpus: os.cpus().length
        },
        services: {
          database: 'connected', // TODO: 实际检查数据库连接
          redis: 'connected',    // TODO: 实际检查Redis连接
          docker: 'connected'    // TODO: 实际检查Docker连接
        }
      }
    });
  } catch (error) {
    logger.error('Get system status error:', error);
    res.status(500).json({
      success: false,
      message: '获取系统状态失败'
    });
  }
});

// 注册路由模块
router.use('/auth', authRoutes);
router.use('/projects', projectRoutes);
router.use('/files', fileRoutes);
router.use('/compile', compileRoutes);
router.use('/users', userRoutes);

// AI相关路由（占位符）
router.use('/ai', generalLimiter, (req, res) => {
  res.json({
    success: true,
    message: 'AI功能开发中',
    available_endpoints: [
      'POST /api/ai/chat - AI聊天助手',
      'POST /api/ai/code-review - 代码审查',
      'POST /api/ai/code-complete - 代码补全',
      'POST /api/ai/debug-help - 调试帮助',
      'GET /api/ai/models - 可用模型列表'
    ]
  });
});

// 代码转换路由（占位符）
router.use('/convert', generalLimiter, (req, res) => {
  res.json({
    success: true,
    message: '代码转换功能开发中',
    available_endpoints: [
      'POST /api/convert/verilog-to-vhdl - Verilog转VHDL',
      'POST /api/convert/vhdl-to-verilog - VHDL转Verilog',
      'POST /api/convert/c-to-verilog - C语言转Verilog',
      'POST /api/convert/optimize - 代码优化',
      'GET /api/convert/formats - 支持的格式列表'
    ]
  });
});

// 教程和文档路由（占位符）
router.use('/tutorials', generalLimiter, (req, res) => {
  res.json({
    success: true,
    message: '教程功能开发中',
    available_endpoints: [
      'GET /api/tutorials/list - 教程列表',
      'GET /api/tutorials/:id - 获取教程详情',
      'POST /api/tutorials/:id/progress - 更新学习进度',
      'GET /api/tutorials/categories - 教程分类'
    ]
  });
});

// 代码片段路由（占位符）
router.use('/snippets', generalLimiter, (req, res) => {
  res.json({
    success: true,
    message: '代码片段功能开发中',
    available_endpoints: [
      'GET /api/snippets/list - 代码片段列表',
      'POST /api/snippets - 创建代码片段',
      'GET /api/snippets/:id - 获取代码片段',
      'PUT /api/snippets/:id - 更新代码片段',
      'DELETE /api/snippets/:id - 删除代码片段'
    ]
  });
});

// 支付和会员路由（占位符）
router.use('/payment', generalLimiter, (req, res) => {
  res.json({
    success: true,
    message: '支付功能开发中',
    available_endpoints: [
      'GET /api/payment/plans - 会员套餐列表',
      'POST /api/payment/create-order - 创建订单',
      'GET /api/payment/orders - 订单历史',
      'POST /api/payment/webhook - 支付回调'
    ]
  });
});

// 管理员路由（占位符）
router.use('/admin', generalLimiter, (req, res) => {
  res.json({
    success: true,
    message: '管理员功能开发中',
    available_endpoints: [
      'GET /api/admin/dashboard - 管理员仪表板',
      'GET /api/admin/users - 用户管理',
      'GET /api/admin/projects - 项目管理',
      'GET /api/admin/system - 系统监控',
      'GET /api/admin/logs - 系统日志'
    ]
  });
});

// 统计和分析路由（占位符）
router.use('/analytics', generalLimiter, (req, res) => {
  res.json({
    success: true,
    message: '统计分析功能开发中',
    available_endpoints: [
      'GET /api/analytics/overview - 总览统计',
      'GET /api/analytics/users - 用户统计',
      'GET /api/analytics/projects - 项目统计',
      'GET /api/analytics/usage - 使用情况统计'
    ]
  });
});

// 通知路由（占位符）
router.use('/notifications', generalLimiter, (req, res) => {
  res.json({
    success: true,
    message: '通知功能开发中',
    available_endpoints: [
      'GET /api/notifications - 获取通知列表',
      'PUT /api/notifications/:id/read - 标记为已读',
      'POST /api/notifications/settings - 更新通知设置',
      'DELETE /api/notifications/:id - 删除通知'
    ]
  });
});

// 搜索路由（占位符）
router.use('/search', generalLimiter, (req, res) => {
  res.json({
    success: true,
    message: '搜索功能开发中',
    available_endpoints: [
      'GET /api/search/projects - 搜索项目',
      'GET /api/search/files - 搜索文件',
      'GET /api/search/users - 搜索用户',
      'GET /api/search/global - 全局搜索'
    ]
  });
});

// 404处理
router.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: 'API endpoint not found',
    path: req.originalUrl,
    method: req.method,
    timestamp: new Date().toISOString()
  });
});

module.exports = router;