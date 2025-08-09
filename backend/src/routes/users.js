const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const { generalLimiter, strictLimiter } = require('../middleware/rateLimiter');
const {
  validateUserPreferences,
  validateAccountDeletion,
  validatePagination
} = require('../middleware/validation');
const { authenticate, requireRole } = require('../middleware/auth');
const logger = require('../utils/logger');

// 获取用户统计信息
router.get('/stats', 
  generalLimiter,
  authenticate,
  userController.getUserStats
);

// 获取用户活动记录
router.get('/activity', 
  generalLimiter,
  authenticate,
  validatePagination,
  userController.getUserActivity
);

// 获取用户偏好设置
router.get('/preferences', 
  generalLimiter,
  authenticate,
  userController.getPreferences
);

// 更新用户偏好设置
router.put('/preferences', 
  generalLimiter,
  authenticate,
  validateUserPreferences,
  userController.updatePreferences
);

// 获取用户通知
router.get('/notifications', 
  generalLimiter,
  authenticate,
  validatePagination,
  userController.getNotifications
);

// 标记通知为已读
router.put('/notifications/:notificationId/read', 
  generalLimiter,
  authenticate,
  userController.markNotificationRead
);

// 导出用户数据
router.get('/export', 
  generalLimiter,
  authenticate,
  userController.exportUserData
);

// 删除用户账户
router.delete('/account', 
  strictLimiter,
  authenticate,
  validateAccountDeletion,
  userController.deleteAccount
);

// 获取用户配额信息
router.get('/quota', 
  generalLimiter,
  authenticate,
  async (req, res) => {
    try {
      const user = req.user;
      
      // TODO: 实现获取用户配额功能
      res.json({
        success: true,
        data: {
          ai_quota: {
            used: user.ai_quota_used || 0,
            limit: user.is_member ? 1000 : 100,
            reset_date: user.ai_quota_reset_date
          },
          compile_quota: {
            used: 0,
            limit: user.is_member ? 500 : 50,
            reset_date: null
          },
          storage_quota: {
            used: 0,
            limit: user.is_member ? 1024 * 1024 * 1024 : 100 * 1024 * 1024, // 1GB vs 100MB
            unit: 'bytes'
          }
        }
      });
    } catch (error) {
      logger.error('Get user quota error:', error);
      res.status(500).json({
        success: false,
        message: '获取用户配额失败'
      });
    }
  }
);

// 获取用户会员信息
router.get('/membership', 
  generalLimiter,
  authenticate,
  async (req, res) => {
    try {
      const user = req.user;
      
      res.json({
        success: true,
        data: {
          is_member: user.is_member,
          membership_type: user.membership_type || 'free',
          expires_at: user.member_expires_at,
          is_active: user.is_active_member,
          benefits: {
            ai_quota: user.is_member ? 1000 : 100,
            compile_quota: user.is_member ? 500 : 50,
            storage_quota: user.is_member ? '1GB' : '100MB',
            priority_support: user.is_member,
            advanced_features: user.is_member
          }
        }
      });
    } catch (error) {
      logger.error('Get membership info error:', error);
      res.status(500).json({
        success: false,
        message: '获取会员信息失败'
      });
    }
  }
);

// 获取用户安全日志
router.get('/security-logs', 
  generalLimiter,
  authenticate,
  validatePagination,
  async (req, res) => {
    try {
      const userId = req.user.id;
      const { page = 1, limit = 20 } = req.query;
      
      // TODO: 实现获取用户安全日志功能
      res.json({
        success: true,
        data: {
          logs: [],
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total: 0,
            pages: 0
          }
        }
      });
    } catch (error) {
      logger.error('Get security logs error:', error);
      res.status(500).json({
        success: false,
        message: '获取安全日志失败'
      });
    }
  }
);

// 获取用户API密钥
router.get('/api-keys', 
  generalLimiter,
  authenticate,
  async (req, res) => {
    try {
      const userId = req.user.id;
      
      // TODO: 实现获取API密钥功能
      res.json({
        success: true,
        data: {
          api_keys: []
        }
      });
    } catch (error) {
      logger.error('Get API keys error:', error);
      res.status(500).json({
        success: false,
        message: '获取API密钥失败'
      });
    }
  }
);

