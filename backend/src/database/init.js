const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');
const logger = require('../utils/logger');

const DB_PATH = process.env.DATABASE_PATH || path.join(__dirname, '../../data/database.sqlite');

let db = null;

// 确保数据目录存在
function ensureDataDir() {
  const dataDir = path.dirname(DB_PATH);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
    logger.info(`Created data directory: ${dataDir}`);
  }
}

// 创建数据库表
function createTables() {
  return new Promise((resolve, reject) => {
    const tables = [
      // 用户表
      `CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username VARCHAR(50) UNIQUE NOT NULL,
        email VARCHAR(100) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        role VARCHAR(20) DEFAULT 'user' CHECK (role IN ('user', 'admin')),
        is_member BOOLEAN DEFAULT FALSE,
        member_expires_at DATETIME,
        ai_quota_used INTEGER DEFAULT 0,
        ai_quota_reset_date DATE DEFAULT (date('now')),
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,
      
      // 项目表
      `CREATE TABLE IF NOT EXISTS projects (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        name VARCHAR(100) NOT NULL,
        description TEXT,
        language VARCHAR(10) NOT NULL CHECK (language IN ('verilog', 'vhdl')),
        is_public BOOLEAN DEFAULT FALSE,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )`,
      
      // 文件表
      `CREATE TABLE IF NOT EXISTS files (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL,
        name VARCHAR(255) NOT NULL,
        content TEXT NOT NULL,
        folder VARCHAR(20) NOT NULL CHECK (folder IN ('src', 'testbench')),
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
        UNIQUE(project_id, name, folder)
      )`,
      
      // 编译记录表
      `CREATE TABLE IF NOT EXISTS compile_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        file_id INTEGER NOT NULL,
        status VARCHAR(20) NOT NULL CHECK (status IN ('pending', 'running', 'success', 'failed')),
        output TEXT,
        error_message TEXT,
        vcd_file_path VARCHAR(500),
        execution_time INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (file_id) REFERENCES files(id) ON DELETE CASCADE
      )`,
      
      // 仿真记录表
      `CREATE TABLE IF NOT EXISTS simulation_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        testbench_file_id INTEGER NOT NULL,
        src_file_id INTEGER NOT NULL,
        status VARCHAR(20) NOT NULL CHECK (status IN ('pending', 'running', 'success', 'failed')),
        output TEXT,
        error_message TEXT,
        vcd_file_path VARCHAR(500),
        waveform_data TEXT,
        execution_time INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (testbench_file_id) REFERENCES files(id) ON DELETE CASCADE,
        FOREIGN KEY (src_file_id) REFERENCES files(id) ON DELETE CASCADE
      )`,
      
      // 代码转换记录表
      `CREATE TABLE IF NOT EXISTS conversion_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        source_language VARCHAR(10) NOT NULL CHECK (source_language IN ('verilog', 'vhdl')),
        target_language VARCHAR(10) NOT NULL CHECK (target_language IN ('verilog', 'vhdl')),
        source_code TEXT NOT NULL,
        converted_code TEXT,
        status VARCHAR(20) NOT NULL CHECK (status IN ('pending', 'running', 'success', 'failed')),
        error_message TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )`,
      
      // AI聊天记录表
      `CREATE TABLE IF NOT EXISTS ai_chat_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        session_id VARCHAR(100) NOT NULL,
        message_type VARCHAR(20) NOT NULL CHECK (message_type IN ('user', 'assistant')),
        content TEXT NOT NULL,
        context_code TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )`,
      
      // 支付记录表
      `CREATE TABLE IF NOT EXISTS payment_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        amount DECIMAL(10,2) NOT NULL,
        currency VARCHAR(3) DEFAULT 'CNY',
        payment_method VARCHAR(50) NOT NULL,
        transaction_id VARCHAR(100) UNIQUE,
        status VARCHAR(20) NOT NULL CHECK (status IN ('pending', 'completed', 'failed', 'refunded')),
        member_months INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )`
    ];

    let completed = 0;
    const total = tables.length;

    tables.forEach((sql, index) => {
      db.run(sql, (err) => {
        if (err) {
          logger.error(`Error creating table ${index}:`, err);
          reject(err);
          return;
        }
        
        completed++;
        if (completed === total) {
          logger.info('All database tables created successfully');
          resolve();
        }
      });
    });
  });
}

// 创建索引
function createIndexes() {
  return new Promise((resolve, reject) => {
    const indexes = [
      'CREATE INDEX IF NOT EXISTS idx_projects_user_id ON projects(user_id)',
      'CREATE INDEX IF NOT EXISTS idx_files_project_id ON files(project_id)',
      'CREATE INDEX IF NOT EXISTS idx_compile_records_project_id ON compile_records(project_id)',
      'CREATE INDEX IF NOT EXISTS idx_compile_records_user_id ON compile_records(user_id)',
      'CREATE INDEX IF NOT EXISTS idx_simulation_records_project_id ON simulation_records(project_id)',
      'CREATE INDEX IF NOT EXISTS idx_ai_chat_records_session_id ON ai_chat_records(session_id)',
      'CREATE INDEX IF NOT EXISTS idx_payment_records_user_id ON payment_records(user_id)'
    ];

    let completed = 0;
    const total = indexes.length;

    indexes.forEach((sql, index) => {
      db.run(sql, (err) => {
        if (err) {
          logger.error(`Error creating index ${index}:`, err);
          reject(err);
          return;
        }
        
        completed++;
        if (completed === total) {
          logger.info('All database indexes created successfully');
          resolve();
        }
      });
    });
  });
}

// 初始化数据库
async function initDatabase() {
  try {
    ensureDataDir();
    
    db = new sqlite3.Database(DB_PATH, (err) => {
      if (err) {
        logger.error('Error opening database:', err);
        throw err;
      }
      logger.info(`Connected to SQLite database: ${DB_PATH}`);
    });

    // 启用外键约束
    db.run('PRAGMA foreign_keys = ON');
    
    await createTables();
    await createIndexes();
    
    logger.info('Database initialization completed');
  } catch (error) {
    logger.error('Database initialization failed:', error);
    throw error;
  }
}

// 获取数据库实例
function getDatabase() {
  if (!db) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return db;
}

// 关闭数据库连接
function closeDatabase() {
  return new Promise((resolve, reject) => {
    if (db) {
      db.close((err) => {
        if (err) {
          logger.error('Error closing database:', err);
          reject(err);
        } else {
          logger.info('Database connection closed');
          db = null;
          resolve();
        }
      });
    } else {
      resolve();
    }
  });
}

module.exports = {
  initDatabase,
  getDatabase,
  closeDatabase
};