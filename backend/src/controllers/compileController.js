const { validationResult } = require('express-validator');
const Project = require('../models/Project');
const File = require('../models/File');
const logger = require('../utils/logger');
const { v4: uuidv4 } = require('uuid');
const db = require('../database/db');
const Docker = require('dockerode');
const tar = require('tar-stream');
const fs = require('fs');
const path = require('path');

class CompileController {
  constructor() {
    this.docker = new Docker();
  }

  // 编译项目
  static async compileProject(req, res) {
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
      const { top_module, compile_options = {} } = req.body;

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

      // 获取项目源文件
      const sourceFiles = await File.findByProjectId(projectId);
      const verilogFiles = sourceFiles.filter(file => 
        file.file_type === 'source' && 
        (file.name.endsWith('.v') || file.name.endsWith('.vh'))
      );

      if (verilogFiles.length === 0) {
        return res.status(400).json({
          success: false,
          message: '项目中没有找到Verilog源文件'
        });
      }

      // 创建编译记录
      const compileId = uuidv4();
      const compileRecord = {
        id: compileId,
        project_id: projectId,
        user_id: userId,
        top_module: top_module || 'top',
        compile_options: JSON.stringify(compile_options),
        status: 'pending',
        created_at: new Date().toISOString()
      };

      await db.run(
        `INSERT INTO compile_records (id, project_id, user_id, top_module, compile_options, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [compileRecord.id, compileRecord.project_id, compileRecord.user_id, 
         compileRecord.top_module, compileRecord.compile_options, compileRecord.status, compileRecord.created_at]
      );

      // 异步执行编译
      CompileController.executeCompile(compileId, project, verilogFiles, top_module, compile_options)
        .catch(error => {
          logger.error(`Compile execution error for ${compileId}:`, error);
        });

      res.status(202).json({
        success: true,
        message: '编译任务已提交',
        data: {
          compileId,
          status: 'pending'
        }
      });

      logger.info(`Compile task submitted: ${compileId} for project ${projectId}`);
    } catch (error) {
      logger.error('Compile project error:', error);
      res.status(500).json({
        success: false,
        message: '提交编译任务失败'
      });
    }
  }

  // 执行编译
  static async executeCompile(compileId, project, verilogFiles, topModule, compileOptions) {
    try {
      // 更新状态为运行中
      await db.run(
        'UPDATE compile_records SET status = ?, started_at = ? WHERE id = ?',
        ['running', new Date().toISOString(), compileId]
      );

      const docker = new Docker();
      
      // 创建临时工作目录
      const workDir = `/tmp/compile_${compileId}`;
      
      // 准备编译环境
      const pack = tar.pack();
      
      // 添加源文件到tar包
      verilogFiles.forEach(file => {
        const filePath = file.folder ? `${file.folder}/${file.name}` : file.name;
        pack.entry({ name: filePath }, file.content);
      });
      
      // 创建编译脚本
      const compileScript = CompileController.generateCompileScript(topModule, compileOptions, verilogFiles);
      pack.entry({ name: 'compile.sh' }, compileScript);
      pack.finalize();

      // 创建Docker容器
      const container = await docker.createContainer({
        Image: 'iverilog:latest', // 需要预先构建包含iverilog的镜像
        Cmd: ['sh', '/workspace/compile.sh'],
        WorkingDir: '/workspace',
        AttachStdout: true,
        AttachStderr: true,
        HostConfig: {
          Memory: 512 * 1024 * 1024, // 512MB
          CpuQuota: 50000, // 50% CPU
          AutoRemove: true
        }
      });

      // 上传文件到容器
      await container.putArchive(pack, { path: '/workspace' });
      
      // 启动容器
      await container.start();
      
      // 获取输出
      const stream = await container.attach({
        stream: true,
        stdout: true,
        stderr: true
      });
      
      let output = '';
      stream.on('data', (chunk) => {
        output += chunk.toString();
      });
      
      // 等待容器完成
      const result = await container.wait();
      
      const success = result.StatusCode === 0;
      const endTime = new Date().toISOString();
      
      // 更新编译记录
      await db.run(
        `UPDATE compile_records SET status = ?, output = ?, success = ?, completed_at = ? WHERE id = ?`,
        [success ? 'completed' : 'failed', output, success ? 1 : 0, endTime, compileId]
      );
      
      logger.info(`Compile ${success ? 'completed' : 'failed'}: ${compileId}`);
    } catch (error) {
      logger.error(`Compile execution error for ${compileId}:`, error);
      
      // 更新为失败状态
      await db.run(
        `UPDATE compile_records SET status = ?, output = ?, success = ?, completed_at = ? WHERE id = ?`,
        ['failed', error.message, 0, new Date().toISOString(), compileId]
      );
    }
  }

  // 生成编译脚本
  static generateCompileScript(topModule, compileOptions, verilogFiles) {
    const fileList = verilogFiles.map(file => {
      const filePath = file.folder ? `${file.folder}/${file.name}` : file.name;
      return filePath;
    }).join(' ');
    
    const options = {
      optimization: compileOptions.optimization || 'O1',
      warnings: compileOptions.warnings !== false,
      debug: compileOptions.debug || false,
      ...compileOptions
    };
    
    let script = '#!/bin/bash\nset -e\n\n';
    script += '# Verilog编译脚本\n';
    script += `echo "开始编译项目，顶层模块: ${topModule}"\n\n`;
    
    // 构建iverilog命令
    let iverilogCmd = 'iverilog';
    
    if (options.warnings) {
      iverilogCmd += ' -Wall';
    }
    
    if (options.debug) {
      iverilogCmd += ' -g2012';
    }
    
    iverilogCmd += ` -t null -o ${topModule}.vvp ${fileList}`;
    
    script += `echo "执行编译命令: ${iverilogCmd}"\n`;
    script += `${iverilogCmd}\n\n`;
    
    script += 'if [ $? -eq 0 ]; then\n';
    script += '  echo "编译成功!"\n';
    script += '  ls -la *.vvp\n';
    script += 'else\n';
    script += '  echo "编译失败!"\n';
    script += '  exit 1\n';
    script += 'fi\n';
    
    return script;
  }

  // 获取编译状态
  static async getCompileStatus(req, res) {
    try {
      const { compileId } = req.params;
      const userId = req.user.id;
      
      const record = await db.get(
        'SELECT * FROM compile_records WHERE id = ? AND user_id = ?',
        [compileId, userId]
      );
      
      if (!record) {
        return res.status(404).json({
          success: false,
          message: '编译记录不存在'
        });
      }
      
      res.json({
        success: true,
        data: {
          compile: {
            ...record,
            compile_options: JSON.parse(record.compile_options || '{}')
          }
        }
      });
    } catch (error) {
      logger.error('Get compile status error:', error);
      res.status(500).json({
        success: false,
        message: '获取编译状态失败'
      });
    }
  }

  // 获取项目编译历史
  static async getCompileHistory(req, res) {
    try {
      const { projectId } = req.params;
      const userId = req.user.id;
      const { page = 1, limit = 20 } = req.query;
      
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
      
      const offset = (parseInt(page) - 1) * parseInt(limit);
      
      const records = await db.all(
        `SELECT * FROM compile_records 
         WHERE project_id = ? 
         ORDER BY created_at DESC 
         LIMIT ? OFFSET ?`,
        [projectId, parseInt(limit), offset]
      );
      
      const total = await db.get(
        'SELECT COUNT(*) as count FROM compile_records WHERE project_id = ?',
        [projectId]
      );
      
      const compileHistory = records.map(record => ({
        ...record,
        compile_options: JSON.parse(record.compile_options || '{}')
      }));
      
      res.json({
        success: true,
        data: {
          compileHistory,
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total: total.count
          }
        }
      });
    } catch (error) {
      logger.error('Get compile history error:', error);
      res.status(500).json({
        success: false,
        message: '获取编译历史失败'
      });
    }
  }

  // 仿真项目
  static async simulateProject(req, res) {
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
      const { testbench_file, simulation_time = '1000ns', simulation_options = {} } = req.body;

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

      // 检查测试文件是否存在
      const testFile = await File.findById(testbench_file);
      if (!testFile || testFile.project_id !== projectId) {
        return res.status(404).json({
          success: false,
          message: '测试文件不存在'
        });
      }

      // 创建仿真记录
      const simulationId = uuidv4();
      const simulationRecord = {
        id: simulationId,
        project_id: projectId,
        user_id: userId,
        testbench_file: testbench_file,
        simulation_time: simulation_time,
        simulation_options: JSON.stringify(simulation_options),
        status: 'pending',
        created_at: new Date().toISOString()
      };

      await db.run(
        `INSERT INTO simulation_records (id, project_id, user_id, testbench_file, simulation_time, simulation_options, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [simulationRecord.id, simulationRecord.project_id, simulationRecord.user_id,
         simulationRecord.testbench_file, simulationRecord.simulation_time, 
         simulationRecord.simulation_options, simulationRecord.status, simulationRecord.created_at]
      );

      // 异步执行仿真
      CompileController.executeSimulation(simulationId, project, testFile, simulation_time, simulation_options)
        .catch(error => {
          logger.error(`Simulation execution error for ${simulationId}:`, error);
        });

      res.status(202).json({
        success: true,
        message: '仿真任务已提交',
        data: {
          simulationId,
          status: 'pending'
        }
      });

      logger.info(`Simulation task submitted: ${simulationId} for project ${projectId}`);
    } catch (error) {
      logger.error('Simulate project error:', error);
      res.status(500).json({
        success: false,
        message: '提交仿真任务失败'
      });
    }
  }

