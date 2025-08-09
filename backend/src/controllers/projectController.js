const { validationResult } = require('express-validator');
const Project = require('../models/Project');
const File = require('../models/File');
const logger = require('../utils/logger');

class ProjectController {
  // 创建项目
  static async createProject(req, res) {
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
      const { name, description, language, is_public } = req.body;

      // 创建项目
      const project = await Project.create({
        user_id: userId,
        name: name.trim(),
        description: description ? description.trim() : '',
        language: language || 'verilog',
        is_public: is_public || false
      });

      res.status(201).json({
        success: true,
        message: '项目创建成功',
        data: {
          project
        }
      });

      logger.info(`Project created: ${name} by user ${userId}`);
    } catch (error) {
      logger.error('Create project error:', error);
      
      if (error.message.includes('已存在') || error.message.includes('超过限制')) {
        return res.status(409).json({
          success: false,
          message: error.message
        });
      }

      res.status(500).json({
        success: false,
        message: '创建项目失败'
      });
    }
  }

  // 获取用户项目列表
  static async getUserProjects(req, res) {
    try {
      const userId = req.user.id;
      const { page = 1, limit = 20, search = '', language = '' } = req.query;
      
      const projects = await Project.findByUserId(userId, {
        page: parseInt(page),
        limit: parseInt(limit),
        search: search.trim(),
        language: language.trim()
      });

      // 为每个项目获取文件统计信息
      const projectsWithStats = await Promise.all(
        projects.map(async (project) => {
          const fileStats = await project.getFileStats();
          const recentCompile = await project.getRecentCompileRecord();
          return {
            ...project,
            fileStats,
            recentCompile
          };
        })
      );

      res.json({
        success: true,
        data: {
          projects: projectsWithStats,
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total: projects.length
          }
        }
      });
    } catch (error) {
      logger.error('Get user projects error:', error);
      res.status(500).json({
        success: false,
        message: '获取项目列表失败'
      });
    }
  }

  // 获取公开项目列表
  static async getPublicProjects(req, res) {
    try {
      const { page = 1, limit = 20, search = '', language = '' } = req.query;
      
      const projects = await Project.findPublicProjects({
        page: parseInt(page),
        limit: parseInt(limit),
        search: search.trim(),
        language: language.trim()
      });

      res.json({
        success: true,
        data: {
          projects,
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total: projects.length
          }
        }
      });
    } catch (error) {
      logger.error('Get public projects error:', error);
      res.status(500).json({
        success: false,
        message: '获取公开项目失败'
      });
    }
  }

  // 获取项目详情
  static async getProject(req, res) {
    try {
      const { projectId } = req.params;
      const userId = req.user.id;
      
      const project = await Project.findById(projectId);
      if (!project) {
        return res.status(404).json({
          success: false,
          message: '项目不存在'
        });
      }

      // 检查权限
      const hasPermission = await project.checkPermission(userId, 'read');
      if (!hasPermission) {
        return res.status(403).json({
          success: false,
          message: '没有访问权限'
        });
      }

      // 获取项目文件
      const files = await File.findByProjectId(projectId);
      
      // 获取文件统计信息
      const fileStats = await project.getFileStats();
      
      // 获取最近编译记录
      const recentCompile = await project.getRecentCompileRecord();

      res.json({
        success: true,
        data: {
          project: {
            ...project,
            fileStats,
            recentCompile
          },
          files
        }
      });
    } catch (error) {
      logger.error('Get project error:', error);
      res.status(500).json({
        success: false,
        message: '获取项目详情失败'
      });
    }
  }

  // 更新项目
  static async updateProject(req, res) {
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
      const { name, description, language, is_public } = req.body;
      
      const project = await Project.findById(projectId);
      if (!project) {
        return res.status(404).json({
          success: false,
          message: '项目不存在'
        });
      }

      // 检查权限
      const hasPermission = await project.checkPermission(userId, 'write');
      if (!hasPermission) {
        return res.status(403).json({
          success: false,
          message: '没有修改权限'
        });
      }

      // 准备更新数据
      const updateData = {};
      if (name !== undefined) updateData.name = name.trim();
      if (description !== undefined) updateData.description = description.trim();
      if (language !== undefined) updateData.language = language;
      if (is_public !== undefined) updateData.is_public = is_public;

      // 更新项目
      await project.update(updateData);

      res.json({
        success: true,
        message: '项目更新成功',
        data: {
          project
        }
      });

      logger.info(`Project updated: ${projectId} by user ${userId}`);
    } catch (error) {
      logger.error('Update project error:', error);
      
      if (error.message.includes('已存在')) {
        return res.status(409).json({
          success: false,
          message: error.message
        });
      }

      res.status(500).json({
        success: false,
        message: '更新项目失败'
      });
    }
  }

  // 删除项目
  static async deleteProject(req, res) {
    try {
      const { projectId } = req.params;
      const userId = req.user.id;
      
      const project = await Project.findById(projectId);
      if (!project) {
        return res.status(404).json({
          success: false,
          message: '项目不存在'
        });
      }

      // 检查权限（只有项目所有者可以删除）
      if (project.user_id !== userId) {
        return res.status(403).json({
          success: false,
          message: '只有项目所有者可以删除项目'
        });
      }

      // 删除项目
      await project.delete();

      res.json({
        success: true,
        message: '项目删除成功'
      });

      logger.info(`Project deleted: ${projectId} by user ${userId}`);
    } catch (error) {
      logger.error('Delete project error:', error);
      res.status(500).json({
        success: false,
        message: '删除项目失败'
      });
    }
  }

  // 克隆项目
  static async cloneProject(req, res) {
    try {
      const { projectId } = req.params;
      const userId = req.user.id;
      const { name } = req.body;
      
      const sourceProject = await Project.findById(projectId);
      if (!sourceProject) {
        return res.status(404).json({
          success: false,
          message: '源项目不存在'
        });
      }

      // 检查源项目访问权限
      const hasPermission = await sourceProject.checkPermission(userId, 'read');
      if (!hasPermission) {
        return res.status(403).json({
          success: false,
          message: '没有访问源项目的权限'
        });
      }

      // 克隆项目
      const clonedProject = await sourceProject.clone(userId, name);

      res.status(201).json({
        success: true,
        message: '项目克隆成功',
        data: {
          project: clonedProject
        }
      });

      logger.info(`Project cloned: ${projectId} -> ${clonedProject.id} by user ${userId}`);
    } catch (error) {
      logger.error('Clone project error:', error);
      
      if (error.message.includes('已存在') || error.message.includes('超过限制')) {
        return res.status(409).json({
          success: false,
          message: error.message
        });
      }

      res.status(500).json({
        success: false,
        message: '克隆项目失败'
      });
    }
  }

  // 获取项目统计信息
  static async getProjectStats(req, res) {
    try {
      const { projectId } = req.params;
      const userId = req.user.id;
      
      const project = await Project.findById(projectId);
      if (!project) {
        return res.status(404).json({
          success: false,
          message: '项目不存在'
        });
      }

      // 检查权限
      const hasPermission = await project.checkPermission(userId, 'read');
      if (!hasPermission) {
        return res.status(403).json({
          success: false,
          message: '没有访问权限'
        });
      }

      // 获取统计信息
      const stats = await project.getStats();

      res.json({
        success: true,
        data: {
          stats
        }
      });
    } catch (error) {
      logger.error('Get project stats error:', error);
      res.status(500).json({
        success: false,
        message: '获取项目统计失败'
      });
    }
  }

  // 搜索项目
  static async searchProjects(req, res) {
    try {
      const { q: query, language, page = 1, limit = 20 } = req.query;
      const userId = req.user.id;
      
      if (!query || query.trim() === '') {
        return res.status(400).json({
          success: false,
          message: '搜索关键词不能为空'
        });
      }

      // 搜索用户自己的项目
      const userProjects = await Project.findByUserId(userId, {
        page: parseInt(page),
        limit: parseInt(limit),
        search: query.trim(),
        language: language ? language.trim() : ''
      });

      // 搜索公开项目
      const publicProjects = await Project.findPublicProjects({
        page: parseInt(page),
        limit: parseInt(limit),
        search: query.trim(),
        language: language ? language.trim() : ''
      });

      res.json({
        success: true,
        data: {
          userProjects,
          publicProjects,
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit)
          }
        }
      });
    } catch (error) {
      logger.error('Search projects error:', error);
      res.status(500).json({
        success: false,
        message: '搜索项目失败'
      });
    }
  }

  // 获取项目语言统计
  static async getLanguageStats(req, res) {
    try {
      const userId = req.user.id;
      
      // 获取用户项目的语言统计
      const projects = await Project.findByUserId(userId);
      const languageStats = {};
      
      projects.forEach(project => {
        const lang = project.language || 'unknown';
        languageStats[lang] = (languageStats[lang] || 0) + 1;
      });

      res.json({
        success: true,
        data: {
          languageStats,
          totalProjects: projects.length
        }
      });
    } catch (error) {
      logger.error('Get language stats error:', error);
      res.status(500).json({
        success: false,
        message: '获取语言统计失败'
      });
    }
  }
}

module.exports = ProjectController;