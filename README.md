# V-Online - 在线Verilog/VHDL编译仿真平台

## 项目简介

一个轻量级AI驱动的在线Verilog/VHDL编译仿真网站，提供类似VS Code的编程体验，支持代码编辑、编译仿真、波形可视化、AI辅助调试等功能。

## 核心功能

- 🔧 **代码编辑与仿真**: 支持Verilog/VHDL代码编辑、编译和仿真
- 📊 **波形可视化**: 集成波形显示和导出功能
- 🔄 **代码转换**: VHDL与Verilog双向转换
- 🤖 **AI调试助手**: 基于DeepSeek API的智能代码分析和调试
- 📚 **代码片段库**: 常用代码模板和示例
- 👥 **用户系统**: 基础会员制度和项目管理
- 📖 **交互式教程**: 新手引导和学习资源

## 技术栈

### 前端
- Vue 3 + TypeScript
- TailwindCSS
- Monaco Editor
- WaveDrom

### 后端
- Node.js + Express
- SQLite
- Redis
- JWT认证

### 编译仿真
- Docker容器化
- Icarus Verilog
- GTKWave
- vhd2vl转换工具

### AI服务
- DeepSeek API集成

## 项目结构

```
V_online/
├── frontend/          # Vue3前端应用
├── backend/           # Node.js后端API
├── docker/            # Docker配置文件
├── docs/              # 项目文档
├── package.json       # 项目配置
└── docker-compose.yml # 容器编排
```

## 快速开始

### 开发环境

1. 安装依赖
```bash
npm install
cd frontend && npm install
cd ../backend && npm install
```

2. 启动开发服务器
```bash
npm run dev
```

### 生产部署

1. 构建项目
```bash
npm run build
```

2. 使用Docker部署
```bash
npm run docker:build
npm run docker:up
```

## 开发计划

- [x] 项目架构设计
- [ ] 前端基础框架搭建
- [ ] 后端API开发
- [ ] Docker编译环境配置
- [ ] AI功能集成
- [ ] 用户系统实现
- [ ] 测试与优化

## 贡献指南

欢迎提交Issue和Pull Request来改进项目。

## 许可证

MIT License