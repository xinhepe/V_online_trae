const { validationResult } = require('express-validator');
const User = require('../models/User');
const Project = require('../models/Project');
const logger = require('../utils/logger');
const { getDatabase } = require('../database/init');

class UserController {
  // 获取用户统计信息
  static async getUserStats(req, res) {
    try {
      const userId = req.user.id;
      
      const user = await User.findById(userId);
      if (!user) {
        return res.status(404).json({
          success: false,
          message: '用户不存在'
        });
      }

      // 获取用户统计信息
      const stats = await user.getStats();
      
      // 获取项目统计
      const projects = await Project.findByUserId(userId);
      const projectStats = {
        total: projects.length,
        public: projects.filter(p => p.is_public).length,
        private: projects.filter(p => !p.is_public).length,
        byLanguage: {}
      };
      
      projects.forEach(project => {
        const lang = project.language || 'unknown';
        projectStats.byLanguage[lang] = (projectStats.byLanguage[lang] || 0) + 1;
      });
      
      const db = getDatabase();
      
      // 获取编译统计
      const compileStats = await new Promise((resolve, reject) => {
        db.get(
          `SELECT 
             COUNT(*) as total,
             SUM(CASE WHEN success = 1 THEN 1 ELSE 0 END) as successful,
             SUM(CASE WHEN success = 0 THEN 1 ELSE 0 END) as failed
           FROM compile_records WHERE user_id = ?`,
          [userId],
          (err, row) => {
            if (err) reject(err);
            else resolve(row);
          }
        );
      });
      
      // 获取仿真统计
      const simulationStats = await new Promise((resolve, reject) => {
        db.get(
          `SELECT 
             COUNT(*) as total,
             SUM(CASE WHEN success = 1 THEN 1 ELSE 0 END) as successful,
             SUM(CASE WHEN success = 0 THEN 1 ELSE 0 END) as failed
           FROM simulation_records WHERE user_id = ?`,
          [userId],
          (err, row) => {
            if (err) reject(err);
            else resolve(row);
          }
        );
      });
      
      // 获取AI使用统计
      const aiStats = await new Promise((resolve, reject) => {
        db.get(
          `SELECT 
             COUNT(*) as total_chats,
             SUM(LENGTH(user_message) + LENGTH(ai_response)) as total_tokens
           FROM ai_chat_records WHERE user_id = ?`,
          [userId],
          (err, row) => {
            if (err) reject(err);
            else resolve(row);
          }
        );
      });
      
      // 检查AI配额
      const aiQuota = await user.checkAIQuota();
      
      res.json({
        success: true,
        data: {
          user: user.toSafeJSON(),
          stats: {
            ...stats,
            projects: projectStats,
            compile: compileStats || { total: 0, successful: 0, failed: 0 },
            simulation: simulationStats || { total: 0, successful: 0, failed: 0 },
            ai: {
              ...aiStats,
              quota: aiQuota,
              isMemberActive: user.isMemberActive()
            }
          }
        }
      });
    } catch (error) {
      logger.error('Get user stats error:', error);
      res.status(500).json({
        success: false,
        message: '获取用户统计失败'
      });
    }
  }

