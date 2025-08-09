const { getDatabase } = require('../database/init');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const logger = require('../utils/logger');

class User {
  constructor(data) {
    this.id = data.id;
    this.username = data.username;
    this.email = data.email;
    this.password_hash = data.password_hash;
    this.role = data.role || 'user';
    this.is_member = data.is_member || false;
    this.member_expires_at = data.member_expires_at;
    this.ai_quota_used = data.ai_quota_used || 0;
    this.ai_quota_reset_date = data.ai_quota_reset_date;
    this.created_at = data.created_at;
    this.updated_at = data.updated_at;
  }

  // 创建新用户
  static async create(userData) {
    try {
      const { username, email, password } = userData;
      
      // 检查用户名和邮箱是否已存在
      const existingUser = await this.findByEmailOrUsername(email, username);
      if (existingUser) {
        throw new Error('用户名或邮箱已存在');
      }

      // 加密密码
      const saltRounds = 12;
      const password_hash = await bcrypt.hash(password, saltRounds);

      const database = await db.getDatabase();
      const result = await new Promise((resolve, reject) => {
        const sql = `
          INSERT INTO users (username, email, password_hash, ai_quota_reset_date)
          VALUES (?, ?, ?, date('now'))
        `;
        database.run(sql, [username, email, password_hash], function(err) {
          if (err) {
            reject(err);
          } else {
            resolve({ id: this.lastID });
          }
        });
      });

      logger.info(`User created: ${username} (ID: ${result.id})`);
      return await this.findById(result.id);
    } catch (error) {
      logger.error('Error creating user:', error);
      throw error;
    }
  }

  // 根据ID查找用户
  static async findById(id) {
    try {
      const database = await db.getDatabase();
      return new Promise((resolve, reject) => {
        const sql = 'SELECT * FROM users WHERE id = ?';
        database.get(sql, [id], (err, row) => {
          if (err) {
            reject(err);
          } else if (row) {
            resolve(new User(row));
          } else {
            resolve(null);
          }
        });
      });
    } catch (error) {
      logger.error('Error finding user by ID:', error);
      throw error;
    }
  }

  // 根据邮箱查找用户
  static async findByEmail(email) {
    try {
      const database = await db.getDatabase();
      return new Promise((resolve, reject) => {
        const sql = 'SELECT * FROM users WHERE email = ?';
        database.get(sql, [email], (err, row) => {
          if (err) {
            reject(err);
          } else if (row) {
            resolve(new User(row));
          } else {
            resolve(null);
          }
        });
      });
    } catch (error) {
      logger.error('Error finding user by email:', error);
      throw error;
    }
  }

  // 根据用户名查找用户
  static async findByUsername(username) {
    try {
      const database = await db.getDatabase();
      return new Promise((resolve, reject) => {
        const sql = 'SELECT * FROM users WHERE username = ?';
        database.get(sql, [username], (err, row) => {
          if (err) {
            reject(err);
          } else if (row) {
            resolve(new User(row));
          } else {
            resolve(null);
          }
        });
      });
    } catch (error) {
      logger.error('Error finding user by username:', error);
      throw error;
    }
  }

  // 根据邮箱或用户名查找用户
  static async findByEmailOrUsername(email, username) {
    try {
      const database = await db.getDatabase();
      return new Promise((resolve, reject) => {
        const sql = 'SELECT * FROM users WHERE email = ? OR username = ?';
        database.get(sql, [email, username], (err, row) => {
          if (err) {
            reject(err);
          } else if (row) {
            resolve(new User(row));
          } else {
            resolve(null);
          }
        });
      });
    } catch (error) {
      logger.error('Error finding user by email or username:', error);
      throw error;
    }
  }

  // 验证密码
  async validatePassword(password) {
    try {
      return await bcrypt.compare(password, this.password_hash);
    } catch (error) {
      logger.error('Error validating password:', error);
      throw error;
    }
  }

  // 生成JWT令牌
  generateToken() {
    const payload = {
      id: this.id,
      username: this.username,
      email: this.email,
      role: this.role,
      is_member: this.is_member
    };

    return jwt.sign(payload, process.env.JWT_SECRET || 'default-secret', {
      expiresIn: '7d'
    });
  }

  // 更新用户信息
  async update(updateData) {
    try {
      const database = await db.getDatabase();
      const fields = [];
      const values = [];

      // 构建动态更新SQL
      Object.keys(updateData).forEach(key => {
        if (updateData[key] !== undefined && key !== 'id') {
          fields.push(`${key} = ?`);
          values.push(updateData[key]);
        }
      });

      if (fields.length === 0) {
        throw new Error('没有要更新的字段');
      }

      values.push(this.id);
      const sql = `UPDATE users SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`;

      await new Promise((resolve, reject) => {
        database.run(sql, values, function(err) {
          if (err) {
            reject(err);
          } else {
            resolve();
          }
        });
      });

      // 重新加载用户数据
      const updatedUser = await User.findById(this.id);
      Object.assign(this, updatedUser);
      
      logger.info(`User updated: ${this.username} (ID: ${this.id})`);
      return this;
    } catch (error) {
      logger.error('Error updating user:', error);
      throw error;
    }
  }

  // 检查AI配额
  async checkAIQuota() {
    const today = new Date().toISOString().split('T')[0];
    
    // 如果是新的一天，重置配额
    if (this.ai_quota_reset_date !== today) {
      await this.update({
        ai_quota_used: 0,
        ai_quota_reset_date: today
      });
    }

    const dailyLimit = this.is_member ? 50 : 3;
    return {
      used: this.ai_quota_used,
      limit: dailyLimit,
      remaining: Math.max(0, dailyLimit - this.ai_quota_used)
    };
  }

  // 使用AI配额
  async useAIQuota(amount = 1) {
    const quota = await this.checkAIQuota();
    if (quota.remaining < amount) {
      throw new Error('AI配额不足');
    }

    await this.update({
      ai_quota_used: this.ai_quota_used + amount
    });
  }

  // 检查会员状态
  isMemberActive() {
    if (!this.is_member) return false;
    if (!this.member_expires_at) return false;
    
    const now = new Date();
    const expiresAt = new Date(this.member_expires_at);
    return now < expiresAt;
  }

  // 转换为安全的JSON对象（不包含密码）
  toSafeJSON() {
    const { password_hash, ...safeData } = this;
    return safeData;
  }

  // 获取用户统计信息
  static async getStats() {
    try {
      const database = await db.getDatabase();
      return new Promise((resolve, reject) => {
        const sql = `
          SELECT 
            COUNT(*) as total_users,
            COUNT(CASE WHEN is_member = 1 THEN 1 END) as member_users,
            COUNT(CASE WHEN created_at >= date('now', '-7 days') THEN 1 END) as new_users_week
          FROM users
        `;
        database.get(sql, [], (err, row) => {
          if (err) {
            reject(err);
          } else {
            resolve(row);
          }
        });
      });
    } catch (error) {
      logger.error('Error getting user stats:', error);
      throw error;
    }
  }
}

module.exports = User;