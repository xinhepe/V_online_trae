import React from 'react';
import {
  Container,
  Box,
  Typography,
  Button,
  Paper,
  Grid,
  Card,
  CardContent,
  CardActions,
  Divider,
  List,
  ListItem,
  ListItemIcon,
  ListItemText
} from '@mui/material';
import {
  Error,
  Home,
  ArrowBack,
  Security,
  BugReport,
  Help,
  Refresh,
  ContactSupport,
  Dashboard,
  Login,
  Search,
  Build,
  Warning,
  Block,
  ErrorOutline
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';

// 404 页面未找到
export const NotFoundPage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const suggestions = [
    {
      icon: <Home />,
      title: '返回首页',
      description: '回到应用主页面',
      action: () => navigate('/')
    },
    {
      icon: <Dashboard />,
      title: '控制台',
      description: '查看您的项目和数据',
      action: () => navigate('/dashboard')
    },
    {
      icon: <Search />,
      title: '搜索',
      description: '搜索您需要的内容',
      action: () => navigate('/search')
    },
    {
      icon: <Help />,
      title: '帮助中心',
      description: '查看使用指南和常见问题',
      action: () => navigate('/help')
    }
  ];

  return (
    <Container maxWidth="md" sx={{ mt: 8, mb: 4 }}>
      <Box sx={{ textAlign: 'center', mb: 4 }}>
        {/* 错误图标和代码 */}
        <Box sx={{ mb: 3 }}>
          <Typography
            variant="h1"
            sx={{
              fontSize: '8rem',
              fontWeight: 'bold',
              color: 'primary.main',
              textShadow: '2px 2px 4px rgba(0,0,0,0.1)',
              mb: 2
            }}
          >
            404
          </Typography>
          <ErrorOutline sx={{ fontSize: 80, color: 'text.secondary', mb: 2 }} />
        </Box>

        {/* 错误信息 */}
        <Typography variant="h4" gutterBottom color="text.primary">
          页面未找到
        </Typography>
        <Typography variant="h6" color="text.secondary" sx={{ mb: 4 }}>
          抱歉，您访问的页面不存在或已被移动
        </Typography>

        {/* 当前URL信息 */}
        <Paper sx={{ p: 2, mb: 4, bgcolor: 'grey.50' }}>
          <Typography variant="body2" color="text.secondary">
            请求的URL: <code>{window.location.pathname}</code>
          </Typography>
        </Paper>

        {/* 快速操作按钮 */}
        <Box sx={{ display: 'flex', gap: 2, justifyContent: 'center', mb: 4 }}>
          <Button
            variant="contained"
            startIcon={<ArrowBack />}
            onClick={() => navigate(-1)}
          >
            返回上页
          </Button>
          <Button
            variant="outlined"
            startIcon={<Home />}
            onClick={() => navigate('/')}
          >
            返回首页
          </Button>
          <Button
            variant="outlined"
            startIcon={<Refresh />}
            onClick={() => window.location.reload()}
          >
            刷新页面
          </Button>
        </Box>
      </Box>

      <Divider sx={{ mb: 4 }} />

      {/* 建议操作 */}
      <Typography variant="h6" gutterBottom sx={{ textAlign: 'center', mb: 3 }}>
        您可以尝试以下操作
      </Typography>
      
      <Grid container spacing={2}>
        {suggestions.map((suggestion, index) => (
          <Grid item xs={12} sm={6} md={3} key={index}>
            <Card 
              sx={{ 
                height: '100%', 
                cursor: 'pointer',
                transition: 'transform 0.2s, box-shadow 0.2s',
                '&:hover': {
                  transform: 'translateY(-2px)',
                  boxShadow: 4
                }
              }}
              onClick={suggestion.action}
            >
              <CardContent sx={{ textAlign: 'center' }}>
                <Box sx={{ color: 'primary.main', mb: 1 }}>
                  {suggestion.icon}
                </Box>
                <Typography variant="h6" gutterBottom>
                  {suggestion.title}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {suggestion.description}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* 联系支持 */}
      <Box sx={{ textAlign: 'center', mt: 4 }}>
        <Typography variant="body2" color="text.secondary" gutterBottom>
          如果问题持续存在，请联系技术支持
        </Typography>
        <Button
          variant="text"
          startIcon={<ContactSupport />}
          onClick={() => navigate('/support')}
        >
          联系支持
        </Button>
      </Box>
    </Container>
  );
};

// 403 权限不足
export const ForbiddenPage = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <Container maxWidth="md" sx={{ mt: 8, mb: 4 }}>
      <Box sx={{ textAlign: 'center', mb: 4 }}>
        {/* 错误图标和代码 */}
        <Box sx={{ mb: 3 }}>
          <Typography
            variant="h1"
            sx={{
              fontSize: '8rem',
              fontWeight: 'bold',
              color: 'error.main',
              textShadow: '2px 2px 4px rgba(0,0,0,0.1)',
              mb: 2
            }}
          >
            403
          </Typography>
          <Block sx={{ fontSize: 80, color: 'error.main', mb: 2 }} />
        </Box>

        {/* 错误信息 */}
        <Typography variant="h4" gutterBottom color="text.primary">
          访问被拒绝
        </Typography>
        <Typography variant="h6" color="text.secondary" sx={{ mb: 4 }}>
          抱歉，您没有权限访问此页面
        </Typography>

        {/* 用户信息 */}
        {user && (
          <Paper sx={{ p: 3, mb: 4, bgcolor: 'grey.50' }}>
            <Typography variant="h6" gutterBottom>
              当前用户信息
            </Typography>
            <List>
              <ListItem>
                <ListItemText
                  primary="用户名"
                  secondary={user.username}
                />
              </ListItem>
              <ListItem>
                <ListItemText
                  primary="角色"
                  secondary={user.role}
                />
              </ListItem>
              <ListItem>
                <ListItemText
                  primary="权限级别"
                  secondary={user.permissions?.join(', ') || '基础权限'}
                />
              </ListItem>
            </List>
          </Paper>
        )}

        {/* 解决方案 */}
        <Paper sx={{ p: 3, mb: 4 }}>
          <Typography variant="h6" gutterBottom>
            可能的解决方案
          </Typography>
          <List>
            <ListItem>
              <ListItemIcon>
                <Login />
              </ListItemIcon>
              <ListItemText
                primary="重新登录"
                secondary="使用具有适当权限的账户登录"
              />
            </ListItem>
            <ListItem>
              <ListItemIcon>
                <ContactSupport />
              </ListItemIcon>
              <ListItemText
                primary="联系管理员"
                secondary="请求提升权限或获取访问授权"
              />
            </ListItem>
            <ListItem>
              <ListItemIcon>
                <Help />
              </ListItemIcon>
              <ListItemText
                primary="查看帮助"
                secondary="了解不同权限级别的功能说明"
              />
            </ListItem>
          </List>
        </Paper>

        {/* 操作按钮 */}
        <Box sx={{ display: 'flex', gap: 2, justifyContent: 'center', mb: 4 }}>
          <Button
            variant="contained"
            startIcon={<ArrowBack />}
            onClick={() => navigate(-1)}
          >
            返回上页
          </Button>
          <Button
            variant="outlined"
            startIcon={<Home />}
            onClick={() => navigate('/')}
          >
            返回首页
          </Button>
          {user ? (
            <Button
              variant="outlined"
              color="error"
              startIcon={<Login />}
              onClick={handleLogout}
            >
              切换账户
            </Button>
          ) : (
            <Button
              variant="outlined"
              startIcon={<Login />}
              onClick={() => navigate('/login')}
            >
              登录
            </Button>
          )}
        </Box>
      </Box>
    </Container>
  );
};

