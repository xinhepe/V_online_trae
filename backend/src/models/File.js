const { getDatabase } = require('../database/init');
const logger = require('../utils/logger');

class File {
  constructor(data) {
    this.id = data.id;
    this.project_id = data.project_id;
    this.name = data.name;
    this.content = data.content;
    this.folder = data.folder; // 'src' or 'testbench'
    this.created_at = data.created_at;
    this.updated_at = data.updated_at;
  }

  // 创建新文件
  static async create(fileData) {
    try {
      const { project_id, name, content, folder } = fileData;
      
      // 验证文件夹类型
      if (!['src', 'testbench'].includes(folder)) {
        throw new Error('不支持的文件夹类型');
      }

      // 验证文件名
      if (!name || name.trim() === '') {
        throw new Error('文件名不能为空');
      }

      // 检查文件名是否已存在
      const existingFile = await this.findByProjectIdAndName(project_id, name, folder);
      if (existingFile) {
        throw new Error('文件名已存在');
      }

      // 验证文件扩展名
      const validExtensions = ['.v', '.vh', '.vhd', '.vhdl'];
      const hasValidExtension = validExtensions.some(ext => name.toLowerCase().endsWith(ext));
      if (!hasValidExtension) {
        throw new Error('不支持的文件类型，请使用 .v, .vh, .vhd 或 .vhdl 扩展名');
      }

      const database = await db.getDatabase();
      const result = await new Promise((resolve, reject) => {
        const sql = `
          INSERT INTO files (project_id, name, content, folder)
          VALUES (?, ?, ?, ?)
        `;
        database.run(sql, [project_id, name, content || '', folder], function(err) {
          if (err) {
            reject(err);
          } else {
            resolve({ id: this.lastID });
          }
        });
      });

      logger.info(`File created: ${name} in project ${project_id} (ID: ${result.id})`);
      return await this.findById(result.id);
    } catch (error) {
      logger.error('Error creating file:', error);
      throw error;
    }
  }

  // 根据ID查找文件
  static async findById(id) {
    try {
      const database = await db.getDatabase();
      return new Promise((resolve, reject) => {
        const sql = 'SELECT * FROM files WHERE id = ?';
        database.get(sql, [id], (err, row) => {
          if (err) {
            reject(err);
          } else if (row) {
            resolve(new File(row));
          } else {
            resolve(null);
          }
        });
      });
    } catch (error) {
      logger.error('Error finding file by ID:', error);
      throw error;
    }
  }

  // 根据项目ID查找所有文件
  static async findByProjectId(projectId) {
    try {
      const database = await db.getDatabase();
      return new Promise((resolve, reject) => {
        const sql = 'SELECT * FROM files WHERE project_id = ? ORDER BY folder, name';
        database.all(sql, [projectId], (err, rows) => {
          if (err) {
            reject(err);
          } else {
            resolve(rows.map(row => new File(row)));
          }
        });
      });
    } catch (error) {
      logger.error('Error finding files by project ID:', error);
      throw error;
    }
  }

  // 根据项目ID和文件夹查找文件
  static async findByProjectIdAndFolder(projectId, folder) {
    try {
      const database = await db.getDatabase();
      return new Promise((resolve, reject) => {
        const sql = 'SELECT * FROM files WHERE project_id = ? AND folder = ? ORDER BY name';
        database.all(sql, [projectId, folder], (err, rows) => {
          if (err) {
            reject(err);
          } else {
            resolve(rows.map(row => new File(row)));
          }
        });
      });
    } catch (error) {
      logger.error('Error finding files by project ID and folder:', error);
      throw error;
    }
  }

  // 根据项目ID、文件名和文件夹查找文件
  static async findByProjectIdAndName(projectId, name, folder) {
    try {
      const database = await db.getDatabase();
      return new Promise((resolve, reject) => {
        const sql = 'SELECT * FROM files WHERE project_id = ? AND name = ? AND folder = ?';
        database.get(sql, [projectId, name, folder], (err, row) => {
          if (err) {
            reject(err);
          } else if (row) {
            resolve(new File(row));
          } else {
            resolve(null);
          }
        });
      });
    } catch (error) {
      logger.error('Error finding file by project ID and name:', error);
      throw error;
    }
  }

  // 获取项目的测试文件列表
  static async getTestbenchFiles(projectId) {
    try {
      return await this.findByProjectIdAndFolder(projectId, 'testbench');
    } catch (error) {
      logger.error('Error getting testbench files:', error);
      throw error;
    }
  }

  // 获取项目的源文件列表
  static async getSourceFiles(projectId) {
    try {
      return await this.findByProjectIdAndFolder(projectId, 'src');
    } catch (error) {
      logger.error('Error getting source files:', error);
      throw error;
    }
  }

