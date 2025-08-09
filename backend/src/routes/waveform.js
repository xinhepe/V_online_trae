const express = require('express');
const { body, validationResult } = require('express-validator');
const { getDatabase } = require('../database/init');
const { authenticate } = require('../middleware/auth');
const { generalLimiter } = require('../middleware/rateLimiter');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const logger = require('../utils/logger');
const fs = require('fs').promises;
const path = require('path');

const router = express.Router();

// VCD解析验证规则
const vcdParseValidation = [
  body('simulation_id')
    .isInt({ min: 1 })
    .withMessage('Simulation ID must be a positive integer'),
  body('time_range')
    .optional()
    .isObject()
    .withMessage('Time range must be an object'),
  body('signals')
    .optional()
    .isArray()
    .withMessage('Signals must be an array')
];

// 上传VCD文件验证规则
const vcdUploadValidation = [
  body('project_id')
    .isInt({ min: 1 })
    .withMessage('Project ID must be a positive integer'),
  body('file_name')
    .isLength({ min: 1, max: 100 })
    .withMessage('File name must be 1-100 characters')
];

// 解析VCD文件并生成波形数据
router.post('/parse', authenticate, generalLimiter, vcdParseValidation, asyncHandler(async (req, res) => {
  // 检查验证错误
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError('Validation failed', 400, 'VALIDATION_ERROR');
  }
  
  const { simulation_id, time_range, signals } = req.body;
  const db = getDatabase();
  
  // 获取仿真记录
  const simulationRecord = await new Promise((resolve, reject) => {
    const sql = `
      SELECT sr.*, p.user_id, p.is_public
      FROM simulation_records sr
      JOIN projects p ON sr.project_id = p.id
      WHERE sr.id = ?
    `;
    
    db.get(sql, [simulation_id], (err, record) => {
      if (err) reject(err);
      else resolve(record);
    });
  });
  
  if (!simulationRecord) {
    throw new AppError('Simulation record not found', 404, 'SIMULATION_NOT_FOUND');
  }
  
  // 检查访问权限
  if (!simulationRecord.is_public && simulationRecord.user_id !== req.user.id) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  if (simulationRecord.status !== 'success' || !simulationRecord.vcd_file_path) {
    throw new AppError('VCD file not available', 404, 'VCD_NOT_AVAILABLE');
  }
  
  try {
    // 读取VCD文件
    const vcdContent = await fs.readFile(simulationRecord.vcd_file_path, 'utf8');
    
    // 解析VCD文件
    const waveformData = parseVCDFile(vcdContent, time_range, signals);
    
    logger.info('VCD file parsed successfully', {
      simulationId: simulation_id,
      userId: req.user.id,
      signalCount: waveformData.signals.length,
      timeRange: waveformData.time_range
    });
    
    res.json({
      success: true,
      data: {
        waveform: waveformData,
        simulation_info: {
          id: simulationRecord.id,
          simulation_time: simulationRecord.simulation_time,
          time_unit: simulationRecord.time_unit,
          created_at: simulationRecord.created_at
        }
      }
    });
    
  } catch (error) {
    logger.error('Failed to parse VCD file', {
      simulationId: simulation_id,
      vcdPath: simulationRecord.vcd_file_path,
      error: error.message
    });
    
    throw new AppError('Failed to parse VCD file', 500, 'VCD_PARSE_ERROR');
  }
}));