  // 执行仿真
  static async executeSimulation(simulationId, project, testFile, simulationTime, simulationOptions) {
    try {
      // 更新状态为运行中
      await db.run(
        'UPDATE simulation_records SET status = ?, started_at = ? WHERE id = ?',
        ['running', new Date().toISOString(), simulationId]
      );

      const docker = new Docker();
      
      // 获取所有项目文件
      const allFiles = await File.findByProjectId(project.id);
      
      // 准备仿真环境
      const pack = tar.pack();
      
      // 添加所有源文件
      allFiles.forEach(file => {
        const filePath = file.folder ? `${file.folder}/${file.name}` : file.name;
        pack.entry({ name: filePath }, file.content);
      });
      
      // 创建仿真脚本
      const simulationScript = CompileController.generateSimulationScript(
        testFile.name, simulationTime, simulationOptions, allFiles
      );
      pack.entry({ name: 'simulate.sh' }, simulationScript);
      pack.finalize();

      // 创建Docker容器
      const container = await docker.createContainer({
        Image: 'iverilog:latest',
        Cmd: ['sh', '/workspace/simulate.sh'],
        WorkingDir: '/workspace',
        AttachStdout: true,
        AttachStderr: true,
        HostConfig: {
          Memory: 1024 * 1024 * 1024, // 1GB
          CpuQuota: 100000, // 100% CPU
          AutoRemove: true
        }
      });

      // 上传文件到容器
      await container.putArchive(pack, { path: '/workspace' });
      
      // 启动容器
      await container.start();
      
      // 获取输出
      const stream = await container.attach({
        stream: true,
        stdout: true,
        stderr: true
      });
      
      let output = '';
      stream.on('data', (chunk) => {
        output += chunk.toString();
      });
      
      // 等待容器完成
      const result = await container.wait();
      
      const success = result.StatusCode === 0;
      const endTime = new Date().toISOString();
      
      // 如果仿真成功，尝试获取波形文件
      let waveformData = null;
      if (success) {
        try {
          // 从容器中提取波形文件
          const archive = await container.getArchive({ path: '/workspace/dump.vcd' });
          // 处理波形数据...
          waveformData = 'VCD data would be here'; // 简化处理
        } catch (e) {
          logger.warn(`No waveform data generated for simulation ${simulationId}`);
        }
      }
      
      // 更新仿真记录
      await db.run(
        `UPDATE simulation_records SET status = ?, output = ?, waveform_data = ?, success = ?, completed_at = ? WHERE id = ?`,
        [success ? 'completed' : 'failed', output, waveformData, success ? 1 : 0, endTime, simulationId]
      );
      
      logger.info(`Simulation ${success ? 'completed' : 'failed'}: ${simulationId}`);
    } catch (error) {
      logger.error(`Simulation execution error for ${simulationId}:`, error);
      
      // 更新为失败状态
      await db.run(
        `UPDATE simulation_records SET status = ?, output = ?, success = ?, completed_at = ? WHERE id = ?`,
        ['failed', error.message, 0, new Date().toISOString(), simulationId]
      );
    }
  }

