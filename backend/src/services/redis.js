const redis = require('redis');
const logger = require('../utils/logger');

let client = null;
let isConnected = false;

// Redis配置
const redisConfig = {
  url: process.env.REDIS_URL || 'redis://localhost:6379',
  retry_strategy: (options) => {
    if (options.error && options.error.code === 'ECONNREFUSED') {
      logger.error('Redis server refused connection');
      return new Error('Redis server refused connection');
    }
    if (options.total_retry_time > 1000 * 60 * 60) {
      logger.error('Redis retry time exhausted');
      return new Error('Retry time exhausted');
    }
    if (options.attempt > 10) {
      logger.error('Redis max retry attempts reached');
      return undefined;
    }
    // 重连间隔：min(尝试次数 * 100, 3000) ms
    return Math.min(options.attempt * 100, 3000);
  }
};

// 初始化Redis连接
async function initRedis() {
  try {
    client = redis.createClient(redisConfig);
    
    client.on('error', (err) => {
      logger.error('Redis Client Error:', err);
      isConnected = false;
    });
    
    client.on('connect', () => {
      logger.info('Redis client connected');
      isConnected = true;
    });
    
    client.on('ready', () => {
      logger.info('Redis client ready');
      isConnected = true;
    });
    
    client.on('end', () => {
      logger.info('Redis client disconnected');
      isConnected = false;
    });
    
    // 添加连接超时
    const connectPromise = client.connect();
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => reject(new Error('Redis connection timeout')), 5000);
    });
    
    await Promise.race([connectPromise, timeoutPromise]);
    logger.info('Redis initialized successfully');
  } catch (error) {
    logger.warn('Failed to initialize Redis, continuing without Redis:', error.message);
    if (client) {
      try {
        await client.disconnect();
      } catch (disconnectError) {
        // 忽略断开连接时的错误
      }
    }
    client = null;
    isConnected = false;
    // 不抛出错误，允许应用继续运行
  }
}

// 获取Redis客户端
function getRedisClient() {
  if (!client || !isConnected) {
    logger.warn('Redis client not available, returning null');
    return null;
  }
  return client;
}

// 任务队列操作
class TaskQueue {
  constructor(queueName) {
    this.queueName = queueName;
  }
  
  // 添加任务到队列
  async addTask(taskData) {
    try {
      const client = getRedisClient();
      const task = {
        id: taskData.id,
        type: taskData.type,
        data: taskData.data,
        status: 'pending',
        createdAt: new Date().toISOString(),
        retryCount: 0
      };
      
      await client.lPush(this.queueName, JSON.stringify(task));
      await client.hSet(`task:${task.id}`, task);
      
      logger.info(`Task ${task.id} added to queue ${this.queueName}`);
      return task.id;
    } catch (error) {
      logger.error('Error adding task to queue:', error);
      throw error;
    }
  }
  
  // 获取任务
  async getTask() {
    try {
      const client = getRedisClient();
      const taskStr = await client.brPop(this.queueName, 5); // 5秒超时
      
      if (taskStr) {
        const task = JSON.parse(taskStr.element);
        await client.hSet(`task:${task.id}`, 'status', 'running');
        return task;
      }
      
      return null;
    } catch (error) {
      logger.error('Error getting task from queue:', error);
      throw error;
    }
  }
  
  // 更新任务状态
  async updateTaskStatus(taskId, status, result = null, error = null) {
    try {
      const client = getRedisClient();
      const updates = {
        status,
        updatedAt: new Date().toISOString()
      };
      
      if (result) {
        updates.result = JSON.stringify(result);
      }
      
      if (error) {
        updates.error = error;
      }
      
      await client.hSet(`task:${taskId}`, updates);
      logger.info(`Task ${taskId} status updated to ${status}`);
    } catch (error) {
      logger.error('Error updating task status:', error);
      throw error;
    }
  }
  
  // 获取任务状态
  async getTaskStatus(taskId) {
    try {
      const client = getRedisClient();
      const task = await client.hGetAll(`task:${taskId}`);
      
      if (Object.keys(task).length === 0) {
        return null;
      }
      
      // 解析result字段
      if (task.result) {
        try {
          task.result = JSON.parse(task.result);
        } catch (e) {
          // 如果解析失败，保持原始字符串
        }
      }
      
      return task;
    } catch (error) {
      logger.error('Error getting task status:', error);
      throw error;
    }
  }
  
  // 删除任务
  async deleteTask(taskId) {
    try {
      const client = getRedisClient();
      await client.del(`task:${taskId}`);
      logger.info(`Task ${taskId} deleted`);
    } catch (error) {
      logger.error('Error deleting task:', error);
      throw error;
    }
  }
}

// 缓存操作
class Cache {
  // 设置缓存
  static async set(key, value, expireSeconds = 3600) {
    try {
      const client = getRedisClient();
      const serializedValue = JSON.stringify(value);
      await client.setEx(key, expireSeconds, serializedValue);
    } catch (error) {
      logger.error('Error setting cache:', error);
      throw error;
    }
  }
  
  // 获取缓存
  static async get(key) {
    try {
      const client = getRedisClient();
      const value = await client.get(key);
      
      if (value) {
        return JSON.parse(value);
      }
      
      return null;
    } catch (error) {
      logger.error('Error getting cache:', error);
      throw error;
    }
  }
  
  // 删除缓存
  static async del(key) {
    try {
      const client = getRedisClient();
      await client.del(key);
    } catch (error) {
      logger.error('Error deleting cache:', error);
      throw error;
    }
  }
  
  // 检查缓存是否存在
  static async exists(key) {
    try {
      const client = getRedisClient();
      const result = await client.exists(key);
      return result === 1;
    } catch (error) {
      logger.error('Error checking cache existence:', error);
      throw error;
    }
  }
}

// 创建任务队列实例
const compileQueue = new TaskQueue('compile_queue');
const aiQueue = new TaskQueue('ai_queue');
const convertQueue = new TaskQueue('convert_queue');

// 关闭Redis连接
async function closeRedis() {
  if (client) {
    await client.quit();
    logger.info('Redis connection closed');
  }
}

module.exports = {
  initRedis,
  getRedisClient,
  closeRedis,
  TaskQueue,
  Cache,
  compileQueue,
  aiQueue,
  convertQueue
};