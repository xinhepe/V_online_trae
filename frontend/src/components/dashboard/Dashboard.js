import React, { useState, useEffect } from 'react';
import {
  Container,
  Grid,
  Paper,
  Typography,
  Box,
  Card,
  CardContent,
  CardActions,
  Button,
  Avatar,
  Chip,
  LinearProgress,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
  Divider,
  Alert,
  IconButton,
  Tooltip
} from '@mui/material';
import {
  Code,
  Timeline,
  SmartToy,
  Transform,
  Folder,
  PlayArrow,
  Visibility,
  Add,
  Refresh,
  TrendingUp,
  Schedule,
  CheckCircle,
  Error,
  Warning
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useProject } from '../../contexts/ProjectContext';
import { useNotification } from '../../contexts/NotificationContext';
import { apiMethods } from '../../services/api';

const Dashboard = () => {
  const [stats, setStats] = useState({
    projects: 0,
    compilations: 0,
    simulations: 0,
    aiUsage: 0,
    conversions: 0
  });
  const [recentProjects, setRecentProjects] = useState([]);
  const [recentActivities, setRecentActivities] = useState([]);
  const [systemStatus, setSystemStatus] = useState({
    compiler: 'online',
    simulator: 'online',
    ai: 'online',
    converter: 'online'
  });
  const [loading, setLoading] = useState(true);
  const [aiQuota, setAiQuota] = useState({ used: 0, limit: 100 });

  const { user } = useAuth();
  const { projects, fetchProjects } = useProject();
  const { showError } = useNotification();
  const navigate = useNavigate();

  useEffect(() => {
    loadDashboardData();
  }, []);

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      
      // 并行加载数据
      const [statsRes, projectsRes, activitiesRes, quotaRes] = await Promise.all([
        apiMethods.dashboard.getStats(),
        apiMethods.projects.list({ limit: 5, sort: 'updated_at' }),
        apiMethods.dashboard.getActivities(10),
        apiMethods.ai.getStats()
      ]);

      setStats(statsRes.data);
      setRecentProjects(projectsRes.data.projects || []);
      setRecentActivities(activitiesRes.data || []);
      setAiQuota(quotaRes.data.quota || { used: 0, limit: 100 });
      
      // 检查系统状态
      checkSystemStatus();
    } catch (error) {
      console.error('Failed to load dashboard data:', error);
      showError('加载仪表板数据失败');
    } finally {
      setLoading(false);
    }
  };

  const checkSystemStatus = async () => {
    try {
      const response = await apiMethods.system.getStatus();
      setSystemStatus(response.data);
    } catch (error) {
      console.error('Failed to check system status:', error);
    }
  };

  const handleCreateProject = () => {
    navigate('/projects/new');
  };

  const handleViewProject = (projectId) => {
    navigate(`/editor/${projectId}`);
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'online':
        return <CheckCircle color="success" />;
      case 'offline':
        return <Error color="error" />;
      case 'maintenance':
        return <Warning color="warning" />;
      default:
        return <Error color="error" />;
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'online':
        return 'success';
      case 'offline':
        return 'error';
      case 'maintenance':
        return 'warning';
      default:
        return 'error';
    }
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const quickActions = [
    {
      title: '新建项目',
      description: '创建新的 Verilog/VHDL 项目',
      icon: <Add />,
      color: 'primary',
      action: handleCreateProject
    },
    {
      title: '代码编辑器',
      description: '打开在线代码编辑器',
      icon: <Code />,
      color: 'secondary',
      action: () => navigate('/editor')
    },
    {
      title: 'AI 助手',
      description: '使用 AI 助手进行代码分析',
      icon: <SmartToy />,
      color: 'info',
      action: () => navigate('/ai')
    },
    {
      title: '代码转换',
      description: 'Verilog 与 VHDL 互转',
      icon: <Transform />,
      color: 'warning',
      action: () => navigate('/convert')
    }
  ];

  if (loading) {
    return (
      <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
        <Box sx={{ width: '100%' }}>
          <LinearProgress />
        </Box>
      </Container>
    );
  }

  return (
    <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
      {/* 欢迎区域 */}
      <Paper sx={{ p: 3, mb: 3, background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', color: 'white' }}>
        <Grid container spacing={2} alignItems="center">
          <Grid item>
            <Avatar sx={{ width: 64, height: 64, bgcolor: 'rgba(255,255,255,0.2)' }}>
              {user?.username?.charAt(0).toUpperCase()}
            </Avatar>
          </Grid>
          <Grid item xs>
            <Typography variant="h4" gutterBottom>
              欢迎回来, {user?.username}!
            </Typography>
            <Typography variant="body1" sx={{ opacity: 0.9 }}>
              今天是 {new Date().toLocaleDateString('zh-CN', { 
                year: 'numeric', 
                month: 'long', 
                day: 'numeric',
                weekday: 'long'
              })}
            </Typography>
            <Box sx={{ mt: 1 }}>
              <Chip 
                label={user?.role === 'admin' ? '管理员' : user?.role === 'premium' ? '高级用户' : '普通用户'} 
                size="small" 
                sx={{ bgcolor: 'rgba(255,255,255,0.2)', color: 'white' }}
              />
              {user?.membership && (
                <Chip 
                  label={`会员至 ${new Date(user.membership.expires_at).toLocaleDateString('zh-CN')}`}
                  size="small" 
                  sx={{ bgcolor: 'rgba(255,255,255,0.2)', color: 'white', ml: 1 }}
                />
              )}
            </Box>
          </Grid>
          <Grid item>
            <Tooltip title="刷新数据">
              <IconButton onClick={loadDashboardData} sx={{ color: 'white' }}>
                <Refresh />
              </IconButton>
            </Tooltip>
          </Grid>
        </Grid>
      </Paper>

      <Grid container spacing={3}>
        {/* 统计卡片 */}
        <Grid item xs={12}>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6} md={2.4}>
              <Card>
                <CardContent sx={{ textAlign: 'center' }}>
                  <Folder sx={{ fontSize: 40, color: 'primary.main', mb: 1 }} />
                  <Typography variant="h4" component="div">
                    {stats.projects}
                  </Typography>
                  <Typography color="text.secondary">
                    项目数量
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} sm={6} md={2.4}>
              <Card>
                <CardContent sx={{ textAlign: 'center' }}>
                  <PlayArrow sx={{ fontSize: 40, color: 'success.main', mb: 1 }} />
                  <Typography variant="h4" component="div">
                    {stats.compilations}
                  </Typography>
                  <Typography color="text.secondary">
                    编译次数
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} sm={6} md={2.4}>
              <Card>
                <CardContent sx={{ textAlign: 'center' }}>
                  <Timeline sx={{ fontSize: 40, color: 'info.main', mb: 1 }} />
                  <Typography variant="h4" component="div">
                    {stats.simulations}
                  </Typography>
                  <Typography color="text.secondary">
                    仿真次数
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} sm={6} md={2.4}>
              <Card>
                <CardContent sx={{ textAlign: 'center' }}>
                  <SmartToy sx={{ fontSize: 40, color: 'secondary.main', mb: 1 }} />
                  <Typography variant="h4" component="div">
                    {stats.aiUsage}
                  </Typography>
                  <Typography color="text.secondary">
                    AI 使用次数
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} sm={6} md={2.4}>
              <Card>
                <CardContent sx={{ textAlign: 'center' }}>
                  <Transform sx={{ fontSize: 40, color: 'warning.main', mb: 1 }} />
                  <Typography variant="h4" component="div">
                    {stats.conversions}
                  </Typography>
                  <Typography color="text.secondary">
                    转换次数
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
          </Grid>
        </Grid>

        {/* AI 配额使用情况 */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                AI 配额使用情况
              </Typography>
              <Box sx={{ mt: 2 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                  <Typography variant="body2">
                    已使用: {aiQuota.used} / {aiQuota.limit}
                  </Typography>
                  <Typography variant="body2">
                    {Math.round((aiQuota.used / aiQuota.limit) * 100)}%
                  </Typography>
                </Box>
                <LinearProgress 
                  variant="determinate" 
                  value={(aiQuota.used / aiQuota.limit) * 100}
                  sx={{ height: 8, borderRadius: 4 }}
                />
              </Box>
              {aiQuota.used / aiQuota.limit > 0.8 && (
                <Alert severity="warning" sx={{ mt: 2 }}>
                  AI 配额即将用完，请考虑升级会员或等待配额重置。
                </Alert>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* 系统状态 */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                系统状态
              </Typography>
              <List dense>
                <ListItem>
                  <ListItemIcon>
                    {getStatusIcon(systemStatus.compiler)}
                  </ListItemIcon>
                  <ListItemText 
                    primary="编译器" 
                    secondary={
                      <Chip 
                        label={systemStatus.compiler === 'online' ? '在线' : systemStatus.compiler === 'offline' ? '离线' : '维护中'}
                        size="small"
                        color={getStatusColor(systemStatus.compiler)}
                      />
                    }
                  />
                </ListItem>
                <ListItem>
                  <ListItemIcon>
                    {getStatusIcon(systemStatus.simulator)}
                  </ListItemIcon>
                  <ListItemText 
                    primary="仿真器" 
                    secondary={
                      <Chip 
                        label={systemStatus.simulator === 'online' ? '在线' : systemStatus.simulator === 'offline' ? '离线' : '维护中'}
                        size="small"
                        color={getStatusColor(systemStatus.simulator)}
                      />
                    }
                  />
                </ListItem>
                <ListItem>
                  <ListItemIcon>
                    {getStatusIcon(systemStatus.ai)}
                  </ListItemIcon>
                  <ListItemText 
                    primary="AI 助手" 
                    secondary={
                      <Chip 
                        label={systemStatus.ai === 'online' ? '在线' : systemStatus.ai === 'offline' ? '离线' : '维护中'}
                        size="small"
                        color={getStatusColor(systemStatus.ai)}
                      />
                    }
                  />
                </ListItem>
                <ListItem>
                  <ListItemIcon>
                    {getStatusIcon(systemStatus.converter)}
                  </ListItemIcon>
                  <ListItemText 
                    primary="代码转换器" 
                    secondary={
                      <Chip 
                        label={systemStatus.converter === 'online' ? '在线' : systemStatus.converter === 'offline' ? '离线' : '维护中'}
                        size="small"
                        color={getStatusColor(systemStatus.converter)}
                      />
                    }
                  />
                </ListItem>
              </List>
            </CardContent>
          </Card>
        </Grid>

        {/* 快速操作 */}
        <Grid item xs={12}>
          <Typography variant="h6" gutterBottom>
            快速操作
          </Typography>
          <Grid container spacing={2}>
            {quickActions.map((action, index) => (
              <Grid item xs={12} sm={6} md={3} key={index}>
                <Card sx={{ height: '100%', cursor: 'pointer' }} onClick={action.action}>
                  <CardContent sx={{ textAlign: 'center' }}>
                    <Box sx={{ color: `${action.color}.main`, mb: 1 }}>
                      {action.icon}
                    </Box>
                    <Typography variant="h6" component="div">
                      {action.title}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {action.description}
                    </Typography>
                  </CardContent>
                  <CardActions sx={{ justifyContent: 'center' }}>
                    <Button size="small" color={action.color}>
                      开始使用
                    </Button>
                  </CardActions>
                </Card>
              </Grid>
            ))}
          </Grid>
        </Grid>

        {/* 最近项目 */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                最近项目
              </Typography>
              {recentProjects.length > 0 ? (
                <List>
                  {recentProjects.map((project, index) => (
                    <React.Fragment key={project.id}>
                      <ListItem 
                        button 
                        onClick={() => handleViewProject(project.id)}
                      >
                        <ListItemIcon>
                          <Folder color="primary" />
                        </ListItemIcon>
                        <ListItemText
                          primary={project.name}
                          secondary={
                            <Box>
                              <Typography variant="body2" color="text.secondary">
                                {project.description || '无描述'}
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                更新于 {formatDate(project.updated_at)}
                              </Typography>
                            </Box>
                          }
                        />
                        <Chip 
                          label={project.language}
                          size="small"
                          color={project.language === 'verilog' ? 'primary' : 'secondary'}
                        />
                      </ListItem>
                      {index < recentProjects.length - 1 && <Divider />}
                    </React.Fragment>
                  ))}
                </List>
              ) : (
                <Typography color="text.secondary" sx={{ textAlign: 'center', py: 2 }}>
                  暂无项目，<Button onClick={handleCreateProject}>创建第一个项目</Button>
                </Typography>
              )}
            </CardContent>
            <CardActions>
              <Button size="small" onClick={() => navigate('/projects')}>
                查看所有项目
              </Button>
            </CardActions>
          </Card>
        </Grid>

        {/* 最近活动 */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                最近活动
              </Typography>
              {recentActivities.length > 0 ? (
                <List>
                  {recentActivities.map((activity, index) => (
                    <React.Fragment key={activity.id}>
                      <ListItem>
                        <ListItemIcon>
                          <Schedule color="action" />
                        </ListItemIcon>
                        <ListItemText
                          primary={activity.description}
                          secondary={formatDate(activity.created_at)}
                        />
                      </ListItem>
                      {index < recentActivities.length - 1 && <Divider />}
                    </React.Fragment>
                  ))}
                </List>
              ) : (
                <Typography color="text.secondary" sx={{ textAlign: 'center', py: 2 }}>
                  暂无活动记录
                </Typography>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Container>
  );
};

export default Dashboard;