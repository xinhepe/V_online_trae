# V_online Frontend

> 专业的在线Verilog/VHDL开发平台前端应用

## 📋 项目简介

V_online是一个现代化的在线硬件描述语言(HDL)开发平台，为Verilog和VHDL开发者提供完整的云端开发环境。本项目是V_online的前端应用，基于React 18和Material-UI构建。

## ✨ 主要功能

### 🎯 核心功能
- **代码编辑器**: 基于Monaco Editor的专业代码编辑环境
- **项目管理**: 完整的项目创建、编辑、分享和管理功能
- **编译仿真**: 支持Verilog/VHDL代码编译和仿真
- **波形查看**: 专业的波形显示和分析工具
- **代码转换**: Verilog与VHDL代码互转
- **AI助手**: 智能代码分析和生成

### 🛠️ 技术特性
- **响应式设计**: 支持桌面端和移动端
- **实时协作**: 多用户实时编辑(规划中)
- **离线支持**: PWA应用，支持离线使用
- **主题切换**: 支持明暗主题切换
- **国际化**: 多语言支持

## 🚀 快速开始

### 环境要求

- Node.js >= 16.0.0
- npm >= 8.0.0
- 现代浏览器(Chrome 90+, Firefox 88+, Safari 14+)

### 安装依赖

```bash
# 克隆项目
git clone https://github.com/v-online/frontend.git
cd frontend

# 安装依赖
npm install
```

### 开发环境

```bash
# 启动开发服务器
npm start

# 应用将在 http://localhost:3000 启动
```

### 生产构建

```bash
# 构建生产版本
npm run build

# 预览生产版本
npm run serve
```

## 📁 项目结构

```
frontend/
├── public/                 # 静态资源
│   ├── index.html         # HTML模板
│   ├── manifest.json      # PWA配置
│   └── robots.txt         # 搜索引擎配置
├── src/
│   ├── components/        # React组件
│   │   ├── auth/         # 认证相关组件
│   │   ├── dashboard/    # 仪表板组件
│   │   ├── projects/     # 项目管理组件
│   │   ├── editor/       # 代码编辑器组件
│   │   ├── simulation/   # 编译仿真组件
│   │   ├── waveform/     # 波形查看器组件
│   │   ├── ai/          # AI助手组件
│   │   ├── conversion/   # 代码转换组件
│   │   ├── admin/       # 管理面板组件
│   │   ├── error/       # 错误页面组件
│   │   └── common/      # 通用组件
│   ├── contexts/         # React Context
│   ├── hooks/           # 自定义Hooks
│   ├── services/        # API服务
│   ├── utils/           # 工具函数
│   ├── App.js           # 主应用组件
│   ├── index.js         # 应用入口
│   └── index.css        # 全局样式
├── package.json         # 项目配置
└── README.md           # 项目说明
```

## 🔧 开发指南

### 代码规范

项目使用ESLint和Prettier进行代码规范检查：

```bash
# 检查代码规范
npm run lint

# 自动修复代码规范问题
npm run lint:fix

# 格式化代码
npm run format
```

### 组件开发

1. **组件命名**: 使用PascalCase命名组件文件
2. **目录结构**: 每个功能模块独立目录
3. **样式管理**: 使用Material-UI的sx属性或styled组件
4. **状态管理**: 使用React Context和自定义Hooks

### API集成

```javascript
// 使用api服务
import { api } from '../services/api';

// 获取项目列表
const projects = await api.get('/projects');

// 创建新项目
const newProject = await api.post('/projects', projectData);
```

### 主题定制

```javascript
// 在ThemeContext中定制主题
const customTheme = {
  palette: {
    primary: {
      main: '#1976d2',
    },
    secondary: {
      main: '#dc004e',
    },
  },
};
```

## 🧪 测试

```bash
# 运行测试
npm test

# 运行测试覆盖率
npm test -- --coverage

# 运行E2E测试
npm run test:e2e
```

## 📦 部署

### Docker部署