  // 生成仿真脚本
  static generateSimulationScript(testbenchFile, simulationTime, simulationOptions, allFiles) {
    const sourceFiles = allFiles
      .filter(file => file.file_type === 'source' && (file.name.endsWith('.v') || file.name.endsWith('.vh')))
      .map(file => file.folder ? `${file.folder}/${file.name}` : file.name)
      .join(' ');
    
    let script = '#!/bin/bash\nset -e\n\n';
    script += '# Verilog仿真脚本\n';
    script += `echo "开始仿真，测试文件: ${testbenchFile}"\n\n`;
    
    // 编译
    script += `echo "编译源文件..."\n`;
    script += `iverilog -o testbench.vvp ${sourceFiles} ${testbenchFile}\n\n`;
    
    // 仿真
    script += `echo "运行仿真..."\n`;
    script += `vvp testbench.vvp`;
    
    if (simulationOptions.generateVCD !== false) {
      script += ` +vcd=dump.vcd`;
    }
    
    script += `\n\n`;
    
    script += 'if [ $? -eq 0 ]; then\n';
    script += '  echo "仿真完成!"\n';
    script += '  ls -la *.vcd 2>/dev/null || echo "未生成波形文件"\n';
    script += 'else\n';
    script += '  echo "仿真失败!"\n';
    script += '  exit 1\n';
    script += 'fi\n';
    
    return script;
  }