// 获取VCD文件信息
router.get('/info/:simulation_id', authenticate, generalLimiter, asyncHandler(async (req, res) => {
  const simulationId = parseInt(req.params.simulation_id);
  const db = getDatabase();
  
  // 获取仿真记录
  const simulationRecord = await new Promise((resolve, reject) => {
    const sql = `
      SELECT sr.*, p.user_id, p.is_public, p.name as project_name
      FROM simulation_records sr
      JOIN projects p ON sr.project_id = p.id
      WHERE sr.id = ?
    `;
    
    db.get(sql, [simulationId], (err, record) => {
      if (err) reject(err);
      else resolve(record);
    });
  });
  
  if (!simulationRecord) {
    throw new AppError('Simulation record not found', 404, 'SIMULATION_NOT_FOUND');
  }
  
  // 检查访问权限
  if (!simulationRecord.is_public && simulationRecord.user_id !== req.user.id) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  if (simulationRecord.status !== 'success' || !simulationRecord.vcd_file_path) {
    throw new AppError('VCD file not available', 404, 'VCD_NOT_AVAILABLE');
  }
  
  try {
    // 读取VCD文件头部信息
    const vcdContent = await fs.readFile(simulationRecord.vcd_file_path, 'utf8');
    const vcdInfo = extractVCDInfo(vcdContent);
    
    res.json({
      success: true,
      data: {
        vcd_info: vcdInfo,
        simulation_info: {
          id: simulationRecord.id,
          project_name: simulationRecord.project_name,
          simulation_time: simulationRecord.simulation_time,
          time_unit: simulationRecord.time_unit,
          created_at: simulationRecord.created_at
        }
      }
    });
    
  } catch (error) {
    logger.error('Failed to read VCD file info', {
      simulationId,
      vcdPath: simulationRecord.vcd_file_path,
      error: error.message
    });
    
    throw new AppError('Failed to read VCD file info', 500, 'VCD_READ_ERROR');
  }
}));

// 生成波形图像
router.post('/generate-image', authenticate, generalLimiter, [
  body('simulation_id')
    .isInt({ min: 1 })
    .withMessage('Simulation ID must be a positive integer'),
  body('signals')
    .isArray({ min: 1 })
    .withMessage('Signals must be a non-empty array'),
  body('time_range')
    .isObject()
    .withMessage('Time range must be an object'),
  body('format')
    .optional()
    .isIn(['svg', 'png'])
    .withMessage('Format must be either svg or png')
], asyncHandler(async (req, res) => {
  // 检查验证错误
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError('Validation failed', 400, 'VALIDATION_ERROR');
  }
  
  const { simulation_id, signals, time_range, format = 'svg' } = req.body;
  const db = getDatabase();
  
  // 获取仿真记录
  const simulationRecord = await new Promise((resolve, reject) => {
    const sql = `
      SELECT sr.*, p.user_id, p.is_public
      FROM simulation_records sr
      JOIN projects p ON sr.project_id = p.id
      WHERE sr.id = ?
    `;
    
    db.get(sql, [simulation_id], (err, record) => {
      if (err) reject(err);
      else resolve(record);
    });
  });
  
  if (!simulationRecord) {
    throw new AppError('Simulation record not found', 404, 'SIMULATION_NOT_FOUND');
  }
  
  // 检查访问权限
  if (!simulationRecord.is_public && simulationRecord.user_id !== req.user.id) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  if (simulationRecord.status !== 'success' || !simulationRecord.vcd_file_path) {
    throw new AppError('VCD file not available', 404, 'VCD_NOT_AVAILABLE');
  }
  
  try {
    // 读取VCD文件
    const vcdContent = await fs.readFile(simulationRecord.vcd_file_path, 'utf8');
    
    // 解析VCD文件
    const waveformData = parseVCDFile(vcdContent, time_range, signals);
    
    // 生成波形图像
    const imageData = generateWaveformImage(waveformData, format);
    
    logger.info('Waveform image generated', {
      simulationId: simulation_id,
      userId: req.user.id,
      format,
      signalCount: signals.length
    });
    
    // 设置响应头
    if (format === 'svg') {
      res.setHeader('Content-Type', 'image/svg+xml');
    } else {
      res.setHeader('Content-Type', 'image/png');
    }
    
    res.send(imageData);
    
  } catch (error) {
    logger.error('Failed to generate waveform image', {
      simulationId: simulation_id,
      error: error.message
    });
    
    throw new AppError('Failed to generate waveform image', 500, 'IMAGE_GENERATION_ERROR');
  }
}));