// 500 服务器错误
export const ServerErrorPage = ({ error, resetError }) => {
  const navigate = useNavigate();

  const handleRefresh = () => {
    if (resetError) {
      resetError();
    }
    window.location.reload();
  };

  const handleReportBug = () => {
    // 构建错误报告
    const errorReport = {
      message: error?.message || '未知错误',
      stack: error?.stack,
      url: window.location.href,
      userAgent: navigator.userAgent,
      timestamp: new Date().toISOString()
    };
    
    // 这里可以发送错误报告到后端
    console.error('Error Report:', errorReport);
    
    // 或者打开邮件客户端
    const subject = encodeURIComponent('V_online 错误报告');
    const body = encodeURIComponent(`错误详情:\n${JSON.stringify(errorReport, null, 2)}`);
    window.open(`mailto:support@v-online.com?subject=${subject}&body=${body}`);
  };

  return (
    <Container maxWidth="md" sx={{ mt: 8, mb: 4 }}>
      <Box sx={{ textAlign: 'center', mb: 4 }}>
        {/* 错误图标和代码 */}
        <Box sx={{ mb: 3 }}>
          <Typography
            variant="h1"
            sx={{
              fontSize: '8rem',
              fontWeight: 'bold',
              color: 'warning.main',
              textShadow: '2px 2px 4px rgba(0,0,0,0.1)',
              mb: 2
            }}
          >
            500
          </Typography>
          <Warning sx={{ fontSize: 80, color: 'warning.main', mb: 2 }} />
        </Box>

        {/* 错误信息 */}
        <Typography variant="h4" gutterBottom color="text.primary">
          服务器内部错误
        </Typography>
        <Typography variant="h6" color="text.secondary" sx={{ mb: 4 }}>
          抱歉，服务器遇到了一个错误，无法完成您的请求
        </Typography>

        {/* 错误详情 */}
        {error && (
          <Paper sx={{ p: 3, mb: 4, bgcolor: 'grey.50', textAlign: 'left' }}>
            <Typography variant="h6" gutterBottom>
              错误详情
            </Typography>
            <Typography variant="body2" component="pre" sx={{ 
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              maxHeight: 200,
              overflow: 'auto',
              bgcolor: 'background.paper',
              p: 2,
              borderRadius: 1,
              border: '1px solid',
              borderColor: 'divider'
            }}>
              {error.message || '未知错误'}
            </Typography>
            {error.stack && (
              <details style={{ marginTop: 16 }}>
                <summary style={{ cursor: 'pointer', color: '#666' }}>
                  查看堆栈跟踪
                </summary>
                <Typography variant="body2" component="pre" sx={{ 
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                  maxHeight: 300,
                  overflow: 'auto',
                  bgcolor: 'background.paper',
                  p: 2,
                  borderRadius: 1,
                  border: '1px solid',
                  borderColor: 'divider',
                  mt: 1,
                  fontSize: '0.75rem'
                }}>
                  {error.stack}
                </Typography>
              </details>
            )}
          </Paper>
        )}

        {/* 建议操作 */}
        <Paper sx={{ p: 3, mb: 4 }}>
          <Typography variant="h6" gutterBottom>
            您可以尝试以下操作
          </Typography>
          <List>
            <ListItem>
              <ListItemIcon>
                <Refresh />
              </ListItemIcon>
              <ListItemText
                primary="刷新页面"
                secondary="重新加载页面，问题可能已经解决"
              />
            </ListItem>
            <ListItem>
              <ListItemIcon>
                <ArrowBack />
              </ListItemIcon>
              <ListItemText
                primary="返回上一页"
                secondary="回到之前的页面继续操作"
              />
            </ListItem>
            <ListItem>
              <ListItemIcon>
                <BugReport />
              </ListItemIcon>
              <ListItemText
                primary="报告问题"
                secondary="向技术团队报告此错误，帮助我们改进"
              />
            </ListItem>
            <ListItem>
              <ListItemIcon>
                <ContactSupport />
              </ListItemIcon>
              <ListItemText
                primary="联系支持"
                secondary="如果问题持续存在，请联系技术支持"
              />
            </ListItem>
          </List>
        </Paper>

        {/* 操作按钮 */}
        <Box sx={{ display: 'flex', gap: 2, justifyContent: 'center', flexWrap: 'wrap' }}>
          <Button
            variant="contained"
            startIcon={<Refresh />}
            onClick={handleRefresh}
          >
            刷新页面
          </Button>
          <Button
            variant="outlined"
            startIcon={<ArrowBack />}
            onClick={() => navigate(-1)}
          >
            返回上页
          </Button>
          <Button
            variant="outlined"
            startIcon={<Home />}
            onClick={() => navigate('/')}
          >
            返回首页
          </Button>
          <Button
            variant="outlined"
            color="warning"
            startIcon={<BugReport />}
            onClick={handleReportBug}
          >
            报告错误
          </Button>
        </Box>
      </Box>

      {/* 技术信息 */}
      <Box sx={{ textAlign: 'center', mt: 4 }}>
        <Typography variant="body2" color="text.secondary">
          错误ID: {Date.now().toString(36)} | 时间: {new Date().toLocaleString()}
        </Typography>
      </Box>
    </Container>
  );
};

