import React, { useState, useEffect } from 'react';
import {
  Container,
  Paper,
  Box,
  Typography,
  Button,
  IconButton,
  Grid,
  Tabs,
  Tab,
  Card,
  CardContent,
  CardActions,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
  ListItemSecondaryAction,
  Divider,
  Alert,
  LinearProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  TextField,
  Chip,
  Tooltip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  Switch,
  FormControlLabel,
  Menu,
  Avatar,
  Badge,
  Accordion,
  AccordionSummary,
  AccordionDetails
} from '@mui/material';
import {
  Dashboard,
  People,
  Settings,
  Security,
  Storage,
  Timeline,
  Notifications,
  BugReport,
  Speed,
  Memory,
  NetworkCheck,
  CloudQueue,
  Code,
  Build,
  SmartToy,
  Transform,
  Edit,
  Delete,
  Block,
  CheckCircle,
  Error,
  Warning,
  Info,
  Refresh,
  Download,
  Upload,
  ExpandMore,
  MoreVert,
  PersonAdd,
  VpnKey,
  Visibility,
  VisibilityOff,
  AdminPanelSettings,
  SupervisorAccount,
  Group,
  Business,
  School,
  Public,
  Lock,
  LockOpen
} from '@mui/icons-material';
import { useAuth } from '../../contexts/AuthContext';
import { useNotification } from '../../contexts/NotificationContext';
import { apiMethods } from '../../services/api';

// 统计卡片组件
const StatCard = ({ title, value, icon, color = 'primary', trend }) => {
  return (
    <Card>
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Box>
            <Typography color="textSecondary" gutterBottom variant="body2">
              {title}
            </Typography>
            <Typography variant="h4" component="h2">
              {value}
            </Typography>
            {trend && (
              <Typography variant="body2" color={trend > 0 ? 'success.main' : 'error.main'}>
                {trend > 0 ? '+' : ''}{trend}%
              </Typography>
            )}
          </Box>
          <Avatar sx={{ bgcolor: `${color}.main`, width: 56, height: 56 }}>
            {icon}
          </Avatar>
        </Box>
      </CardContent>
    </Card>
  );
};