```bash
# 构建Docker镜像
docker build -t v-online-frontend .

# 运行容器
docker run -p 3000:3000 v-online-frontend
```

### Nginx部署

```nginx
server {
    listen 80;
    server_name your-domain.com;
    
    location / {
        root /var/www/v-online;
        index index.html;
        try_files $uri $uri/ /index.html;
    }
    
    location /api {
        proxy_pass http://backend:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

## 🔌 API接口

### 认证接口
- `POST /api/auth/login` - 用户登录
- `POST /api/auth/register` - 用户注册
- `POST /api/auth/logout` - 用户登出
- `GET /api/auth/profile` - 获取用户信息

### 项目接口
- `GET /api/projects` - 获取项目列表
- `POST /api/projects` - 创建新项目
- `GET /api/projects/:id` - 获取项目详情
- `PUT /api/projects/:id` - 更新项目
- `DELETE /api/projects/:id` - 删除项目

### 编译仿真接口
- `POST /api/compile` - 编译代码
- `POST /api/simulate` - 运行仿真
- `GET /api/simulation/:id/status` - 获取仿真状态
- `GET /api/simulation/:id/waveform` - 获取波形数据

## 🌐 浏览器支持

| 浏览器 | 版本 |
|--------|------|
| Chrome | 90+ |
| Firefox | 88+ |
| Safari | 14+ |
| Edge | 90+ |

## 📱 PWA功能

- ✅ 离线缓存
- ✅ 桌面安装
- ✅ 推送通知
- ✅ 后台同步
- ✅ 文件关联

## 🔒 安全特性

- CSP(内容安全策略)配置
- XSS防护
- CSRF令牌验证
- 安全的API通信
- 用户权限控制

## 🎨 设计系统

基于Material Design 3.0设计规范：

- **颜色**: 主色调#1976d2，辅助色#dc004e
- **字体**: Roboto字体家族
- **间距**: 8px基础网格系统
- **圆角**: 4px/8px/16px渐进式圆角
- **阴影**: Material Design阴影规范

## 📊 性能优化

- **代码分割**: 路由级别的懒加载
- **资源压缩**: Gzip/Brotli压缩
- **缓存策略**: 静态资源长期缓存
- **图片优化**: WebP格式支持
- **Bundle分析**: webpack-bundle-analyzer

## 🔄 更新日志

### v1.0.0 (2024-01-01)
- ✨ 初始版本发布
- ✨ 完整的代码编辑器功能
- ✨ 项目管理系统
- ✨ 编译仿真功能
- ✨ 波形查看器
- ✨ AI助手集成

## 🤝 贡献指南

1. Fork项目
2. 创建功能分支 (`git checkout -b feature/AmazingFeature`)
3. 提交更改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 创建Pull Request

### 提交规范

使用[Conventional Commits](https://conventionalcommits.org/)规范：

```
feat: 新功能
fix: 修复bug
docs: 文档更新
style: 代码格式调整
refactor: 代码重构
test: 测试相关
chore: 构建过程或辅助工具的变动
```

## 📄 许可证

本项目采用MIT许可证 - 查看[LICENSE](LICENSE)文件了解详情。

## 👥 团队

- **项目负责人**: V_online Team
- **前端开发**: Frontend Team
- **UI/UX设计**: Design Team
- **测试团队**: QA Team

## 📞 联系我们

- **官网**: https://v-online.com
- **邮箱**: support@v-online.com
- **GitHub**: https://github.com/v-online
- **文档**: https://docs.v-online.com
- **社区**: https://community.v-online.com

## 🙏 致谢

感谢以下开源项目的支持：

- [React](https://reactjs.org/) - 用户界面库
- [Material-UI](https://mui.com/) - React组件库
- [Monaco Editor](https://microsoft.github.io/monaco-editor/) - 代码编辑器
- [Axios](https://axios-http.com/) - HTTP客户端
- [React Router](https://reactrouter.com/) - 路由管理

---

**V_online** - 让硬件设计更简单 🚀