  // 更新文件内容
  async update(updateData) {
    try {
      const database = await db.getDatabase();
      const fields = [];
      const values = [];

      // 构建动态更新SQL
      Object.keys(updateData).forEach(key => {
        if (updateData[key] !== undefined && key !== 'id' && key !== 'project_id') {
          fields.push(`${key} = ?`);
          values.push(updateData[key]);
        }
      });

      if (fields.length === 0) {
        throw new Error('没有要更新的字段');
      }

      values.push(this.id);
      const sql = `UPDATE files SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`;

      await new Promise((resolve, reject) => {
        database.run(sql, values, function(err) {
          if (err) {
            reject(err);
          } else {
            resolve();
          }
        });
      });

      // 重新加载文件数据
      const updatedFile = await File.findById(this.id);
      Object.assign(this, updatedFile);
      
      logger.info(`File updated: ${this.name} (ID: ${this.id})`);
      return this;
    } catch (error) {
      logger.error('Error updating file:', error);
      throw error;
    }
  }

  // 删除文件
  async delete() {
    try {
      const database = await db.getDatabase();
      
      await new Promise((resolve, reject) => {
        const sql = 'DELETE FROM files WHERE id = ?';
        database.run(sql, [this.id], function(err) {
          if (err) {
            reject(err);
          } else {
            resolve();
          }
        });
      });

      logger.info(`File deleted: ${this.name} (ID: ${this.id})`);
    } catch (error) {
      logger.error('Error deleting file:', error);
      throw error;
    }
  }

  // 重命名文件
  async rename(newName) {
    try {
      // 验证新文件名
      if (!newName || newName.trim() === '') {
        throw new Error('文件名不能为空');
      }

      // 检查新文件名是否已存在
      const existingFile = await File.findByProjectIdAndName(this.project_id, newName, this.folder);
      if (existingFile && existingFile.id !== this.id) {
        throw new Error('文件名已存在');
      }

      // 验证文件扩展名
      const validExtensions = ['.v', '.vh', '.vhd', '.vhdl'];
      const hasValidExtension = validExtensions.some(ext => newName.toLowerCase().endsWith(ext));
      if (!hasValidExtension) {
        throw new Error('不支持的文件类型，请使用 .v, .vh, .vhd 或 .vhdl 扩展名');
      }

      await this.update({ name: newName });
      logger.info(`File renamed: ${this.name} -> ${newName} (ID: ${this.id})`);
      return this;
    } catch (error) {
      logger.error('Error renaming file:', error);
      throw error;
    }
  }

  // 复制文件
  async copy(newName, targetProjectId = null) {
    try {
      const targetProject = targetProjectId || this.project_id;
      
      const newFile = await File.create({
        project_id: targetProject,
        name: newName,
        content: this.content,
        folder: this.folder
      });

      logger.info(`File copied: ${this.name} -> ${newName} (ID: ${newFile.id})`);
      return newFile;
    } catch (error) {
      logger.error('Error copying file:', error);
      throw error;
    }
  }

  // 获取文件大小（字符数）
  getSize() {
    return this.content ? this.content.length : 0;
  }

  // 获取文件行数
  getLineCount() {
    if (!this.content) return 0;
    return this.content.split('\n').length;
  }

  // 检测文件语言类型
  detectLanguage() {
    const extension = this.name.toLowerCase().split('.').pop();
    switch (extension) {
      case 'v':
      case 'vh':
        return 'verilog';
      case 'vhd':
      case 'vhdl':
        return 'vhdl';
      default:
        return 'unknown';
    }
  }

  // 验证文件内容语法（基础检查）
  validateSyntax() {
    const language = this.detectLanguage();
    const errors = [];

    if (!this.content || this.content.trim() === '') {
      errors.push('文件内容为空');
      return { valid: false, errors };
    }

    // 基础语法检查
    if (language === 'verilog') {
      // 检查基本的Verilog语法
      if (!this.content.includes('module') && !this.content.includes('`include')) {
        errors.push('Verilog文件应包含module定义');
      }
    } else if (language === 'vhdl') {
      // 检查基本的VHDL语法
      if (!this.content.toLowerCase().includes('entity') && !this.content.toLowerCase().includes('package')) {
        errors.push('VHDL文件应包含entity或package定义');
      }
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  // 获取文件统计信息
  static async getStats() {
    try {
      const database = await db.getDatabase();
      return new Promise((resolve, reject) => {
        const sql = `
          SELECT 
            COUNT(*) as total_files,
            COUNT(CASE WHEN folder = 'src' THEN 1 END) as source_files,
            COUNT(CASE WHEN folder = 'testbench' THEN 1 END) as testbench_files,
            COUNT(CASE WHEN name LIKE '%.v' OR name LIKE '%.vh' THEN 1 END) as verilog_files,
            COUNT(CASE WHEN name LIKE '%.vhd' OR name LIKE '%.vhdl' THEN 1 END) as vhdl_files,
            AVG(LENGTH(content)) as avg_file_size
          FROM files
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
      logger.error('Error getting file stats:', error);
      throw error;
    }
  }
}

module.exports = File;