// 用户管理组件
const UserManagement = () => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [selectedUser, setSelectedUser] = useState(null);
  const [userDialogOpen, setUserDialogOpen] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState(null);
  
  const { showSuccess, showError } = useNotification();

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async () => {
    try {
      setLoading(true);
      const response = await apiMethods.users.list({
        page: page + 1,
        limit: rowsPerPage,
        search: searchTerm,
        role: roleFilter !== 'all' ? roleFilter : undefined
      });
      setUsers(response.data.users || []);
    } catch (error) {
      showError('加载用户列表失败');
    } finally {
      setLoading(false);
    }
  };

  const handleUserAction = async (userId, action) => {
    try {
      await apiMethods.admin.userAction(userId, action);
      showSuccess(`用户${action}成功`);
      loadUsers();
    } catch (error) {
      showError(`用户${action}失败`);
    }
    setMenuAnchor(null);
  };

  const getRoleColor = (role) => {
    const colors = {
      admin: 'error',
      moderator: 'warning',
      premium: 'info',
      user: 'default'
    };
    return colors[role] || 'default';
  };

  const getRoleIcon = (role) => {
    const icons = {
      admin: <AdminPanelSettings />,
      moderator: <SupervisorAccount />,
      premium: <Business />,
      user: <Group />
    };
    return icons[role] || <Group />;
  };

  return (
    <Box>
      {/* 搜索和过滤 */}
      <Box sx={{ mb: 2, display: 'flex', gap: 2 }}>
        <TextField
          placeholder="搜索用户..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          sx={{ flexGrow: 1 }}
        />
        <FormControl sx={{ minWidth: 120 }}>
          <InputLabel>角色</InputLabel>
          <Select
            value={roleFilter}
            label="角色"
            onChange={(e) => setRoleFilter(e.target.value)}
          >
            <MenuItem value="all">全部</MenuItem>
            <MenuItem value="admin">管理员</MenuItem>
            <MenuItem value="moderator">版主</MenuItem>
            <MenuItem value="premium">高级用户</MenuItem>
            <MenuItem value="user">普通用户</MenuItem>
          </Select>
        </FormControl>
        <Button variant="contained" onClick={loadUsers}>
          搜索
        </Button>
      </Box>

      {/* 用户表格 */}
      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>用户</TableCell>
              <TableCell>邮箱</TableCell>
              <TableCell>角色</TableCell>
              <TableCell>状态</TableCell>
              <TableCell>注册时间</TableCell>
              <TableCell>最后登录</TableCell>
              <TableCell>操作</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={7}>
                  <LinearProgress />
                </TableCell>
              </TableRow>
            ) : (
              users.map((user) => (
                <TableRow key={user.id}>
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Avatar src={user.avatar}>{user.username[0]}</Avatar>
                      <Box>
                        <Typography variant="body2" fontWeight="bold">
                          {user.username}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          ID: {user.id}
                        </Typography>
                      </Box>
                    </Box>
                  </TableCell>
                  <TableCell>{user.email}</TableCell>
                  <TableCell>
                    <Chip
                      icon={getRoleIcon(user.role)}
                      label={user.role}
                      color={getRoleColor(user.role)}
                      size="small"
                    />
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={user.status}
                      color={user.status === 'active' ? 'success' : 'error'}
                      size="small"
                    />
                  </TableCell>
                  <TableCell>
                    {new Date(user.created_at).toLocaleDateString()}
                  </TableCell>
                  <TableCell>
                    {user.last_login ? new Date(user.last_login).toLocaleDateString() : '从未'}
                  </TableCell>
                  <TableCell>
                    <IconButton
                      onClick={(e) => {
                        setMenuAnchor(e.currentTarget);
                        setSelectedUser(user);
                      }}
                    >
                      <MoreVert />
                    </IconButton>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        <TablePagination
          component="div"
          count={users.length}
          page={page}
          onPageChange={(e, newPage) => setPage(newPage)}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={(e) => setRowsPerPage(parseInt(e.target.value, 10))}
        />
      </TableContainer>

      {/* 用户操作菜单 */}
      <Menu
        anchorEl={menuAnchor}
        open={Boolean(menuAnchor)}
        onClose={() => setMenuAnchor(null)}
      >
        <MenuItem onClick={() => setUserDialogOpen(true)}>
          <Edit sx={{ mr: 1 }} /> 编辑
        </MenuItem>
        <MenuItem onClick={() => handleUserAction(selectedUser?.id, 'suspend')}>
          <Block sx={{ mr: 1 }} /> 封禁
        </MenuItem>
        <MenuItem onClick={() => handleUserAction(selectedUser?.id, 'delete')}>
          <Delete sx={{ mr: 1 }} /> 删除
        </MenuItem>
      </Menu>
    </Box>
  );
};

// 系统监控组件
const SystemMonitoring = () => {
  const [systemStats, setSystemStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(true);
  
  const { showError } = useNotification();

  useEffect(() => {
    loadSystemStats();
    
    let interval;
    if (autoRefresh) {
      interval = setInterval(loadSystemStats, 30000); // 30秒刷新
    }
    
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [autoRefresh]);

  const loadSystemStats = async () => {
    try {
      const response = await apiMethods.admin.getSystemStats();
      setSystemStats(response.data);
    } catch (error) {
      showError('加载系统状态失败');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <LinearProgress />;
  }

  return (
    <Box>
      {/* 控制面板 */}
      <Box sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="h6">系统监控</Typography>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <FormControlLabel
            control={
              <Switch
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
              />
            }
            label="自动刷新"
          />
          <Button startIcon={<Refresh />} onClick={loadSystemStats}>
            刷新
          </Button>
        </Box>
      </Box>

      {/* 系统状态卡片 */}
      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="CPU 使用率"
            value={`${systemStats?.cpu?.usage || 0}%`}
            icon={<Speed />}
            color="primary"
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="内存使用率"
            value={`${systemStats?.memory?.usage || 0}%`}
            icon={<Memory />}
            color="secondary"
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="磁盘使用率"
            value={`${systemStats?.disk?.usage || 0}%`}
            icon={<Storage />}
            color="warning"
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="网络连接"
            value={systemStats?.network?.connections || 0}
            icon={<NetworkCheck />}
            color="info"
          />
        </Grid>
      </Grid>

      {/* 服务状态 */}
      <Grid container spacing={3}>
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>
              服务状态
            </Typography>
            <List>
              {systemStats?.services?.map((service, index) => (
                <ListItem key={index}>
                  <ListItemIcon>
                    {service.status === 'running' ? (
                      <CheckCircle color="success" />
                    ) : (
                      <Error color="error" />
                    )}
                  </ListItemIcon>
                  <ListItemText
                    primary={service.name}
                    secondary={`状态: ${service.status} | 端口: ${service.port}`}
                  />
                  <ListItemSecondaryAction>
                    <Chip
                      label={service.status}
                      color={service.status === 'running' ? 'success' : 'error'}
                      size="small"
                    />
                  </ListItemSecondaryAction>
                </ListItem>
              )) || []}
            </List>
          </Paper>
        </Grid>
        
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>
              最近活动
            </Typography>
            <List>
              {systemStats?.activities?.map((activity, index) => (
                <ListItem key={index}>
                  <ListItemIcon>
                    <Timeline />
                  </ListItemIcon>
                  <ListItemText
                    primary={activity.message}
                    secondary={new Date(activity.timestamp).toLocaleString()}
                  />
                </ListItem>
              )) || []}
            </List>
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );
};

// 系统设置组件
const SystemSettings = () => {
  const [settings, setSettings] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  
  const { showSuccess, showError } = useNotification();

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      const response = await apiMethods.admin.getSettings();
      setSettings(response.data.settings || {});
    } catch (error) {
      showError('加载系统设置失败');
    } finally {
      setLoading(false);
    }
  };

  const saveSettings = async () => {
    try {
      setSaving(true);
      await apiMethods.admin.updateSettings(settings);
      showSuccess('设置保存成功');
    } catch (error) {
      showError('保存设置失败');
    } finally {
      setSaving(false);
    }
  };

  const updateSetting = (key, value) => {
    setSettings(prev => ({ ...prev, [key]: value }));
  };

  if (loading) {
    return <LinearProgress />;
  }

  return (
    <Box>
      <Box sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="h6">系统设置</Typography>
        <Button
          variant="contained"
          onClick={saveSettings}
          disabled={saving}
        >
          {saving ? '保存中...' : '保存设置'}
        </Button>
      </Box>

      <Grid container spacing={3}>
        {/* 基本设置 */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>
              基本设置
            </Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <TextField
                label="网站名称"
                value={settings.siteName || ''}
                onChange={(e) => updateSetting('siteName', e.target.value)}
                fullWidth
              />
              <TextField
                label="网站描述"
                value={settings.siteDescription || ''}
                onChange={(e) => updateSetting('siteDescription', e.target.value)}
                multiline
                rows={3}
                fullWidth
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={settings.allowRegistration || false}
                    onChange={(e) => updateSetting('allowRegistration', e.target.checked)}
                  />
                }
                label="允许用户注册"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={settings.requireEmailVerification || false}
                    onChange={(e) => updateSetting('requireEmailVerification', e.target.checked)}
                  />
                }
                label="需要邮箱验证"
              />
            </Box>
          </Paper>
        </Grid>

        {/* 功能设置 */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>
              功能设置
            </Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <FormControlLabel
                control={
                  <Switch
                    checked={settings.enableAI || false}
                    onChange={(e) => updateSetting('enableAI', e.target.checked)}
                  />
                }
                label="启用AI助手"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={settings.enableCompilation || false}
                    onChange={(e) => updateSetting('enableCompilation', e.target.checked)}
                  />
                }
                label="启用编译功能"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={settings.enableSimulation || false}
                    onChange={(e) => updateSetting('enableSimulation', e.target.checked)}
                  />
                }
                label="启用仿真功能"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={settings.enableConversion || false}
                    onChange={(e) => updateSetting('enableConversion', e.target.checked)}
                  />
                }
                label="启用代码转换"
              />
            </Box>
          </Paper>
        </Grid>

        {/* 限制设置 */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>
              使用限制
            </Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <TextField
                label="每日AI使用限制"
                type="number"
                value={settings.dailyAILimit || 100}
                onChange={(e) => updateSetting('dailyAILimit', parseInt(e.target.value))}
                fullWidth
              />
              <TextField
                label="项目数量限制"
                type="number"
                value={settings.projectLimit || 10}
                onChange={(e) => updateSetting('projectLimit', parseInt(e.target.value))}
                fullWidth
              />
              <TextField
                label="文件大小限制 (MB)"
                type="number"
                value={settings.fileSizeLimit || 10}
                onChange={(e) => updateSetting('fileSizeLimit', parseInt(e.target.value))}
                fullWidth
              />
              <TextField
                label="仿真时间限制 (秒)"
                type="number"
                value={settings.simulationTimeLimit || 300}
                onChange={(e) => updateSetting('simulationTimeLimit', parseInt(e.target.value))}
                fullWidth
              />
            </Box>
          </Paper>
        </Grid>

        {/* 安全设置 */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>
              安全设置
            </Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <TextField
                label="密码最小长度"
                type="number"
                value={settings.minPasswordLength || 8}
                onChange={(e) => updateSetting('minPasswordLength', parseInt(e.target.value))}
                fullWidth
              />
              <TextField
                label="登录失败锁定次数"
                type="number"
                value={settings.maxLoginAttempts || 5}
                onChange={(e) => updateSetting('maxLoginAttempts', parseInt(e.target.value))}
                fullWidth
              />
              <TextField
                label="会话超时时间 (分钟)"
                type="number"
                value={settings.sessionTimeout || 60}
                onChange={(e) => updateSetting('sessionTimeout', parseInt(e.target.value))}
                fullWidth
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={settings.enableTwoFactor || false}
                    onChange={(e) => updateSetting('enableTwoFactor', e.target.checked)}
                  />
                }
                label="启用双因素认证"
              />
            </Box>
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );
};