// 上传自定义VCD文件
router.post('/upload-vcd', authenticate, generalLimiter, vcdUploadValidation, asyncHandler(async (req, res) => {
  // 检查验证错误
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError('Validation failed', 400, 'VALIDATION_ERROR');
  }
  
  const { project_id, file_name, vcd_content } = req.body;
  const db = getDatabase();
  
  // 检查项目权限
  const project = await new Promise((resolve, reject) => {
    db.get(
      'SELECT user_id FROM projects WHERE id = ?',
      [project_id],
      (err, project) => {
        if (err) reject(err);
        else resolve(project);
      }
    );
  });
  
  if (!project) {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }
  
  if (project.user_id !== req.user.id) {
    throw new AppError('Access denied', 403, 'ACCESS_DENIED');
  }
  
  try {
    // 验证VCD文件格式
    validateVCDContent(vcd_content);
    
    // 保存VCD文件
    const uploadPath = process.env.UPLOAD_PATH || './uploads';
    const vcdFileName = `${Date.now()}_${file_name}.vcd`;
    const vcdFilePath = path.join(uploadPath, vcdFileName);
    
    await fs.writeFile(vcdFilePath, vcd_content, 'utf8');
    
    // 创建仿真记录
    const simulationId = await new Promise((resolve, reject) => {
      const sql = `
        INSERT INTO simulation_records (
          user_id, project_id, simulation_time, time_unit, 
          status, vcd_file_path, created_at, completed_at
        )
        VALUES (?, ?, 0, 'ns', 'success', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      `;
      
      db.run(sql, [
        req.user.id,
        project_id,
        vcdFilePath
      ], function(err) {
        if (err) {
          reject(err);
        } else {
          resolve(this.lastID);
        }
      });
    });
    
    logger.info('VCD file uploaded', {
      simulationId,
      projectId: project_id,
      userId: req.user.id,
      fileName: file_name,
      fileSize: vcd_content.length
    });
    
    res.status(201).json({
      success: true,
      message: 'VCD file uploaded successfully',
      data: {
        simulation_id: simulationId,
        file_name,
        file_path: vcdFilePath
      }
    });
    
  } catch (error) {
    logger.error('Failed to upload VCD file', {
      projectId: project_id,
      userId: req.user.id,
      error: error.message
    });
    
    throw new AppError('Failed to upload VCD file', 500, 'VCD_UPLOAD_ERROR');
  }
}));

// 比较多个波形
router.post('/compare', authenticate, generalLimiter, [
  body('simulation_ids')
    .isArray({ min: 2, max: 4 })
    .withMessage('Must provide 2-4 simulation IDs'),
  body('signals')
    .isArray({ min: 1 })
    .withMessage('Signals must be a non-empty array'),
  body('time_range')
    .isObject()
    .withMessage('Time range must be an object')
], asyncHandler(async (req, res) => {
  // 检查验证错误
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new AppError('Validation failed', 400, 'VALIDATION_ERROR');
  }
  
  const { simulation_ids, signals, time_range } = req.body;
  const db = getDatabase();
  
  // 获取所有仿真记录
  const simulationRecords = await new Promise((resolve, reject) => {
    const placeholders = simulation_ids.map(() => '?').join(',');
    const sql = `
      SELECT sr.*, p.user_id, p.is_public, p.name as project_name
      FROM simulation_records sr
      JOIN projects p ON sr.project_id = p.id
      WHERE sr.id IN (${placeholders})
    `;
    
    db.all(sql, simulation_ids, (err, records) => {
      if (err) reject(err);
      else resolve(records);
    });
  });
  
  if (simulationRecords.length !== simulation_ids.length) {
    throw new AppError('Some simulation records not found', 404, 'SIMULATIONS_NOT_FOUND');
  }
  
  // 检查访问权限
  const unauthorizedRecords = simulationRecords.filter(
    record => !record.is_public && record.user_id !== req.user.id
  );
  
  if (unauthorizedRecords.length > 0) {
    throw new AppError('Access denied for some simulations', 403, 'ACCESS_DENIED');
  }
  
  // 检查所有仿真都有VCD文件
  const invalidRecords = simulationRecords.filter(
    record => record.status !== 'success' || !record.vcd_file_path
  );
  
  if (invalidRecords.length > 0) {
    throw new AppError('Some VCD files not available', 404, 'VCD_NOT_AVAILABLE');
  }
  
  try {
    // 解析所有VCD文件
    const waveformDataList = [];
    
    for (const record of simulationRecords) {
      const vcdContent = await fs.readFile(record.vcd_file_path, 'utf8');
      const waveformData = parseVCDFile(vcdContent, time_range, signals);
      waveformDataList.push({
        simulation_id: record.id,
        project_name: record.project_name,
        waveform_data: waveformData
      });
    }
    
    logger.info('Waveform comparison completed', {
      simulationIds: simulation_ids,
      userId: req.user.id,
      signalCount: signals.length
    });
    
    res.json({
      success: true,
      data: {
        comparison: waveformDataList,
        signals,
        time_range
      }
    });
    
  } catch (error) {
    logger.error('Failed to compare waveforms', {
      simulationIds: simulation_ids,
      error: error.message
    });
    
    throw new AppError('Failed to compare waveforms', 500, 'COMPARISON_ERROR');
  }
}));