// 通用错误边界组件
export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    this.setState({
      error: error,
      errorInfo: errorInfo
    });
    
    // 记录错误到控制台
    console.error('ErrorBoundary caught an error:', error, errorInfo);
    
    // 这里可以发送错误报告到监控服务
    // reportError(error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <ServerErrorPage 
          error={this.state.error}
          resetError={() => this.setState({ hasError: false, error: null, errorInfo: null })}
        />
      );
    }

    return this.props.children;
  }
}

// 加载错误页面
export const LoadingErrorPage = ({ onRetry }) => {
  const navigate = useNavigate();

  return (
    <Container maxWidth="sm" sx={{ mt: 8, mb: 4 }}>
      <Box sx={{ textAlign: 'center' }}>
        <Error sx={{ fontSize: 80, color: 'error.main', mb: 2 }} />
        <Typography variant="h5" gutterBottom>
          加载失败
        </Typography>
        <Typography variant="body1" color="text.secondary" sx={{ mb: 4 }}>
          页面加载时遇到问题，请检查网络连接后重试
        </Typography>
        
        <Box sx={{ display: 'flex', gap: 2, justifyContent: 'center' }}>
          <Button
            variant="contained"
            startIcon={<Refresh />}
            onClick={onRetry}
          >
            重试
          </Button>
          <Button
            variant="outlined"
            startIcon={<Home />}
            onClick={() => navigate('/')}
          >
            返回首页
          </Button>
        </Box>
      </Box>
    </Container>
  );
};

export default {
  NotFoundPage,
  ForbiddenPage,
  ServerErrorPage,
  ErrorBoundary,
  LoadingErrorPage
};