// 创建API密钥
router.post('/api-keys', 
  generalLimiter,
  authenticate,
  async (req, res) => {
    try {
      const userId = req.user.id;
      const { name, permissions } = req.body;
      
      if (!name || name.trim().length === 0) {
        return res.status(400).json({
          success: false,
          message: 'API密钥名称不能为空'
        });
      }
      
      // TODO: 实现创建API密钥功能
      res.json({
        success: true,
        message: 'API密钥创建功能开发中'
      });
    } catch (error) {
      logger.error('Create API key error:', error);
      res.status(500).json({
        success: false,
        message: '创建API密钥失败'
      });
    }
  }
);

// 删除API密钥
router.delete('/api-keys/:keyId', 
  generalLimiter,
  authenticate,
  async (req, res) => {
    try {
      const { keyId } = req.params;
      const userId = req.user.id;
      
      // TODO: 实现删除API密钥功能
      res.json({
        success: true,
        message: 'API密钥删除功能开发中'
      });
    } catch (error) {
      logger.error('Delete API key error:', error);
      res.status(500).json({
        success: false,
        message: '删除API密钥失败'
      });
    }
  }
);

// 获取用户设备列表
router.get('/devices', 
  generalLimiter,
  authenticate,
  async (req, res) => {
    try {
      const userId = req.user.id;
      
      // TODO: 实现获取用户设备功能
      res.json({
        success: true,
        data: {
          devices: []
        }
      });
    } catch (error) {
      logger.error('Get user devices error:', error);
      res.status(500).json({
        success: false,
        message: '获取用户设备失败'
      });
    }
  }
);

// 注销设备
router.delete('/devices/:deviceId', 
  generalLimiter,
  authenticate,
  async (req, res) => {
    try {
      const { deviceId } = req.params;
      const userId = req.user.id;
      
      // TODO: 实现注销设备功能
      res.json({
        success: true,
        message: '设备注销功能开发中'
      });
    } catch (error) {
      logger.error('Logout device error:', error);
      res.status(500).json({
        success: false,
        message: '注销设备失败'
      });
    }
  }
);

// 管理员路由 - 获取所有用户列表
router.get('/admin/list', 
  generalLimiter,
  authenticate,
  requireRole('admin'),
  validatePagination,
  async (req, res) => {
    try {
      const { page = 1, limit = 20, search, role, membership } = req.query;
      
      // TODO: 实现管理员获取用户列表功能
      res.json({
        success: true,
        data: {
          users: [],
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total: 0,
            pages: 0
          }
        }
      });
    } catch (error) {
      logger.error('Admin get users error:', error);
      res.status(500).json({
        success: false,
        message: '获取用户列表失败'
      });
    }
  }
);

// 管理员路由 - 更新用户状态
router.put('/admin/:userId/status', 
  generalLimiter,
  authenticate,
  requireRole('admin'),
  async (req, res) => {
    try {
      const { userId } = req.params;
      const { status, reason } = req.body;
      
      // TODO: 实现管理员更新用户状态功能
      res.json({
        success: true,
        message: '用户状态更新功能开发中'
      });
    } catch (error) {
      logger.error('Admin update user status error:', error);
      res.status(500).json({
        success: false,
        message: '更新用户状态失败'
      });
    }
  }
);

// 管理员路由 - 重置用户配额
router.post('/admin/:userId/reset-quota', 
  generalLimiter,
  authenticate,
  requireRole('admin'),
  async (req, res) => {
    try {
      const { userId } = req.params;
      const { quota_type } = req.body;
      
      // TODO: 实现管理员重置用户配额功能
      res.json({
        success: true,
        message: '重置用户配额功能开发中'
      });
    } catch (error) {
      logger.error('Admin reset user quota error:', error);
      res.status(500).json({
        success: false,
        message: '重置用户配额失败'
      });
    }
  }
);

module.exports = router;