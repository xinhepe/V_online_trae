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
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Chip,
  Avatar,
  Menu,
  ListItemIcon,
  ListItemText,
  Divider,
  Alert,
  Pagination,
  InputAdornment,
  Tooltip,
  Fab
} from '@mui/material';
import {
  Add,
  Search,
  FilterList,
  MoreVert,
  Edit,
  Delete,
  FileCopy,
  Share,
  Download,
  Folder,
  Code,
  Schedule,
  Visibility,
  Public,
  Lock
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useProject } from '../../contexts/ProjectContext';
import { useAuth } from '../../contexts/AuthContext';
import { useNotification } from '../../contexts/NotificationContext';

const ProjectManagement = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterLanguage, setFilterLanguage] = useState('all');
  const [filterVisibility, setFilterVisibility] = useState('all');
  const [sortBy, setSortBy] = useState('updated_at');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);
  const [pageSize] = useState(12);
  const [selectedProject, setSelectedProject] = useState(null);
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [newProject, setNewProject] = useState({
    name: '',
    description: '',
    language: 'verilog',
    visibility: 'private',
    template: 'blank'
  });

  const {
    projects,
    loading,
    error,
    pagination,
    fetchProjects,
    createProject,
    updateProject,
    deleteProject,
    cloneProject
  } = useProject();
  
  const { user } = useAuth();
  const { showSuccess, showError } = useNotification();
  const navigate = useNavigate();

  useEffect(() => {
    loadProjects();
  }, [page, searchTerm, filterLanguage, filterVisibility, sortBy, sortOrder]);

  const loadProjects = () => {
    const filters = {
      page,
      limit: pageSize,
      search: searchTerm,
      language: filterLanguage !== 'all' ? filterLanguage : undefined,
      visibility: filterVisibility !== 'all' ? filterVisibility : undefined,
      sort: sortBy,
      order: sortOrder
    };
    fetchProjects(filters);
  };

  const handleCreateProject = async () => {
    try {
      const project = await createProject(newProject);
      setCreateDialogOpen(false);
      setNewProject({
        name: '',
        description: '',
        language: 'verilog',
        visibility: 'private',
        template: 'blank'
      });
      showSuccess('项目创建成功！');
      navigate(`/editor/${project.id}`);
    } catch (error) {
      showError(error.message || '创建项目失败');
    }
  };

  const handleDeleteProject = async () => {
    try {
      await deleteProject(selectedProject.id);
      setDeleteDialogOpen(false);
      setSelectedProject(null);
      showSuccess('项目删除成功！');
      loadProjects();
    } catch (error) {
      showError(error.message || '删除项目失败');
    }
  };

  const handleCloneProject = async (project) => {
    try {
      const clonedProject = await cloneProject(project.id);
      showSuccess('项目克隆成功！');
      navigate(`/editor/${clonedProject.id}`);
    } catch (error) {
      showError(error.message || '克隆项目失败');
    }
  };

  const handleMenuClick = (event, project) => {
    setMenuAnchor(event.currentTarget);
    setSelectedProject(project);
  };

  const handleMenuClose = () => {
    setMenuAnchor(null);
    setSelectedProject(null);
  };

  const handleEditProject = () => {
    navigate(`/editor/${selectedProject.id}`);
    handleMenuClose();
  };

  const handleShareProject = () => {
    setShareDialogOpen(true);
    handleMenuClose();
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const getLanguageColor = (language) => {
    switch (language) {
      case 'verilog':
        return 'primary';
      case 'vhdl':
        return 'secondary';
      default:
        return 'default';
    }
  };

  const templates = [
    { value: 'blank', label: '空白项目' },
    { value: 'basic_module', label: '基础模块' },
    { value: 'testbench', label: '测试平台' },
    { value: 'counter', label: '计数器' },
    { value: 'state_machine', label: '状态机' },
    { value: 'memory', label: '存储器' }
  ];

  return (
    <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
      {/* 页面标题和操作栏 */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">
          项目管理
        </Typography>
        <Button
          variant="contained"
          startIcon={<Add />}
          onClick={() => setCreateDialogOpen(true)}
        >
          新建项目
        </Button>
      </Box>

      {/* 搜索和过滤栏 */}
      <Paper sx={{ p: 2, mb: 3 }}>
        <Grid container spacing={2} alignItems="center">
          <Grid item xs={12} md={4}>
            <TextField
              fullWidth
              placeholder="搜索项目..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <Search />
                  </InputAdornment>
                ),
              }}
            />
          </Grid>
          <Grid item xs={12} md={2}>
            <FormControl fullWidth>
              <InputLabel>语言</InputLabel>
              <Select
                value={filterLanguage}
                label="语言"
                onChange={(e) => setFilterLanguage(e.target.value)}
              >
                <MenuItem value="all">全部</MenuItem>
                <MenuItem value="verilog">Verilog</MenuItem>
                <MenuItem value="vhdl">VHDL</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} md={2}>
            <FormControl fullWidth>
              <InputLabel>可见性</InputLabel>
              <Select
                value={filterVisibility}
                label="可见性"
                onChange={(e) => setFilterVisibility(e.target.value)}
              >
                <MenuItem value="all">全部</MenuItem>
                <MenuItem value="private">私有</MenuItem>
                <MenuItem value="public">公开</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} md={2}>
            <FormControl fullWidth>
              <InputLabel>排序</InputLabel>
              <Select
                value={sortBy}
                label="排序"
                onChange={(e) => setSortBy(e.target.value)}
              >
                <MenuItem value="updated_at">最近更新</MenuItem>
                <MenuItem value="created_at">创建时间</MenuItem>
                <MenuItem value="name">名称</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} md={2}>
            <FormControl fullWidth>
              <InputLabel>顺序</InputLabel>
              <Select
                value={sortOrder}
                label="顺序"
                onChange={(e) => setSortOrder(e.target.value)}
              >
                <MenuItem value="desc">降序</MenuItem>
                <MenuItem value="asc">升序</MenuItem>
              </Select>
            </FormControl>
          </Grid>
        </Grid>
      </Paper>

      {/* 错误提示 */}
      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      {/* 项目网格 */}
      <Grid container spacing={3}>
        {projects.map((project) => (
          <Grid item xs={12} sm={6} md={4} key={project.id}>
            <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
              <CardContent sx={{ flexGrow: 1 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center' }}>
                    <Avatar sx={{ bgcolor: 'primary.main', mr: 1, width: 32, height: 32 }}>
                      <Folder />
                    </Avatar>
                    <Box>
                      <Typography variant="h6" component="div" noWrap>
                        {project.name}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {formatDate(project.updated_at)}
                      </Typography>
                    </Box>
                  </Box>
                  <IconButton
                    size="small"
                    onClick={(e) => handleMenuClick(e, project)}
                  >
                    <MoreVert />
                  </IconButton>
                </Box>
                
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2, minHeight: 40 }}>
                  {project.description || '无描述'}
                </Typography>
                
                <Box sx={{ display: 'flex', gap: 1, mb: 2 }}>
                  <Chip
                    label={project.language}
                    size="small"
                    color={getLanguageColor(project.language)}
                  />
                  <Chip
                    icon={project.visibility === 'public' ? <Public /> : <Lock />}
                    label={project.visibility === 'public' ? '公开' : '私有'}
                    size="small"
                    variant="outlined"
                  />
                </Box>
                
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Schedule sx={{ fontSize: 16, color: 'text.secondary' }} />
                  <Typography variant="caption" color="text.secondary">
                    更新于 {formatDate(project.updated_at)}
                  </Typography>
                </Box>
              </CardContent>
              
              <CardActions>
                <Button
                  size="small"
                  startIcon={<Code />}
                  onClick={() => navigate(`/editor/${project.id}`)}
                >
                  编辑
                </Button>
                <Button
                  size="small"
                  startIcon={<Visibility />}
                  onClick={() => navigate(`/projects/${project.id}`)}
                >
                  查看
                </Button>
              </CardActions>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* 分页 */}
      {pagination && pagination.totalPages > 1 && (
        <Box sx={{ display: 'flex', justifyContent: 'center', mt: 4 }}>
          <Pagination
            count={pagination.totalPages}
            page={page}
            onChange={(event, value) => setPage(value)}
            color="primary"
          />
        </Box>
      )}

      {/* 空状态 */}
      {!loading && projects.length === 0 && (
        <Box sx={{ textAlign: 'center', py: 8 }}>
          <Folder sx={{ fontSize: 64, color: 'text.secondary', mb: 2 }} />
          <Typography variant="h6" color="text.secondary" gutterBottom>
            {searchTerm ? '未找到匹配的项目' : '还没有项目'}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
            {searchTerm ? '尝试调整搜索条件' : '创建您的第一个项目开始编程之旅'}
          </Typography>
          <Button
            variant="contained"
            startIcon={<Add />}
            onClick={() => setCreateDialogOpen(true)}
          >
            新建项目
          </Button>
        </Box>
      )}

      {/* 浮动操作按钮 */}
      <Fab
        color="primary"
        aria-label="add"
        sx={{ position: 'fixed', bottom: 16, right: 16 }}
        onClick={() => setCreateDialogOpen(true)}
      >
        <Add />
      </Fab>

      {/* 项目菜单 */}
      <Menu
        anchorEl={menuAnchor}
        open={Boolean(menuAnchor)}
        onClose={handleMenuClose}
      >
        <MenuItem onClick={handleEditProject}>
          <ListItemIcon>
            <Edit fontSize="small" />
          </ListItemIcon>
          <ListItemText>编辑</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => handleCloneProject(selectedProject)}>
          <ListItemIcon>
            <FileCopy fontSize="small" />
          </ListItemIcon>
          <ListItemText>克隆</ListItemText>
        </MenuItem>
        <MenuItem onClick={handleShareProject}>
          <ListItemIcon>
            <Share fontSize="small" />
          </ListItemIcon>
          <ListItemText>分享</ListItemText>
        </MenuItem>
        <Divider />
        <MenuItem onClick={() => setDeleteDialogOpen(true)} sx={{ color: 'error.main' }}>
          <ListItemIcon>
            <Delete fontSize="small" color="error" />
          </ListItemIcon>
          <ListItemText>删除</ListItemText>
        </MenuItem>
      </Menu>

      {/* 创建项目对话框 */}
      <Dialog open={createDialogOpen} onClose={() => setCreateDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>新建项目</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            margin="dense"
            label="项目名称"
            fullWidth
            variant="outlined"
            value={newProject.name}
            onChange={(e) => setNewProject({ ...newProject, name: e.target.value })}
            sx={{ mb: 2 }}
          />
          <TextField
            margin="dense"
            label="项目描述"
            fullWidth
            multiline
            rows={3}
            variant="outlined"
            value={newProject.description}
            onChange={(e) => setNewProject({ ...newProject, description: e.target.value })}
            sx={{ mb: 2 }}
          />
          <FormControl fullWidth sx={{ mb: 2 }}>
            <InputLabel>编程语言</InputLabel>
            <Select
              value={newProject.language}
              label="编程语言"
              onChange={(e) => setNewProject({ ...newProject, language: e.target.value })}
            >
              <MenuItem value="verilog">Verilog</MenuItem>
              <MenuItem value="vhdl">VHDL</MenuItem>
            </Select>
          </FormControl>
          <FormControl fullWidth sx={{ mb: 2 }}>
            <InputLabel>可见性</InputLabel>
            <Select
              value={newProject.visibility}
              label="可见性"
              onChange={(e) => setNewProject({ ...newProject, visibility: e.target.value })}
            >
              <MenuItem value="private">私有</MenuItem>
              <MenuItem value="public">公开</MenuItem>
            </Select>
          </FormControl>
          <FormControl fullWidth>
            <InputLabel>项目模板</InputLabel>
            <Select
              value={newProject.template}
              label="项目模板"
              onChange={(e) => setNewProject({ ...newProject, template: e.target.value })}
            >
              {templates.map((template) => (
                <MenuItem key={template.value} value={template.value}>
                  {template.label}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateDialogOpen(false)}>取消</Button>
          <Button onClick={handleCreateProject} variant="contained" disabled={!newProject.name}>
            创建
          </Button>
        </DialogActions>
      </Dialog>

      {/* 删除确认对话框 */}
      <Dialog open={deleteDialogOpen} onClose={() => setDeleteDialogOpen(false)}>
        <DialogTitle>确认删除</DialogTitle>
        <DialogContent>
          <Typography>
            确定要删除项目 "{selectedProject?.name}" 吗？此操作不可撤销。
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialogOpen(false)}>取消</Button>
          <Button onClick={handleDeleteProject} color="error" variant="contained">
            删除
          </Button>
        </DialogActions>
      </Dialog>

      {/* 分享对话框 */}
      <Dialog open={shareDialogOpen} onClose={() => setShareDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>分享项目</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            分享链接，其他用户可以查看您的项目
          </Typography>
          <TextField
            fullWidth
            label="分享链接"
            value={selectedProject ? `${window.location.origin}/projects/${selectedProject.id}` : ''}
            InputProps={{
              readOnly: true,
            }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setShareDialogOpen(false)}>关闭</Button>
          <Button
            onClick={() => {
              navigator.clipboard.writeText(`${window.location.origin}/projects/${selectedProject.id}`);
              showSuccess('链接已复制到剪贴板');
            }}
            variant="contained"
          >
            复制链接
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
};

export default ProjectManagement;