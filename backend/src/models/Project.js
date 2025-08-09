const { getDatabase } = require('../database/init');
const logger = require('../utils/logger');

class Project {
  constructor(data) {
    this.id = data.id;
    this.user_id = data.user_id;
    this.name = data.name;
    this.description = data.description;
    this.language = data.language;
    this.is_public = data.is_public || false;
    this.created_at = data.created_at;
    this.updated_at = data.updated_at;
  }

  // 创建新项目
  static async create(projectData) {
    try {
      const { user_id, name, description, language } = projectData;
      
      // 验证语言类型
      if (!['verilog', 'vhdl'].includes(language)) {
        throw new Error('不支持的语言类型');
      }

      // 检查用户项目数量限制
      const userProjects = await this.findByUserId(user_id);
      const maxProjects = 10; // 可以根据用户类型调整
      if (userProjects.length >= maxProjects) {
        throw new Error(`项目数量已达上限 (${maxProjects})`);
      }

      // 检查项目名称是否重复
      const existingProject = await this.findByUserIdAndName(user_id, name);
      if (existingProject) {
        throw new Error('项目名称已存在');
      }

      const database = await getDatabase();
      const result = await new Promise((resolve, reject) => {
        const sql = `
          INSERT INTO projects (user_id, name, description, language)
          VALUES (?, ?, ?, ?)
        `;
        database.run(sql, [user_id, name, description, language], function(err) {
          if (err) {
            reject(err);
          } else {
            resolve({ id: this.lastID });
          }
        });
      });

      logger.info(`Project created: ${name} (ID: ${result.id}) by user ${user_id}`);
      return await this.findById(result.id);
    } catch (error) {
      logger.error('Error creating project:', error);
      throw error;
    }
  }

  // 根据ID查找项目
  static async findById(id) {
    try {
      const database = await getDatabase();
      return new Promise((resolve, reject) => {
        const sql = 'SELECT * FROM projects WHERE id = ?';
        database.get(sql, [id], (err, row) => {
          if (err) {
            reject(err);
          } else if (row) {
            resolve(new Project(row));
          } else {
            resolve(null);
          }
        });
      });
    } catch (error) {
      logger.error('Error finding project by ID:', error);
      throw error;
    }
  }

  // 根据用户ID查找所有项目
  static async findByUserId(userId) {
    try {
      const database = await getDatabase();
      return new Promise((resolve, reject) => {
        const sql = 'SELECT * FROM projects WHERE user_id = ? ORDER BY updated_at DESC';
        database.all(sql, [userId], (err, rows) => {
          if (err) {
            reject(err);
          } else {
            resolve(rows.map(row => new Project(row)));
          }
        });
      });
    } catch (error) {
      logger.error('Error finding projects by user ID:', error);
      throw error;
    }
  }

  // 根据用户ID和项目名称查找项目
  static async findByUserIdAndName(userId, name) {
    try {
      const database = await getDatabase();
      return new Promise((resolve, reject) => {
        const sql = 'SELECT * FROM projects WHERE user_id = ? AND name = ?';
        database.get(sql, [userId, name], (err, row) => {
          if (err) {
            reject(err);
          } else if (row) {
            resolve(new Project(row));
          } else {
            resolve(null);
          }
        });
      });
    } catch (error) {
      logger.error('Error finding project by user ID and name:', error);
      throw error;
    }
  }

  // 获取公开项目列表
  static async findPublicProjects(limit = 20, offset = 0) {
    try {
      const database = await getDatabase();
      return new Promise((resolve, reject) => {
        const sql = `
          SELECT p.*, u.username 
          FROM projects p 
          JOIN users u ON p.user_id = u.id 
          WHERE p.is_public = 1 
          ORDER BY p.updated_at DESC 
          LIMIT ? OFFSET ?
        `;
        database.all(sql, [limit, offset], (err, rows) => {
          if (err) {
            reject(err);
          } else {
            resolve(rows.map(row => ({
              ...new Project(row),
              username: row.username
            })));
          }
        });
      });
    } catch (error) {
      logger.error('Error finding public projects:', error);
      throw error;
    }
  }