  // 获取用户活动记录
  static async getUserActivity(req, res) {
    try {
      const userId = req.user.id;
      const { page = 1, limit = 50, type = '' } = req.query;
      
      const offset = (parseInt(page) - 1) * parseInt(limit);
      const db = getDatabase();
      
      let activities = [];
      
      // 获取项目活动
      if (!type || type === 'project') {
        const projectActivities = await new Promise((resolve, reject) => {
          db.all(
            `SELECT 'project' as type, 'created' as action, name as target, created_at as timestamp
             FROM projects WHERE user_id = ?
             ORDER BY created_at DESC LIMIT ?`,
            [userId, parseInt(limit)],
            (err, rows) => {
              if (err) reject(err);
              else resolve(rows || []);
            }
          );
        });
        activities = activities.concat(projectActivities);
      }
      
      // 获取编译活动
      if (!type || type === 'compile') {
        const compileActivities = await new Promise((resolve, reject) => {
          db.all(
            `SELECT 'compile' as type, 
                    CASE WHEN success = 1 THEN 'success' ELSE 'failed' END as action,
                    p.name as target, 
                    c.completed_at as timestamp
             FROM compile_records c
             JOIN projects p ON c.project_id = p.id
             WHERE c.user_id = ? AND c.completed_at IS NOT NULL
             ORDER BY c.completed_at DESC LIMIT ?`,
            [userId, parseInt(limit)],
            (err, rows) => {
              if (err) reject(err);
              else resolve(rows || []);
            }
          );
        });
        activities = activities.concat(compileActivities);
      }
      
      // 获取仿真活动
      if (!type || type === 'simulation') {
        const simulationActivities = await new Promise((resolve, reject) => {
          db.all(
            `SELECT 'simulation' as type,
                    CASE WHEN success = 1 THEN 'success' ELSE 'failed' END as action,
                    p.name as target,
                    s.completed_at as timestamp
             FROM simulation_records s
             JOIN projects p ON s.project_id = p.id
             WHERE s.user_id = ? AND s.completed_at IS NOT NULL
             ORDER BY s.completed_at DESC LIMIT ?`,
            [userId, parseInt(limit)],
            (err, rows) => {
              if (err) reject(err);
              else resolve(rows || []);
            }
          );
        });
        activities = activities.concat(simulationActivities);
      }
      
      // 获取AI聊天活动
      if (!type || type === 'ai') {
        const aiActivities = await new Promise((resolve, reject) => {
          db.all(
            `SELECT 'ai' as type, 'chat' as action, 
                    SUBSTR(user_message, 1, 50) || '...' as target,
                    created_at as timestamp
             FROM ai_chat_records
             WHERE user_id = ?
             ORDER BY created_at DESC LIMIT ?`,
            [userId, parseInt(limit)],
            (err, rows) => {
              if (err) reject(err);
              else resolve(rows || []);
            }
          );
        });
        activities = activities.concat(aiActivities);
      }
      
      // 按时间排序并分页
      activities.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
      const paginatedActivities = activities.slice(offset, offset + parseInt(limit));
      
      res.json({
        success: true,
        data: {
          activities: paginatedActivities,
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total: activities.length
          }
        }
      });
    } catch (error) {
      logger.error('Get user activity error:', error);
      res.status(500).json({
        success: false,
        message: '获取用户活动失败'
      });
    }
  }

  // 更新用户偏好设置
  static async updatePreferences(req, res) {
    try {
      // 验证输入数据
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          success: false,
          message: '输入数据验证失败',
          errors: errors.array()
        });
      }

      const userId = req.user.id;
      const { theme, language, editor_settings, notification_settings } = req.body;
      
      const user = await User.findById(userId);
      if (!user) {
        return res.status(404).json({
          success: false,
          message: '用户不存在'
        });
      }

      // 构建偏好设置对象
      const preferences = {
        theme: theme || 'light',
        language: language || 'zh-CN',
        editor_settings: editor_settings || {
          fontSize: 14,
          tabSize: 2,
          wordWrap: true,
          minimap: true,
          autoSave: true
        },
        notification_settings: notification_settings || {
          email: true,
          compile_complete: true,
          simulation_complete: true,
          ai_response: true
        }
      };

      // 更新用户偏好
      await user.update({
        preferences: JSON.stringify(preferences)
      });

      res.json({
        success: true,
        message: '偏好设置更新成功',
        data: {
          preferences
        }
      });

      logger.info(`User preferences updated: ${userId}`);
    } catch (error) {
      logger.error('Update preferences error:', error);
      res.status(500).json({
        success: false,
        message: '更新偏好设置失败'
      });
    }
  }

  // 获取用户偏好设置
  static async getPreferences(req, res) {
    try {
      const userId = req.user.id;
      
      const user = await User.findById(userId);
      if (!user) {
        return res.status(404).json({
          success: false,
          message: '用户不存在'
        });
      }

      const preferences = user.preferences ? JSON.parse(user.preferences) : {
        theme: 'light',
        language: 'zh-CN',
        editor_settings: {
          fontSize: 14,
          tabSize: 2,
          wordWrap: true,
          minimap: true,
          autoSave: true
        },
        notification_settings: {
          email: true,
          compile_complete: true,
          simulation_complete: true,
          ai_response: true
        }
      };

      res.json({
        success: true,
        data: {
          preferences
        }
      });
    } catch (error) {
      logger.error('Get preferences error:', error);
      res.status(500).json({
        success: false,
        message: '获取偏好设置失败'
      });
    }
  }

  // 删除用户账户
  static async deleteAccount(req, res) {
    try {
      // 验证输入数据
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          success: false,
          message: '输入数据验证失败',
          errors: errors.array()
        });
      }

      const userId = req.user.id;
      const { password, confirmation } = req.body;
      
      if (confirmation !== 'DELETE_MY_ACCOUNT') {
        return res.status(400).json({
          success: false,
          message: '确认文本不正确'
        });
      }
      
      const user = await User.findById(userId);
      if (!user) {
        return res.status(404).json({
          success: false,
          message: '用户不存在'
        });
      }

      // 验证密码
      const isValidPassword = await user.validatePassword(password);
      if (!isValidPassword) {
        return res.status(401).json({
          success: false,
          message: '密码错误'
        });
      }

      const db = getDatabase();
      
      // 删除用户相关数据
      await new Promise((resolve, reject) => {
        db.run('BEGIN TRANSACTION', (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
      
      try {
        // 删除AI聊天记录
        await new Promise((resolve, reject) => {
          db.run('DELETE FROM ai_chat_records WHERE user_id = ?', [userId], (err) => {
            if (err) reject(err);
            else resolve();
          });
        });
        
        // 删除仿真记录
        await new Promise((resolve, reject) => {
          db.run('DELETE FROM simulation_records WHERE user_id = ?', [userId], (err) => {
            if (err) reject(err);
            else resolve();
          });
        });
        
        // 删除编译记录
        await new Promise((resolve, reject) => {
          db.run('DELETE FROM compile_records WHERE user_id = ?', [userId], (err) => {
            if (err) reject(err);
            else resolve();
          });
        });
        
        // 删除文件
        await new Promise((resolve, reject) => {
          db.run(`DELETE FROM files WHERE project_id IN 
                        (SELECT id FROM projects WHERE user_id = ?)`, [userId], (err) => {
            if (err) reject(err);
            else resolve();
          });
        });
        
        // 删除项目
        await new Promise((resolve, reject) => {
          db.run('DELETE FROM projects WHERE user_id = ?', [userId], (err) => {
            if (err) reject(err);
            else resolve();
          });
        });
        
        // 删除支付记录
        await new Promise((resolve, reject) => {
          db.run('DELETE FROM payment_records WHERE user_id = ?', [userId], (err) => {
            if (err) reject(err);
            else resolve();
          });
        });
        
        // 删除用户
        await new Promise((resolve, reject) => {
          db.run('DELETE FROM users WHERE id = ?', [userId], (err) => {
            if (err) reject(err);
            else resolve();
          });
        });
        
        await new Promise((resolve, reject) => {
          db.run('COMMIT', (err) => {
            if (err) reject(err);
            else resolve();
          });
        });
        
        res.json({
          success: true,
          message: '账户删除成功'
        });

        logger.info(`User account deleted: ${userId}`);
      } catch (error) {
        await new Promise((resolve, reject) => {
          db.run('ROLLBACK', (err) => {
            if (err) reject(err);
            else resolve();
          });
        });
        throw error;
      }
    } catch (error) {
      logger.error('Delete account error:', error);
      res.status(500).json({
        success: false,
        message: '删除账户失败'
      });
    }
  }

  // 导出用户数据
  static async exportUserData(req, res) {
    try {
      const userId = req.user.id;
      
      const user = await User.findById(userId);
      if (!user) {
        return res.status(404).json({
          success: false,
          message: '用户不存在'
        });
      }

      // 获取用户所有数据
      const userData = {
        user: user.toSafeJSON(),
        projects: await Project.findByUserId(userId),
        files: [],
        compileRecords: [],
        simulationRecords: [],
        aiChatRecords: []
      };
      
      // 获取所有项目的文件
      for (const project of userData.projects) {
        const projectFiles = await File.findByProjectId(project.id);
        userData.files = userData.files.concat(projectFiles);
      }
      
      // 获取编译记录
      userData.compileRecords = await db.all(
        'SELECT * FROM compile_records WHERE user_id = ? ORDER BY created_at DESC',
        [userId]
      );
      
      // 获取仿真记录
      userData.simulationRecords = await db.all(
        'SELECT * FROM simulation_records WHERE user_id = ? ORDER BY created_at DESC',
        [userId]
      );
      
      // 获取AI聊天记录
      userData.aiChatRecords = await db.all(
        'SELECT * FROM ai_chat_records WHERE user_id = ? ORDER BY created_at DESC',
        [userId]
      );
      
      // 设置响应头
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="user_data_${userId}_${Date.now()}.json"`);
      
      res.json({
        success: true,
        exportDate: new Date().toISOString(),
        data: userData
      });

      logger.info(`User data exported: ${userId}`);
    } catch (error) {
      logger.error('Export user data error:', error);
      res.status(500).json({
        success: false,
        message: '导出用户数据失败'
      });
    }
  }

  // 获取用户通知
  static async getNotifications(req, res) {
    try {
      const userId = req.user.id;
      const { page = 1, limit = 20, unread_only = false } = req.query;
      
      // 这里简化处理，实际应该有专门的通知表
      // 目前从各种记录中生成通知
      let notifications = [];
      
      // 获取最近的编译完成通知
      const recentCompiles = await db.all(
        `SELECT 'compile' as type, 
                CASE WHEN success = 1 THEN 'success' ELSE 'failed' END as status,
                p.name as project_name,
                c.completed_at as timestamp
         FROM compile_records c
         JOIN projects p ON c.project_id = p.id
         WHERE c.user_id = ? AND c.completed_at IS NOT NULL
         ORDER BY c.completed_at DESC LIMIT 10`,
        [userId]
      );
      
      recentCompiles.forEach(compile => {
        notifications.push({
          id: `compile_${compile.timestamp}`,
          type: 'compile',
          title: `编译${compile.status === 'success' ? '成功' : '失败'}`,
          message: `项目 "${compile.project_name}" 编译${compile.status === 'success' ? '成功' : '失败'}`,
          timestamp: compile.timestamp,
          read: true // 简化处理，实际应该有读取状态
        });
      });
      
      // 获取最近的仿真完成通知
      const recentSimulations = await db.all(
        `SELECT 'simulation' as type,
                CASE WHEN success = 1 THEN 'success' ELSE 'failed' END as status,
                p.name as project_name,
                s.completed_at as timestamp
         FROM simulation_records s
         JOIN projects p ON s.project_id = p.id
         WHERE s.user_id = ? AND s.completed_at IS NOT NULL
         ORDER BY s.completed_at DESC LIMIT 10`,
        [userId]
      );
      
      recentSimulations.forEach(simulation => {
        notifications.push({
          id: `simulation_${simulation.timestamp}`,
          type: 'simulation',
          title: `仿真${simulation.status === 'success' ? '成功' : '失败'}`,
          message: `项目 "${simulation.project_name}" 仿真${simulation.status === 'success' ? '成功' : '失败'}`,
          timestamp: simulation.timestamp,
          read: true
        });
      });
      
      // 按时间排序
      notifications.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
      
      // 过滤未读通知
      if (unread_only === 'true') {
        notifications = notifications.filter(n => !n.read);
      }
      
      // 分页
      const offset = (parseInt(page) - 1) * parseInt(limit);
      const paginatedNotifications = notifications.slice(offset, offset + parseInt(limit));
      
      res.json({
        success: true,
        data: {
          notifications: paginatedNotifications,
          unreadCount: notifications.filter(n => !n.read).length,
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total: notifications.length
          }
        }
      });
    } catch (error) {
      logger.error('Get notifications error:', error);
      res.status(500).json({
        success: false,
        message: '获取通知失败'
      });
    }
  }

  // 标记通知为已读
  static async markNotificationRead(req, res) {
    try {
      const { notificationId } = req.params;
      
      // 简化处理，实际应该更新通知状态
      res.json({
        success: true,
        message: '通知已标记为已读'
      });
    } catch (error) {
      logger.error('Mark notification read error:', error);
      res.status(500).json({
        success: false,
        message: '标记通知失败'
      });
    }
  }
}

module.exports = UserController;