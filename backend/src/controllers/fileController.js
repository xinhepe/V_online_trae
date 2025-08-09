const { validationResult } = require('express-validator');
const File = require('../models/File');
const Project = require('../models/Project');
const logger = require('../utils/logger');
const path = require('path');

class FileController {
  // 创建文件
  static async createFile(req, res) {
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

      const { projectId } = req.params;
      const userId = req.user.id;
      const { name, folder, content = '', file_type = 'source' } = req.body;

      // 检查项目是否存在和权限
      const project = await Project.findById(projectId);
      if (!project) {
        return res.status(404).json({
          success: false,
          message: '项目不存在'
        });
      }

      const hasPermission = await project.checkPermission(userId, 'write');
      if (!hasPermission) {
        return res.status(403).json({
          success: false,
          message: '没有修改权限'
        });
      }

      // 创建文件
      const file = await File.create({
        project_id: projectId,
        name: name.trim(),
        folder: folder ? folder.trim() : '',
        content: content,
        file_type: file_type
      });

      res.status(201).json({
        success: true,
        message: '文件创建成功',
        data: {
          file
        }
      });

      logger.info(`File created: ${name} in project ${projectId} by user ${userId}`);
    } catch (error) {
      logger.error('Create file error:', error);
      
      if (error.message.includes('已存在') || error.message.includes('无效')) {
        return res.status(409).json({
          success: false,
          message: error.message
        });
      }

      res.status(500).json({
        success: false,
        message: '创建文件失败'
      });
    }
  }

  // 获取项目文件列表
  static async getProjectFiles(req, res) {
    try {
      const { projectId } = req.params;
      const userId = req.user.id;
      const { folder = '', file_type = '' } = req.query;

      // 检查项目权限
      const project = await Project.findById(projectId);
      if (!project) {
        return res.status(404).json({
          success: false,
          message: '项目不存在'
        });
      }

      const hasPermission = await project.checkPermission(userId, 'read');
      if (!hasPermission) {
        return res.status(403).json({
          success: false,
          message: '没有访问权限'
        });
      }

      // 获取文件列表
      let files;
      if (folder) {
        files = await File.findByFolder(projectId, folder);
      } else {
        files = await File.findByProjectId(projectId);
      }

      // 按文件类型过滤
      if (file_type) {
        files = files.filter(file => file.file_type === file_type);
      }

      // 按文件夹和名称排序
      files.sort((a, b) => {
        if (a.folder !== b.folder) {
          return a.folder.localeCompare(b.folder);
        }
        return a.name.localeCompare(b.name);
      });

      res.json({
        success: true,
        data: {
          files
        }
      });
    } catch (error) {
      logger.error('Get project files error:', error);
      res.status(500).json({
        success: false,
        message: '获取文件列表失败'
      });
    }
  }

  // 获取文件详情（通过fileId）
  static async getFileById(req, res) {
    try {
      const { fileId } = req.params;
      const userId = req.user.id;

      // 获取文件
      const file = await File.findById(fileId);
      if (!file) {
        return res.status(404).json({
          success: false,
          message: '文件不存在'
        });
      }

      // 检查项目权限
      const project = await Project.findById(file.project_id);
      if (!project) {
        return res.status(404).json({
          success: false,
          message: '项目不存在'
        });
      }

      const hasPermission = await project.checkPermission(userId, 'read');
      if (!hasPermission) {
        return res.status(403).json({
          success: false,
          message: '没有访问权限'
        });
      }

      // 获取文件统计信息
      const fileSize = file.getFileSize();
      const lineCount = file.getLineCount();
      const language = file.detectLanguage();

      res.json({
        success: true,
        data: {
          file: {
            ...file,
            fileSize,
            lineCount,
            language
          }
        }
      });
    } catch (error) {
      logger.error('Get file by ID error:', error);
      res.status(500).json({
        success: false,
        message: '获取文件失败'
      });
    }
  }

  // 获取文件详情（通过projectId和fileId）
  static async getFile(req, res) {
    try {
      const { projectId, fileId } = req.params;
      const userId = req.user.id;

      // 检查项目权限
      const project = await Project.findById(projectId);
      if (!project) {
        return res.status(404).json({
          success: false,
          message: '项目不存在'
        });
      }

      const hasPermission = await project.checkPermission(userId, 'read');
      if (!hasPermission) {
        return res.status(403).json({
          success: false,
          message: '没有访问权限'
        });
      }

      // 获取文件
      const file = await File.findById(fileId);
      if (!file || file.project_id !== projectId) {
        return res.status(404).json({
          success: false,
          message: '文件不存在'
        });
      }

      // 获取文件统计信息
      const fileSize = file.getFileSize();
      const lineCount = file.getLineCount();
      const language = file.detectLanguage();

      res.json({
        success: true,
        data: {
          file: {
            ...file,
            fileSize,
            lineCount,
            language
          }
        }
      });
    } catch (error) {
      logger.error('Get file error:', error);
      res.status(500).json({
        success: false,
        message: '获取文件失败'
      });
    }
  }

  // 更新文件内容
  static async updateFile(req, res) {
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

      const { projectId, fileId } = req.params;
      const userId = req.user.id;
      const { content, name, folder } = req.body;

      // 检查项目权限
      const project = await Project.findById(projectId);
      if (!project) {
        return res.status(404).json({
          success: false,
          message: '项目不存在'
        });
      }

      const hasPermission = await project.checkPermission(userId, 'write');
      if (!hasPermission) {
        return res.status(403).json({
          success: false,
          message: '没有修改权限'
        });
      }

      // 获取文件
      const file = await File.findById(fileId);
      if (!file || file.project_id !== projectId) {
        return res.status(404).json({
          success: false,
          message: '文件不存在'
        });
      }

      // 准备更新数据
      const updateData = {};
      if (content !== undefined) updateData.content = content;
      if (name !== undefined) updateData.name = name.trim();
      if (folder !== undefined) updateData.folder = folder.trim();

      // 更新文件
      await file.update(updateData);

      res.json({
        success: true,
        message: '文件更新成功',
        data: {
          file
        }
      });

      logger.info(`File updated: ${fileId} in project ${projectId} by user ${userId}`);
    } catch (error) {
      logger.error('Update file error:', error);
      
      if (error.message.includes('已存在')) {
        return res.status(409).json({
          success: false,
          message: error.message
        });
      }

      res.status(500).json({
        success: false,
        message: '更新文件失败'
      });
    }
  }

  // 删除文件
  static async deleteFile(req, res) {
    try {
      const { projectId, fileId } = req.params;
      const userId = req.user.id;

      // 检查项目权限
      const project = await Project.findById(projectId);
      if (!project) {
        return res.status(404).json({
          success: false,
          message: '项目不存在'
        });
      }

      const hasPermission = await project.checkPermission(userId, 'write');
      if (!hasPermission) {
        return res.status(403).json({
          success: false,
          message: '没有修改权限'
        });
      }

      // 获取文件
      const file = await File.findById(fileId);
      if (!file || file.project_id !== projectId) {
        return res.status(404).json({
          success: false,
          message: '文件不存在'
        });
      }

      // 删除文件
      await file.delete();

      res.json({
        success: true,
        message: '文件删除成功'
      });

      logger.info(`File deleted: ${fileId} in project ${projectId} by user ${userId}`);
    } catch (error) {
      logger.error('Delete file error:', error);
      res.status(500).json({
        success: false,
        message: '删除文件失败'
      });
    }
  }

  // 重命名文件
  static async renameFile(req, res) {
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

      const { projectId, fileId } = req.params;
      const userId = req.user.id;
      const { newName } = req.body;

      // 检查项目权限
      const project = await Project.findById(projectId);
      if (!project) {
        return res.status(404).json({
          success: false,
          message: '项目不存在'
        });
      }

      const hasPermission = await project.checkPermission(userId, 'write');
      if (!hasPermission) {
        return res.status(403).json({
          success: false,
          message: '没有修改权限'
        });
      }

      // 获取文件
      const file = await File.findById(fileId);
      if (!file || file.project_id !== projectId) {
        return res.status(404).json({
          success: false,
          message: '文件不存在'
        });
      }

      // 重命名文件
      await file.rename(newName.trim());

      res.json({
        success: true,
        message: '文件重命名成功',
        data: {
          file
        }
      });

      logger.info(`File renamed: ${fileId} to ${newName} in project ${projectId} by user ${userId}`);
    } catch (error) {
      logger.error('Rename file error:', error);
      
      if (error.message.includes('已存在') || error.message.includes('无效')) {
        return res.status(409).json({
          success: false,
          message: error.message
        });
      }

      res.status(500).json({
        success: false,
        message: '重命名文件失败'
      });
    }
  }

  // 复制文件
  static async copyFile(req, res) {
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

      const { projectId, fileId } = req.params;
      const userId = req.user.id;
      const { newName, targetFolder } = req.body;

      // 检查项目权限
      const project = await Project.findById(projectId);
      if (!project) {
        return res.status(404).json({
          success: false,
          message: '项目不存在'
        });
      }

      const hasPermission = await project.checkPermission(userId, 'write');
      if (!hasPermission) {
        return res.status(403).json({
          success: false,
          message: '没有修改权限'
        });
      }

      // 获取文件
      const file = await File.findById(fileId);
      if (!file || file.project_id !== projectId) {
        return res.status(404).json({
          success: false,
          message: '文件不存在'
        });
      }

      // 复制文件
      const copiedFile = await file.copy(newName.trim(), targetFolder ? targetFolder.trim() : file.folder);

      res.status(201).json({
        success: true,
        message: '文件复制成功',
        data: {
          file: copiedFile
        }
      });

      logger.info(`File copied: ${fileId} to ${newName} in project ${projectId} by user ${userId}`);
    } catch (error) {
      logger.error('Copy file error:', error);
      
      if (error.message.includes('已存在') || error.message.includes('无效')) {
        return res.status(409).json({
          success: false,
          message: error.message
        });
      }

      res.status(500).json({
        success: false,
        message: '复制文件失败'
      });
    }
  }

  // 验证文件语法
  static async validateSyntax(req, res) {
    try {
      const { projectId, fileId } = req.params;
      const userId = req.user.id;

      // 检查项目权限
      const project = await Project.findById(projectId);
      if (!project) {
        return res.status(404).json({
          success: false,
          message: '项目不存在'
        });
      }

      const hasPermission = await project.checkPermission(userId, 'read');
      if (!hasPermission) {
        return res.status(403).json({
          success: false,
          message: '没有访问权限'
        });
      }

      // 获取文件
      const file = await File.findById(fileId);
      if (!file || file.project_id !== projectId) {
        return res.status(404).json({
          success: false,
          message: '文件不存在'
        });
      }

      // 验证语法
      const validationResult = await file.validateSyntax();

      res.json({
        success: true,
        data: {
          validation: validationResult
        }
      });
    } catch (error) {
      logger.error('Validate syntax error:', error);
      res.status(500).json({
        success: false,
        message: '语法验证失败'
      });
    }
  }

  // 获取文件统计信息
  static async getFileStats(req, res) {
    try {
      const { projectId, fileId } = req.params;
      const userId = req.user.id;

      // 检查项目权限
      const project = await Project.findById(projectId);
      if (!project) {
        return res.status(404).json({
          success: false,
          message: '项目不存在'
        });
      }

      const hasPermission = await project.checkPermission(userId, 'read');
      if (!hasPermission) {
        return res.status(403).json({
          success: false,
          message: '没有访问权限'
        });
      }

      // 获取文件
      const file = await File.findById(fileId);
      if (!file || file.project_id !== projectId) {
        return res.status(404).json({
          success: false,
          message: '文件不存在'
        });
      }

      // 获取统计信息
      const stats = await file.getStats();

      res.json({
        success: true,
        data: {
          stats
        }
      });
    } catch (error) {
      logger.error('Get file stats error:', error);
      res.status(500).json({
        success: false,
        message: '获取文件统计失败'
      });
    }
  }

  // 搜索文件内容
  static async searchFiles(req, res) {
    try {
      const { projectId } = req.params;
      const userId = req.user.id;
      const { q: query, file_type = '', case_sensitive = false } = req.query;

      if (!query || query.trim() === '') {
        return res.status(400).json({
          success: false,
          message: '搜索关键词不能为空'
        });
      }

      // 检查项目权限
      const project = await Project.findById(projectId);
      if (!project) {
        return res.status(404).json({
          success: false,
          message: '项目不存在'
        });
      }

      const hasPermission = await project.checkPermission(userId, 'read');
      if (!hasPermission) {
        return res.status(403).json({
          success: false,
          message: '没有访问权限'
        });
      }

      // 获取项目文件
      let files = await File.findByProjectId(projectId);
      
      // 按文件类型过滤
      if (file_type) {
        files = files.filter(file => file.file_type === file_type);
      }

      // 搜索文件内容
      const searchResults = [];
      const searchQuery = case_sensitive === 'true' ? query : query.toLowerCase();

      files.forEach(file => {
        const content = case_sensitive === 'true' ? file.content : file.content.toLowerCase();
        const lines = content.split('\n');
        
        lines.forEach((line, lineNumber) => {
          if (line.includes(searchQuery)) {
            searchResults.push({
              file: {
                id: file.id,
                name: file.name,
                folder: file.folder,
                file_type: file.file_type
              },
              lineNumber: lineNumber + 1,
              line: file.content.split('\n')[lineNumber], // 保持原始大小写
              matchIndex: line.indexOf(searchQuery)
            });
          }
        });
      });

      res.json({
        success: true,
        data: {
          results: searchResults,
          totalMatches: searchResults.length,
          query: query
        }
      });
    } catch (error) {
      logger.error('Search files error:', error);
      res.status(500).json({
        success: false,
        message: '搜索文件失败'
      });
    }
  }
}

module.exports = FileController;