  // 更新项目信息
  async update(updateData) {
    try {
      const database = await getDatabase();
      const fields = [];
      const values = [];

      // 构建动态更新SQL
      Object.keys(updateData).forEach(key => {
        if (updateData[key] !== undefined && key !== 'id' && key !== 'user_id') {
          fields.push(`${key} = ?`);
          values.push(updateData[key]);
        }
      });

      if (fields.length === 0) {
        throw new Error('没有要更新的字段');
      }

      values.push(this.id);
      const sql = `UPDATE projects SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`;

      await new Promise((resolve, reject) => {
        database.run(sql, values, function(err) {
          if (err) {
            reject(err);
          } else {
            resolve();
          }
        });
      });

      // 重新加载项目数据
      const updatedProject = await Project.findById(this.id);
      Object.assign(this, updatedProject);
      
      logger.info(`Project updated: ${this.name} (ID: ${this.id})`);
      return this;
    } catch (error) {
      logger.error('Error updating project:', error);
      throw error;
    }
  }

  // 删除项目
  async delete() {
    try {
      const database = await getDatabase();
      
      // 删除项目（级联删除会自动删除相关文件和记录）
      await new Promise((resolve, reject) => {
        const sql = 'DELETE FROM projects WHERE id = ?';
        database.run(sql, [this.id], function(err) {
          if (err) {
            reject(err);
          } else {
            resolve();
          }
        });
      });

      logger.info(`Project deleted: ${this.name} (ID: ${this.id})`);
    } catch (error) {
      logger.error('Error deleting project:', error);
      throw error;
    }
  }

  // 检查用户是否有权限访问项目
  async checkPermission(userId, requiredPermission = 'read') {
    // 项目所有者有所有权限
    if (this.user_id === userId) {
      return true;
    }

    // 公开项目允许读取
    if (this.is_public && requiredPermission === 'read') {
      return true;
    }

    return false;
  }

  // 获取项目文件统计
  async getFileStats() {
    try {
      const database = await getDatabase();
      return new Promise((resolve, reject) => {
        const sql = `
          SELECT 
            folder,
            COUNT(*) as count
          FROM files 
          WHERE project_id = ? 
          GROUP BY folder
        `;
        database.all(sql, [this.id], (err, rows) => {
          if (err) {
            reject(err);
          } else {
            const stats = { src: 0, testbench: 0 };
            rows.forEach(row => {
              stats[row.folder] = row.count;
            });
            resolve(stats);
          }
        });
      });
    } catch (error) {
      logger.error('Error getting file stats:', error);
      throw error;
    }
  }

  // 获取项目的最近编译记录
  async getRecentCompileRecord() {
    try {
      const database = await getDatabase();
      return new Promise((resolve, reject) => {
        const sql = `
          SELECT * FROM compile_records 
          WHERE project_id = ? 
          ORDER BY created_at DESC 
          LIMIT 1
        `;
        database.get(sql, [this.id], (err, row) => {
          if (err) {
            reject(err);
          } else {
            resolve(row);
          }
        });
      });
    } catch (error) {
      logger.error('Error getting recent compile record:', error);
      throw error;
    }
  }

  // 克隆项目（复制到新用户）
  async clone(newUserId, newName) {
    try {
      // 创建新项目
      const newProject = await Project.create({
        user_id: newUserId,
        name: newName,
        description: `克隆自: ${this.name}`,
        language: this.language
      });

      // 复制所有文件
      const File = require('./File');
      const files = await File.findByProjectId(this.id);
      
      for (const file of files) {
        await File.create({
          project_id: newProject.id,
          name: file.name,
          content: file.content,
          folder: file.folder
        });
      }

      logger.info(`Project cloned: ${this.name} -> ${newName} (ID: ${newProject.id})`);
      return newProject;
    } catch (error) {
      logger.error('Error cloning project:', error);
      throw error;
    }
  }

  // 获取项目统计信息
  static async getStats() {
    try {
      const database = await getDatabase();
      return new Promise((resolve, reject) => {
        const sql = `
          SELECT 
            COUNT(*) as total_projects,
            COUNT(CASE WHEN language = 'verilog' THEN 1 END) as verilog_projects,
            COUNT(CASE WHEN language = 'vhdl' THEN 1 END) as vhdl_projects,
            COUNT(CASE WHEN is_public = 1 THEN 1 END) as public_projects,
            COUNT(CASE WHEN created_at >= date('now', '-7 days') THEN 1 END) as new_projects_week
          FROM projects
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
      logger.error('Error getting project stats:', error);
      throw error;
    }
  }
}

module.exports = Project;