// 辅助函数：解析VCD文件
function parseVCDFile(vcdContent, timeRange, selectedSignals) {
  const lines = vcdContent.split('\n');
  const signals = new Map();
  const timeValues = [];
  let currentTime = 0;
  let inHeader = true;
  let timeScale = 'ns';
  
  // 解析VCD文件
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    
    if (line.startsWith('$timescale')) {
      const match = line.match(/\$(\w+)/);
      if (match) {
        timeScale = match[1];
      }
    }
    
    if (line.startsWith('$var')) {
      const parts = line.split(' ');
      if (parts.length >= 5) {
        const signalId = parts[3];
        const signalName = parts[4];
        const width = parseInt(parts[2]);
        
        if (!selectedSignals || selectedSignals.includes(signalName)) {
          signals.set(signalId, {
            name: signalName,
            width,
            values: [],
            type: width > 1 ? 'vector' : 'scalar'
          });
        }
      }
    }
    
    if (line === '$enddefinitions $end') {
      inHeader = false;
      continue;
    }
    
    if (!inHeader) {
      if (line.startsWith('#')) {
        currentTime = parseInt(line.substring(1));
        if (!timeRange || (currentTime >= timeRange.start && currentTime <= timeRange.end)) {
          timeValues.push(currentTime);
        }
      } else if (line.length > 0 && signals.size > 0) {
        // 解析信号值变化
        if (line.startsWith('0') || line.startsWith('1')) {
          const value = line[0];
          const signalId = line.substring(1);
          
          if (signals.has(signalId)) {
            const signal = signals.get(signalId);
            if (!timeRange || (currentTime >= timeRange.start && currentTime <= timeRange.end)) {
              signal.values.push({ time: currentTime, value });
            }
          }
        } else if (line.startsWith('b')) {
          const parts = line.split(' ');
          if (parts.length >= 2) {
            const value = parts[0].substring(1);
            const signalId = parts[1];
            
            if (signals.has(signalId)) {
              const signal = signals.get(signalId);
              if (!timeRange || (currentTime >= timeRange.start && currentTime <= timeRange.end)) {
                signal.values.push({ time: currentTime, value });
              }
            }
          }
        }
      }
    }
  }
  
  return {
    signals: Array.from(signals.values()),
    time_values: timeValues,
    time_scale: timeScale,
    time_range: timeRange || { start: Math.min(...timeValues), end: Math.max(...timeValues) }
  };
}

