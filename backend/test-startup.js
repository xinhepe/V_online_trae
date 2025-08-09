// 简单的启动测试脚本
console.log('开始测试后端启动...');

try {
  console.log('1. 测试环境变量加载...');
  require('dotenv').config();
  console.log('✓ 环境变量加载成功');
  
  console.log('2. 测试数据库初始化...');
  const { initDatabase } = require('./src/database/init');
  
  console.log('3. 测试Redis初始化...');
  const { initRedis } = require('./src/services/redis');
  
  console.log('4. 测试Express应用...');
  const app = require('./src/app');
  
  async function testStartup() {
    try {
      console.log('初始化数据库...');
      await initDatabase();
      console.log('✓ 数据库初始化成功');
      
      console.log('初始化Redis...');
      await initRedis();
      console.log('✓ Redis初始化完成（可能跳过）');
      
      console.log('启动服务器...');
      const server = app.listen(3001, () => {
        console.log('✓ 服务器启动成功，端口: 3001');
        process.exit(0);
      });
      
    } catch (error) {
      console.error('❌ 启动失败:', error.message);
      console.error('错误详情:', error);
      process.exit(1);
    }
  }
  
  testStartup();
  
} catch (error) {
  console.error('❌ 模块加载失败:', error.message);
  console.error('错误详情:', error);
  process.exit(1);
}