const AdminPanel = () => {
  const [activeTab, setActiveTab] = useState(0);
  const [dashboardStats, setDashboardStats] = useState(null);
  const [loading, setLoading] = useState(true);
  
  const { user, hasPermission } = useAuth();
  const { showError } = useNotification();

  useEffect(() => {
    // 检查管理员权限
    if (!hasPermission('admin')) {
      showError('您没有访问管理面板的权限');
      return;
    }
    
    loadDashboardStats();
  }, []);

  const loadDashboardStats = async () => {
    try {
      const response = await apiMethods.admin.getDashboard();
      setDashboardStats(response.data);
    } catch (error) {
      showError('加载仪表板数据失败');
    } finally {
      setLoading(false);
    }
  };

  // 权限检查
  if (!hasPermission('admin')) {
    return (
      <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
        <Alert severity="error">
          您没有访问管理面板的权限。
        </Alert>
      </Container>
    );
  }

  return (
    <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
      {/* 页面标题 */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">
          管理面板
        </Typography>
        <Chip
          icon={<AdminPanelSettings />}
          label={`管理员: ${user?.username}`}
          color="primary"
        />
      </Box>

      {/* 仪表板统计 */}
      {activeTab === 0 && dashboardStats && (
        <Grid container spacing={3} sx={{ mb: 3 }}>
          <Grid item xs={12} sm={6} md={3}>
            <StatCard
              title="总用户数"
              value={dashboardStats.totalUsers || 0}
              icon={<People />}
              color="primary"
              trend={dashboardStats.userGrowth}
            />
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <StatCard
              title="总项目数"
              value={dashboardStats.totalProjects || 0}
              icon={<Code />}
              color="secondary"
              trend={dashboardStats.projectGrowth}
            />
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <StatCard
              title="今日编译"
              value={dashboardStats.todayCompilations || 0}
              icon={<Build />}
              color="warning"
            />
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <StatCard
              title="AI使用量"
              value={dashboardStats.todayAIUsage || 0}
              icon={<SmartToy />}
              color="info"
            />
          </Grid>
        </Grid>
      )}

      {/* 标签页 */}
      <Paper sx={{ width: '100%' }}>
        <Tabs value={activeTab} onChange={(e, newValue) => setActiveTab(newValue)}>
          <Tab label="仪表板" icon={<Dashboard />} />
          <Tab label="用户管理" icon={<People />} />
          <Tab label="系统监控" icon={<Timeline />} />
          <Tab label="系统设置" icon={<Settings />} />
        </Tabs>

        <Box sx={{ p: 3 }}>
          {loading ? (
            <LinearProgress />
          ) : (
            <>
              {activeTab === 0 && (
                <Box>
                  <Typography variant="h6" gutterBottom>
                    系统概览
                  </Typography>
                  <Typography variant="body1" color="text.secondary">
                    欢迎使用V_online管理面板。这里您可以管理用户、监控系统状态、配置系统设置等。
                  </Typography>
                </Box>
              )}
              {activeTab === 1 && <UserManagement />}
              {activeTab === 2 && <SystemMonitoring />}
              {activeTab === 3 && <SystemSettings />}
            </>
          )}
        </Box>
      </Paper>
    </Container>
  );
};

export default AdminPanel;