// 辅助函数：提取VCD文件信息
function extractVCDInfo(vcdContent) {
  const lines = vcdContent.split('\n');
  const info = {
    signals: [],
    time_scale: 'ns',
    date: null,
    version: null,
    comment: null
  };
  
  for (const line of lines) {
    const trimmedLine = line.trim();
    
    if (trimmedLine.startsWith('$timescale')) {
      const match = trimmedLine.match(/\$(\w+)/);
      if (match) {
        info.time_scale = match[1];
      }
    }
    
    if (trimmedLine.startsWith('$date')) {
      info.date = trimmedLine.replace('$date', '').replace('$end', '').trim();
    }
    
    if (trimmedLine.startsWith('$version')) {
      info.version = trimmedLine.replace('$version', '').replace('$end', '').trim();
    }
    
    if (trimmedLine.startsWith('$comment')) {
      info.comment = trimmedLine.replace('$comment', '').replace('$end', '').trim();
    }
    
    if (trimmedLine.startsWith('$var')) {
      const parts = trimmedLine.split(' ');
      if (parts.length >= 5) {
        info.signals.push({
          type: parts[1],
          width: parseInt(parts[2]),
          id: parts[3],
          name: parts[4]
        });
      }
    }
    
    if (trimmedLine === '$enddefinitions $end') {
      break;
    }
  }
  
  return info;
}

// 辅助函数：验证VCD文件内容
function validateVCDContent(vcdContent) {
  if (!vcdContent || typeof vcdContent !== 'string') {
    throw new Error('Invalid VCD content');
  }
  
  const lines = vcdContent.split('\n');
  let hasHeader = false;
  let hasDefinitions = false;
  
  for (const line of lines) {
    const trimmedLine = line.trim();
    
    if (trimmedLine.startsWith('$timescale') || trimmedLine.startsWith('$date')) {
      hasHeader = true;
    }
    
    if (trimmedLine === '$enddefinitions $end') {
      hasDefinitions = true;
      break;
    }
  }
  
  if (!hasHeader || !hasDefinitions) {
    throw new Error('Invalid VCD file format');
  }
}

// 辅助函数：生成波形图像
function generateWaveformImage(waveformData, format) {
  // 这里应该实现实际的波形图像生成逻辑
  // 可以使用SVG生成库或调用外部工具
  
  if (format === 'svg') {
    return generateSVGWaveform(waveformData);
  } else {
    // 对于PNG格式，可能需要使用canvas或其他图像生成库
    throw new Error('PNG format not implemented yet');
  }
}

// 辅助函数：生成SVG波形
function generateSVGWaveform(waveformData) {
  const width = 800;
  const height = 50 * waveformData.signals.length + 100;
  const timeRange = waveformData.time_range;
  const timeScale = (width - 100) / (timeRange.end - timeRange.start);
  
  let svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">`;
  svg += '<style>.signal-name { font-family: monospace; font-size: 12px; } .signal-line { stroke: #000; stroke-width: 1; fill: none; }</style>';
  
  // 绘制时间轴
  svg += `<line x1="50" y1="${height - 50}" x2="${width - 50}" y2="${height - 50}" stroke="#ccc" stroke-width="1"/>`;
  
  // 绘制信号
  waveformData.signals.forEach((signal, index) => {
    const y = 50 + index * 50;
    
    // 信号名称
    svg += `<text x="10" y="${y + 15}" class="signal-name">${signal.name}</text>`;
    
    // 信号波形
    if (signal.values.length > 0) {
      let path = `M 50 ${y + 20}`;
      let currentValue = '0';
      
      for (const valueChange of signal.values) {
        const x = 50 + (valueChange.time - timeRange.start) * timeScale;
        
        if (signal.type === 'scalar') {
          const yValue = valueChange.value === '1' ? y + 10 : y + 30;
          path += ` L ${x} ${y + (currentValue === '1' ? 10 : 30)} L ${x} ${yValue}`;
          currentValue = valueChange.value;
        } else {
          // 向量信号显示为数字
          svg += `<text x="${x}" y="${y + 25}" class="signal-name" font-size="10">${valueChange.value}</text>`;
        }
      }
      
      if (signal.type === 'scalar') {
        path += ` L ${width - 50} ${y + (currentValue === '1' ? 10 : 30)}`;
        svg += `<path d="${path}" class="signal-line"/>`;
      }
    }
  });
  
  svg += '</svg>';
  return svg;
}

module.exports = router;