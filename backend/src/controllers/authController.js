const { validationResult } = require('express-validator');
const User = require('../models/User');
const logger = require('../utils/logger');

class AuthController {
  // 用户注册
  static async register(req, res) {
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

      const { username, email, password } = req.body;

      // 创建新用户
      const user = await User.create({
        username: username.trim(),
        email: email.trim().toLowerCase(),
        password
      });

      // 生成JWT令牌
      const token = user.generateToken();

      // 返回用户信息（不包含密码）
      res.status(201).json({
        success: true,
        message: '注册成功',
        data: {
          user: user.toSafeJSON(),
          token
        }
      });

      logger.info(`User registered successfully: ${username} (${email})`);
    } catch (error) {
      logger.error('Registration error:', error);
      
      if (error.message.includes('已存在')) {
        return res.status(409).json({
          success: false,
          message: error.message
        });
      }

      res.status(500).json({
        success: false,
        message: '注册失败，请稍后重试'
      });
    }
  }

  // 用户登录
  static async login(req, res) {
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

      const { email, password } = req.body;

      // 查找用户
      const user = await User.findByEmail(email.trim().toLowerCase());
      if (!user) {
        return res.status(401).json({
          success: false,
          message: '邮箱或密码错误'
        });
      }

      // 验证密码
      const isValidPassword = await user.validatePassword(password);
      if (!isValidPassword) {
        return res.status(401).json({
          success: false,
          message: '邮箱或密码错误'
        });
      }

      // 更新最后登录时间
      await user.update({
        updated_at: new Date().toISOString()
      });

      // 生成JWT令牌
      const token = user.generateToken();

      // 返回用户信息和令牌
      res.json({
        success: true,
        message: '登录成功',
        data: {
          user: user.toSafeJSON(),
          token
        }
      });

      logger.info(`User logged in successfully: ${user.username} (${user.email})`);
    } catch (error) {
      logger.error('Login error:', error);
      res.status(500).json({
        success: false,
        message: '登录失败，请稍后重试'
      });
    }
  }

  // 获取当前用户信息
  static async getCurrentUser(req, res) {
    try {
      const userId = req.user.id;
      const user = await User.findById(userId);
      
      if (!user) {
        return res.status(404).json({
          success: false,
          message: '用户不存在'
        });
      }

      // 检查AI配额
      const aiQuota = await user.checkAIQuota();

      res.json({
        success: true,
        data: {
          user: user.toSafeJSON(),
          aiQuota,
          isMemberActive: user.isMemberActive()
        }
      });
    } catch (error) {
      logger.error('Get current user error:', error);
      res.status(500).json({
        success: false,
        message: '获取用户信息失败'
      });
    }
  }

  // 更新用户信息
  static async updateProfile(req, res) {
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
      const { username, email } = req.body;
      
      const user = await User.findById(userId);
      if (!user) {
        return res.status(404).json({
          success: false,
          message: '用户不存在'
        });
      }

      // 检查用户名和邮箱是否被其他用户使用
      if (username && username !== user.username) {
        const existingUser = await User.findByUsername(username);
        if (existingUser) {
          return res.status(409).json({
            success: false,
            message: '用户名已被使用'
          });
        }
      }

      if (email && email !== user.email) {
        const existingUser = await User.findByEmail(email);
        if (existingUser) {
          return res.status(409).json({
            success: false,
            message: '邮箱已被使用'
          });
        }
      }

      // 更新用户信息
      const updateData = {};
      if (username) updateData.username = username.trim();
      if (email) updateData.email = email.trim().toLowerCase();

      await user.update(updateData);

      res.json({
        success: true,
        message: '用户信息更新成功',
        data: {
          user: user.toSafeJSON()
        }
      });

      logger.info(`User profile updated: ${user.username} (ID: ${user.id})`);
    } catch (error) {
      logger.error('Update profile error:', error);
      res.status(500).json({
        success: false,
        message: '更新用户信息失败'
      });
    }
  }

  // 修改密码
  static async changePassword(req, res) {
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
      const { currentPassword, newPassword } = req.body;
      
      const user = await User.findById(userId);
      if (!user) {
        return res.status(404).json({
          success: false,
          message: '用户不存在'
        });
      }

      // 验证当前密码
      const isValidPassword = await user.validatePassword(currentPassword);
      if (!isValidPassword) {
        return res.status(401).json({
          success: false,
          message: '当前密码错误'
        });
      }

      // 加密新密码
      const bcrypt = require('bcryptjs');
      const saltRounds = 12;
      const newPasswordHash = await bcrypt.hash(newPassword, saltRounds);

      // 更新密码
      await user.update({
        password_hash: newPasswordHash
      });

      res.json({
        success: true,
        message: '密码修改成功'
      });

      logger.info(`Password changed for user: ${user.username} (ID: ${user.id})`);
    } catch (error) {
      logger.error('Change password error:', error);
      res.status(500).json({
        success: false,
        message: '修改密码失败'
      });
    }
  }

  // 用户登出（客户端处理，服务端记录日志）
  static async logout(req, res) {
    try {
      const user = req.user;
      
      res.json({
        success: true,
        message: '登出成功'
      });

      logger.info(`User logged out: ${user.username} (ID: ${user.id})`);
    } catch (error) {
      logger.error('Logout error:', error);
      res.status(500).json({
        success: false,
        message: '登出失败'
      });
    }
  }

  // 刷新令牌
  static async refreshToken(req, res) {
    try {
      const userId = req.user.id;
      const user = await User.findById(userId);
      
      if (!user) {
        return res.status(404).json({
          success: false,
          message: '用户不存在'
        });
      }

      // 生成新的JWT令牌
      const token = user.generateToken();

      res.json({
        success: true,
        message: '令牌刷新成功',
        data: {
          token
        }
      });
    } catch (error) {
      logger.error('Refresh token error:', error);
      res.status(500).json({
        success: false,
        message: '令牌刷新失败'
      });
    }
  }

  // 检查用户名是否可用
  static async checkUsername(req, res) {
    try {
      const { username } = req.params;
      
      if (!username || username.trim() === '') {
        return res.status(400).json({
          success: false,
          message: '用户名不能为空'
        });
      }

      const existingUser = await User.findByUsername(username.trim());
      
      res.json({
        success: true,
        data: {
          available: !existingUser
        }
      });
    } catch (error) {
      logger.error('Check username error:', error);
      res.status(500).json({
        success: false,
        message: '检查用户名失败'
      });
    }
  }

  // 检查邮箱是否可用
  static async checkEmail(req, res) {
    try {
      const { email } = req.params;
      
      if (!email || email.trim() === '') {
        return res.status(400).json({
          success: false,
          message: '邮箱不能为空'
        });
      }

      const existingUser = await User.findByEmail(email.trim().toLowerCase());
      
      res.json({
        success: true,
        data: {
          available: !existingUser
        }
      });
    } catch (error) {
      logger.error('Check email error:', error);
      res.status(500).json({
        success: false,
        message: '检查邮箱失败'
      });
    }
  }
}

module.exports = AuthController;