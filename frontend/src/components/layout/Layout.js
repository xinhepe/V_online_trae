import React, { useState } from 'react';
import {
  Box,
  Drawer,
  AppBar,
  Toolbar,
  List,
  Typography,
  Divider,
  IconButton,
  Avatar,
  Menu,
  MenuItem,
  Badge,
  Tooltip,
  useTheme,
  useMediaQuery,
} from '@mui/material';
import {
  Menu as MenuIcon,
  Dashboard as DashboardIcon,
  Folder as ProjectIcon,
  Code as CodeIcon,
  Memory as CompileIcon,
  Timeline as WaveformIcon,
  SmartToy as AIIcon,
  Transform as ConvertIcon,
  Settings as SettingsIcon,
  AdminPanelSettings as AdminIcon,
  Notifications as NotificationIcon,
  AccountCircle as AccountIcon,
  Logout as LogoutIcon,
  LightMode as LightModeIcon,
  DarkMode as DarkModeIcon,
} from '@mui/icons-material';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useNotification } from '../../contexts/NotificationContext';
import NavigationItem from './NavigationItem';
import UserMenu from './UserMenu';
import NotificationCenter from './NotificationCenter';

const drawerWidth = 240;

// 导航菜单配置
const navigationItems = [
  {
    text: '仪表板',
    icon: <DashboardIcon />,
    path: '/dashboard',
    permission: null,
  },
  {
    text: '项目管理',
    icon: <ProjectIcon />,
    path: '/projects',
    permission: null,
  },
  {
    text: '代码编辑',
    icon: <CodeIcon />,
    path: '/editor',
    permission: null,
    disabled: true, // 需要选择项目后才能访问
  },
  {
    text: '编译仿真',
    icon: <CompileIcon />,
    path: '/compile',
    permission: null,
    disabled: true, // 需要选择项目后才能访问
  },
  {
    text: '波形查看',
    icon: <WaveformIcon />,
    path: '/waveform',
    permission: null,
    disabled: true, // 需要有仿真结果后才能访问
  },
  {
    text: 'AI助手',
    icon: <AIIcon />,
    path: '/ai',
    permission: 'ai_access',
    badge: 'NEW',
  },
  {
    text: '代码转换',
    icon: <ConvertIcon />,
    path: '/convert',
    permission: null,
  },
  {
    text: '管理面板',
    icon: <AdminIcon />,
    path: '/admin',
    permission: 'admin',
  },
];