  // 获取仿真状态
  static async getSimulationStatus(req, res) {
    try {
      const { simulationId } = req.params;
      const userId = req.user.id;
      
      const record = await db.get(
        'SELECT * FROM simulation_records WHERE id = ? AND user_id = ?',
        [simulationId, userId]
      );
      
      if (!record) {
        return res.status(404).json({
          success: false,
          message: '仿真记录不存在'
        });
      }
      
      res.json({
        success: true,
        data: {
          simulation: {
            ...record,
            simulation_options: JSON.parse(record.simulation_options || '{}')
          }
        }
      });
    } catch (error) {
      logger.error('Get simulation status error:', error);
      res.status(500).json({
        success: false,
        message: '获取仿真状态失败'
      });
    }
  }

  // 获取项目仿真历史
  static async getSimulationHistory(req, res) {
    try {
      const { projectId } = req.params;
      const userId = req.user.id;
      const { page = 1, limit = 20 } = req.query;
      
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
      
      const offset = (parseInt(page) - 1) * parseInt(limit);
      
      const records = await db.all(
        `SELECT * FROM simulation_records 
         WHERE project_id = ? 
         ORDER BY created_at DESC 
         LIMIT ? OFFSET ?`,
        [projectId, parseInt(limit), offset]
      );
      
      const total = await db.get(
        'SELECT COUNT(*) as count FROM simulation_records WHERE project_id = ?',
        [projectId]
      );
      
      const simulationHistory = records.map(record => ({
        ...record,
        simulation_options: JSON.parse(record.simulation_options || '{}')
      }));
      
      res.json({
        success: true,
        data: {
          simulationHistory,
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total: total.count
          }
        }
      });
    } catch (error) {
      logger.error('Get simulation history error:', error);
      res.status(500).json({
        success: false,
        message: '获取仿真历史失败'
      });
    }
  }
}

module.exports = CompileController;