function Layout({ children }) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout, hasPermission } = useAuth();
  const { notifications } = useNotification();
  
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuAnchor, setUserMenuAnchor] = useState(null);
  const [notificationAnchor, setNotificationAnchor] = useState(null);
  const [darkMode, setDarkMode] = useState(false);

  // 处理抽屉切换
  const handleDrawerToggle = () => {
    setMobileOpen(!mobileOpen);
  };

  // 处理用户菜单
  const handleUserMenuOpen = (event) => {
    setUserMenuAnchor(event.currentTarget);
  };

  const handleUserMenuClose = () => {
    setUserMenuAnchor(null);
  };

  // 处理通知菜单
  const handleNotificationOpen = (event) => {
    setNotificationAnchor(event.currentTarget);
  };

  const handleNotificationClose = () => {
    setNotificationAnchor(null);
  };

  // 处理导航
  const handleNavigation = (path) => {
    navigate(path);
    if (isMobile) {
      setMobileOpen(false);
    }
  };

  // 处理登出
  const handleLogout = async () => {
    await logout();
    navigate('/login');
    handleUserMenuClose();
  };

  // 处理主题切换
  const handleThemeToggle = () => {
    setDarkMode(!darkMode);
    // 这里可以添加主题切换逻辑
  };

  // 侧边栏内容
  const drawerContent = (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      {/* Logo区域 */}
      <Box
        sx={{
          p: 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderBottom: 1,
          borderColor: 'divider',
        }}
      >
        <Typography variant="h6" component="div" sx={{ fontWeight: 'bold' }}>
          Verilog IDE
        </Typography>
      </Box>

      {/* 导航菜单 */}
      <Box sx={{ flex: 1, overflow: 'auto' }}>
        <List sx={{ pt: 1 }}>
          {navigationItems.map((item) => {
            // 检查权限
            if (item.permission && !hasPermission(item.permission)) {
              return null;
            }

            return (
              <NavigationItem
                key={item.path}
                item={item}
                isActive={location.pathname.startsWith(item.path)}
                onClick={() => handleNavigation(item.path)}
              />
            );
          })}
        </List>
      </Box>

      {/* 用户信息区域 */}
      <Box
        sx={{
          p: 2,
          borderTop: 1,
          borderColor: 'divider',
        }}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            p: 1,
            borderRadius: 1,
            bgcolor: 'action.hover',
          }}
        >
          <Avatar
            sx={{ width: 32, height: 32 }}
            src={user?.avatar}
          >
            {user?.username?.charAt(0).toUpperCase()}
          </Avatar>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="body2" noWrap>
              {user?.username}
            </Typography>
            <Typography variant="caption" color="text.secondary" noWrap>
              {user?.role === 'admin' ? '管理员' : user?.is_member ? '会员' : '普通用户'}
            </Typography>
          </Box>
        </Box>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', height: '100vh' }}>
      {/* 应用栏 */}
      <AppBar
        position="fixed"
        sx={{
          width: { md: `calc(100% - ${drawerWidth}px)` },
          ml: { md: `${drawerWidth}px` },
          zIndex: theme.zIndex.drawer + 1,
        }}
      >
        <Toolbar>
          {/* 移动端菜单按钮 */}
          <IconButton
            color="inherit"
            aria-label="open drawer"
            edge="start"
            onClick={handleDrawerToggle}
            sx={{ mr: 2, display: { md: 'none' } }}
          >
            <MenuIcon />
          </IconButton>

          {/* 页面标题 */}
          <Typography variant="h6" noWrap component="div" sx={{ flexGrow: 1 }}>
            {/* 根据当前路径显示标题 */}
            {location.pathname === '/dashboard' && '仪表板'}
            {location.pathname === '/projects' && '项目管理'}
            {location.pathname.startsWith('/editor') && '代码编辑器'}
            {location.pathname.startsWith('/compile') && '编译结果'}
            {location.pathname.startsWith('/simulation') && '仿真结果'}
            {location.pathname.startsWith('/waveform') && '波形查看器'}
            {location.pathname === '/ai' && 'AI助手'}
            {location.pathname === '/convert' && '代码转换'}
            {location.pathname === '/profile' && '个人资料'}
            {location.pathname === '/admin' && '管理面板'}
          </Typography>

          {/* 工具栏按钮 */}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            {/* 主题切换 */}
            <Tooltip title={darkMode ? '切换到亮色主题' : '切换到暗色主题'}>
              <IconButton color="inherit" onClick={handleThemeToggle}>
                {darkMode ? <LightModeIcon /> : <DarkModeIcon />}
              </IconButton>
            </Tooltip>

            {/* 通知中心 */}
            <Tooltip title="通知">
              <IconButton color="inherit" onClick={handleNotificationOpen}>
                <Badge badgeContent={notifications.length} color="error">
                  <NotificationIcon />
                </Badge>
              </IconButton>
            </Tooltip>

            {/* 用户菜单 */}
            <Tooltip title="用户菜单">
              <IconButton color="inherit" onClick={handleUserMenuOpen}>
                <Avatar
                  sx={{ width: 32, height: 32 }}
                  src={user?.avatar}
                >
                  {user?.username?.charAt(0).toUpperCase()}
                </Avatar>
              </IconButton>
            </Tooltip>
          </Box>
        </Toolbar>
      </AppBar>

      {/* 侧边栏 */}
      <Box
        component="nav"
        sx={{ width: { md: drawerWidth }, flexShrink: { md: 0 } }}
      >
        {/* 移动端抽屉 */}
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={handleDrawerToggle}
          ModalProps={{
            keepMounted: true, // 更好的移动端性能
          }}
          sx={{
            display: { xs: 'block', md: 'none' },
            '& .MuiDrawer-paper': {
              boxSizing: 'border-box',
              width: drawerWidth,
            },
          }}
        >
          {drawerContent}
        </Drawer>

        {/* 桌面端抽屉 */}
        <Drawer
          variant="permanent"
          sx={{
            display: { xs: 'none', md: 'block' },
            '& .MuiDrawer-paper': {
              boxSizing: 'border-box',
              width: drawerWidth,
            },
          }}
          open
        >
          {drawerContent}
        </Drawer>
      </Box>

      {/* 主内容区域 */}
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          width: { md: `calc(100% - ${drawerWidth}px)` },
          height: '100vh',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <Toolbar /> {/* 占位符，避免内容被AppBar遮挡 */}
        <Box
          sx={{
            flex: 1,
            overflow: 'auto',
            p: 3,
            bgcolor: 'background.default',
          }}
        >
          {children}
        </Box>
      </Box>

      {/* 用户菜单 */}
      <UserMenu
        anchorEl={userMenuAnchor}
        open={Boolean(userMenuAnchor)}
        onClose={handleUserMenuClose}
        onLogout={handleLogout}
        user={user}
      />

      {/* 通知中心 */}
      <NotificationCenter
        anchorEl={notificationAnchor}
        open={Boolean(notificationAnchor)}
        onClose={handleNotificationClose}
        notifications={notifications}
      />
    </Box>
  );
}

export default Layout;