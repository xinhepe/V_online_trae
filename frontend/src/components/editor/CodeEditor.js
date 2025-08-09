import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Box,
  Grid,
  Paper,
  Typography,
  IconButton,
  Button,
  Tabs,
  Tab,
  Menu,
  MenuItem,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  FormControl,
  InputLabel,
  Select,
  Chip,
  Tooltip,
  Divider,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  ListItemButton,
  Collapse,
  Alert,
  LinearProgress,
  Snackbar
} from '@mui/material';
import {
  PlayArrow,
  Stop,
  Save,
  FolderOpen,
  Add,
  Close,
  MoreVert,
  Refresh,
  Settings,
  BugReport,
  Timeline,
  SmartToy,
  Transform,
  ExpandLess,
  ExpandMore,
  InsertDriveFile,
  Folder,
  Delete,
  Edit,
  FileCopy
} from '@mui/icons-material';
import { useParams, useNavigate } from 'react-router-dom';
import { useProject } from '../../contexts/ProjectContext';
import { useAuth } from '../../contexts/AuthContext';
import { useNotification } from '../../contexts/NotificationContext';
import { apiMethods } from '../../services/api';

// Monaco Editor (代码编辑器)
import Editor from '@monaco-editor/react';

const CodeEditor = () => {
  const { projectId } = useParams();
  const [currentProject, setCurrentProject] = useState(null);
  const [files, setFiles] = useState([]);
  const [openTabs, setOpenTabs] = useState([]);
  const [activeTab, setActiveTab] = useState(0);
  const [fileTree, setFileTree] = useState([]);
  const [expandedFolders, setExpandedFolders] = useState(new Set(['src', 'testbench']));
  const [editorSettings, setEditorSettings] = useState({
    theme: 'vs-dark',
    fontSize: 14,
    wordWrap: 'on',
    minimap: true,
    autoSave: true
  });
  const [compileStatus, setCompileStatus] = useState('idle'); // idle, compiling, success, error
  const [compileOutput, setCompileOutput] = useState('');
  const [simulationStatus, setSimulationStatus] = useState('idle');
  const [simulationOutput, setSimulationOutput] = useState('');
  const [newFileDialog, setNewFileDialog] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [newFileType, setNewFileType] = useState('verilog');
  const [newFileFolder, setNewFileFolder] = useState('src');
  const [settingsDialog, setSettingsDialog] = useState(false);
  const [contextMenu, setContextMenu] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [unsavedChanges, setUnsavedChanges] = useState(new Set());
  
  const editorRef = useRef(null);
  const autoSaveTimeoutRef = useRef(null);
  
  const { user } = useAuth();
  const { showSuccess, showError, showWarning } = useNotification();
  const navigate = useNavigate();

  useEffect(() => {
    if (projectId) {
      loadProject();
    } else {
      // 如果没有项目ID，创建一个临时项目
      createTempProject();
    }
  }, [projectId]);

  useEffect(() => {
    // 自动保存
    if (editorSettings.autoSave && unsavedChanges.size > 0) {
      autoSaveTimeoutRef.current = setTimeout(() => {
        saveAllFiles();
      }, 2000);
    }
    return () => {
      if (autoSaveTimeoutRef.current) {
        clearTimeout(autoSaveTimeoutRef.current);
      }
    };
  }, [unsavedChanges, editorSettings.autoSave]);

  const loadProject = async () => {
    try {
      const [projectRes, filesRes] = await Promise.all([
        apiMethods.projects.get(projectId),
        apiMethods.files.list(projectId)
      ]);
      
      setCurrentProject(projectRes.data);
      setFiles(filesRes.data);
      buildFileTree(filesRes.data);
      
      // 打开主文件
      const mainFile = filesRes.data.find(f => f.name === 'main.v' || f.name === 'main.vhd') || filesRes.data[0];
      if (mainFile) {
        openFile(mainFile);
      }
    } catch (error) {
      showError('加载项目失败');
      console.error('Failed to load project:', error);
    }
  };

  const createTempProject = () => {
    const tempProject = {
      id: 'temp',
      name: '临时项目',
      language: 'verilog'
    };
    setCurrentProject(tempProject);
    
    const tempFile = {
      id: 'temp-1',
      name: 'main.v',
      content: '// Verilog 代码\nmodule main();\n\nendmodule',
      folder: 'src',
      language: 'verilog'
    };
    setFiles([tempFile]);
    setOpenTabs([tempFile]);
    buildFileTree([tempFile]);
  };

  const buildFileTree = (fileList) => {
    const tree = {
      src: [],
      testbench: []
    };
    
    fileList.forEach(file => {
      const folder = file.folder || 'src';
      if (!tree[folder]) {
        tree[folder] = [];
      }
      tree[folder].push(file);
    });
    
    setFileTree(tree);
  };

  const openFile = async (file) => {
    try {
      // 检查文件是否已经打开
      const existingTab = openTabs.find(tab => tab.id === file.id);
      if (existingTab) {
        const tabIndex = openTabs.indexOf(existingTab);
        setActiveTab(tabIndex);
        return;
      }
      
      // 如果文件没有内容，从服务器加载
      if (!file.content && file.id !== 'temp-1') {
        const response = await apiMethods.files.getContent(file.id);
        file.content = response.data.content;
      }
      
      setOpenTabs(prev => [...prev, file]);
      setActiveTab(openTabs.length);
    } catch (error) {
      showError('打开文件失败');
      console.error('Failed to open file:', error);
    }
  };

  const closeTab = (index) => {
    const file = openTabs[index];
    
    // 检查是否有未保存的更改
    if (unsavedChanges.has(file.id)) {
      if (!window.confirm('文件有未保存的更改，确定要关闭吗？')) {
        return;
      }
    }
    
    const newTabs = openTabs.filter((_, i) => i !== index);
    setOpenTabs(newTabs);
    
    // 调整活动标签
    if (activeTab >= index && activeTab > 0) {
      setActiveTab(activeTab - 1);
    } else if (newTabs.length === 0) {
      setActiveTab(0);
    }
    
    // 移除未保存更改标记
    setUnsavedChanges(prev => {
      const newSet = new Set(prev);
      newSet.delete(file.id);
      return newSet;
    });
  };

  const handleEditorChange = (value) => {
    if (openTabs[activeTab]) {
      const file = openTabs[activeTab];
      file.content = value;
      
      // 标记为未保存
      setUnsavedChanges(prev => new Set(prev).add(file.id));
      
      // 更新标签页
      setOpenTabs([...openTabs]);
    }
  };

  const saveFile = async (file) => {
    try {
      if (file.id.startsWith('temp')) {
        showWarning('临时文件无法保存，请先创建项目');
        return;
      }
      
      await apiMethods.files.update(file.id, {
        content: file.content
      });
      
      // 移除未保存标记
      setUnsavedChanges(prev => {
        const newSet = new Set(prev);
        newSet.delete(file.id);
        return newSet;
      });
      
      showSuccess(`文件 ${file.name} 保存成功`);
    } catch (error) {
      showError('保存文件失败');
      console.error('Failed to save file:', error);
    }
  };

  const saveAllFiles = async () => {
    const unsavedFiles = openTabs.filter(file => unsavedChanges.has(file.id));
    for (const file of unsavedFiles) {
      await saveFile(file);
    }
  };

  const createNewFile = async () => {
    try {
      if (currentProject.id === 'temp') {
        showWarning('请先创建项目');
        return;
      }
      
      const newFile = {
        name: newFileName,
        folder: newFileFolder,
        language: newFileType,
        content: getFileTemplate(newFileType, newFileName)
      };
      
      const response = await apiMethods.files.create(currentProject.id, newFile);
      const createdFile = response.data;
      
      setFiles(prev => [...prev, createdFile]);
      buildFileTree([...files, createdFile]);
      openFile(createdFile);
      
      setNewFileDialog(false);
      setNewFileName('');
      showSuccess('文件创建成功');
    } catch (error) {
      showError('创建文件失败');
      console.error('Failed to create file:', error);
    }
  };

  const getFileTemplate = (type, name) => {
    const moduleName = name.replace(/\.[^/.]+$/, ""); // 移除扩展名
    
    if (type === 'verilog') {
      return `// ${name}\nmodule ${moduleName}();\n\nendmodule`;
    } else if (type === 'vhdl') {
      return `-- ${name}\nlibrary IEEE;\nuse IEEE.STD_LOGIC_1164.ALL;\n\nentity ${moduleName} is\nend ${moduleName};\n\narchitecture Behavioral of ${moduleName} is\nbegin\nend Behavioral;`;
    }
    return '';
  };

  const compileProject = async () => {
    try {
      setCompileStatus('compiling');
      setCompileOutput('正在编译...');
      
      // 先保存所有文件
      await saveAllFiles();
      
      const response = await apiMethods.compile.start(currentProject.id);
      
      if (response.data.success) {
        setCompileStatus('success');
        setCompileOutput(response.data.output || '编译成功');
        showSuccess('编译成功');
      } else {
        setCompileStatus('error');
        setCompileOutput(response.data.output || '编译失败');
        showError('编译失败');
      }
    } catch (error) {
      setCompileStatus('error');
      setCompileOutput(error.response?.data?.message || '编译失败');
      showError('编译失败');
    }
  };

  const runSimulation = async () => {
    try {
      setSimulationStatus('running');
      setSimulationOutput('正在运行仿真...');
      
      const response = await apiMethods.simulate.start(currentProject.id);
      
      if (response.data.success) {
        setSimulationStatus('success');
        setSimulationOutput(response.data.output || '仿真完成');
        showSuccess('仿真完成');
        
        // 如果有波形文件，跳转到波形查看器
        if (response.data.waveformFile) {
          navigate(`/waveform/${response.data.simulationId}`);
        }
      } else {
        setSimulationStatus('error');
        setSimulationOutput(response.data.output || '仿真失败');
        showError('仿真失败');
      }
    } catch (error) {
      setSimulationStatus('error');
      setSimulationOutput(error.response?.data?.message || '仿真失败');
      showError('仿真失败');
    }
  };

  const toggleFolder = (folderName) => {
    setExpandedFolders(prev => {
      const newSet = new Set(prev);
      if (newSet.has(folderName)) {
        newSet.delete(folderName);
      } else {
        newSet.add(folderName);
      }
      return newSet;
    });
  };

  const handleFileContextMenu = (event, file) => {
    event.preventDefault();
    setContextMenu({
      mouseX: event.clientX - 2,
      mouseY: event.clientY - 4,
    });
    setSelectedFile(file);
  };

  const handleContextMenuClose = () => {
    setContextMenu(null);
    setSelectedFile(null);
  };

  const deleteFile = async () => {
    try {
      if (selectedFile.id.startsWith('temp')) {
        showWarning('临时文件无法删除');
        return;
      }
      
      await apiMethods.files.delete(selectedFile.id);
      
      // 从文件列表中移除
      setFiles(prev => prev.filter(f => f.id !== selectedFile.id));
      
      // 关闭相关标签页
      const tabIndex = openTabs.findIndex(tab => tab.id === selectedFile.id);
      if (tabIndex !== -1) {
        closeTab(tabIndex);
      }
      
      // 重建文件树
      buildFileTree(files.filter(f => f.id !== selectedFile.id));
      
      showSuccess('文件删除成功');
    } catch (error) {
      showError('删除文件失败');
    }
    handleContextMenuClose();
  };

  const getCurrentFile = () => {
    return openTabs[activeTab];
  };

  const getLanguageFromFile = (file) => {
    if (!file) return 'plaintext';
    if (file.name.endsWith('.v') || file.name.endsWith('.sv')) return 'verilog';
    if (file.name.endsWith('.vhd') || file.name.endsWith('.vhdl')) return 'vhdl';
    return 'plaintext';
  };

  return (
    <Box sx={{ height: '100vh', display: 'flex', flexDirection: 'column' }}>
      {/* 工具栏 */}
      <Paper sx={{ p: 1, borderRadius: 0 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Typography variant="h6" sx={{ flexGrow: 1 }}>
            {currentProject?.name || '代码编辑器'}
          </Typography>
          
          <Button
            variant="outlined"
            size="small"
            startIcon={<Save />}
            onClick={() => saveFile(getCurrentFile())}
            disabled={!getCurrentFile() || !unsavedChanges.has(getCurrentFile()?.id)}
          >
            保存
          </Button>
          
          <Button
            variant="contained"
            size="small"
            startIcon={<PlayArrow />}
            onClick={compileProject}
            disabled={compileStatus === 'compiling' || !currentProject || currentProject.id === 'temp'}
          >
            编译
          </Button>
          
          <Button
            variant="contained"
            size="small"
            startIcon={<Timeline />}
            onClick={runSimulation}
            disabled={simulationStatus === 'running' || compileStatus !== 'success'}
          >
            仿真
          </Button>
          
          <Divider orientation="vertical" flexItem />
          
          <Tooltip title="AI 助手">
            <IconButton onClick={() => navigate('/ai')}>
              <SmartToy />
            </IconButton>
          </Tooltip>
          
          <Tooltip title="代码转换">
            <IconButton onClick={() => navigate('/convert')}>
              <Transform />
            </IconButton>
          </Tooltip>
          
          <Tooltip title="设置">
            <IconButton onClick={() => setSettingsDialog(true)}>
              <Settings />
            </IconButton>
          </Tooltip>
        </Box>
      </Paper>

      {/* 主要内容区域 */}
      <Box sx={{ flexGrow: 1, display: 'flex' }}>
        {/* 文件树 */}
        <Paper sx={{ width: 250, borderRadius: 0, borderRight: 1, borderColor: 'divider' }}>
          <Box sx={{ p: 1, borderBottom: 1, borderColor: 'divider', display: 'flex', alignItems: 'center' }}>
            <Typography variant="subtitle2" sx={{ flexGrow: 1 }}>文件资源管理器</Typography>
            <Tooltip title="新建文件">
              <IconButton size="small" onClick={() => setNewFileDialog(true)}>
                <Add />
              </IconButton>
            </Tooltip>
            <Tooltip title="刷新">
              <IconButton size="small" onClick={loadProject}>
                <Refresh />
              </IconButton>
            </Tooltip>
          </Box>
          
          <List dense>
            {Object.entries(fileTree).map(([folderName, folderFiles]) => (
              <React.Fragment key={folderName}>
                <ListItemButton onClick={() => toggleFolder(folderName)}>
                  <ListItemIcon>
                    <Folder />
                  </ListItemIcon>
                  <ListItemText primary={folderName} />
                  {expandedFolders.has(folderName) ? <ExpandLess /> : <ExpandMore />}
                </ListItemButton>
                
                <Collapse in={expandedFolders.has(folderName)} timeout="auto" unmountOnExit>
                  <List component="div" disablePadding>
                    {folderFiles.map((file) => (
                      <ListItemButton
                        key={file.id}
                        sx={{ pl: 4 }}
                        onClick={() => openFile(file)}
                        onContextMenu={(e) => handleFileContextMenu(e, file)}
                      >
                        <ListItemIcon>
                          <InsertDriveFile />
                        </ListItemIcon>
                        <ListItemText 
                          primary={
                            <Box sx={{ display: 'flex', alignItems: 'center' }}>
                              {file.name}
                              {unsavedChanges.has(file.id) && (
                                <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: 'warning.main', ml: 1 }} />
                              )}
                            </Box>
                          }
                        />
                      </ListItemButton>
                    ))}
                  </List>
                </Collapse>
              </React.Fragment>
            ))}
          </List>
        </Paper>

        {/* 编辑器区域 */}
        <Box sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column' }}>
          {/* 标签页 */}
          {openTabs.length > 0 && (
            <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
              <Tabs
                value={activeTab}
                onChange={(e, newValue) => setActiveTab(newValue)}
                variant="scrollable"
                scrollButtons="auto"
              >
                {openTabs.map((file, index) => (
                  <Tab
                    key={file.id}
                    label={
                      <Box sx={{ display: 'flex', alignItems: 'center' }}>
                        {file.name}
                        {unsavedChanges.has(file.id) && (
                          <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: 'warning.main', ml: 1 }} />
                        )}
                        <IconButton
                          size="small"
                          onClick={(e) => {
                            e.stopPropagation();
                            closeTab(index);
                          }}
                          sx={{ ml: 1, p: 0.25 }}
                        >
                          <Close fontSize="small" />
                        </IconButton>
                      </Box>
                    }
                  />
                ))}
              </Tabs>
            </Box>
          )}

          {/* 编辑器 */}
          <Box sx={{ flexGrow: 1 }}>
            {openTabs.length > 0 ? (
              <Editor
                height="100%"
                language={getLanguageFromFile(openTabs[activeTab])}
                value={openTabs[activeTab]?.content || ''}
                onChange={handleEditorChange}
                theme={editorSettings.theme}
                options={{
                  fontSize: editorSettings.fontSize,
                  wordWrap: editorSettings.wordWrap,
                  minimap: { enabled: editorSettings.minimap },
                  automaticLayout: true,
                  scrollBeyondLastLine: false,
                  renderWhitespace: 'selection',
                  rulers: [80, 120]
                }}
                onMount={(editor) => {
                  editorRef.current = editor;
                }}
              />
            ) : (
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                <Typography color="text.secondary">
                  选择一个文件开始编辑
                </Typography>
              </Box>
            )}
          </Box>
        </Box>

        {/* 输出面板 */}
        <Paper sx={{ width: 300, borderRadius: 0, borderLeft: 1, borderColor: 'divider' }}>
          <Tabs value={0}>
            <Tab label="编译输出" />
            <Tab label="仿真输出" />
          </Tabs>
          
          <Box sx={{ p: 2, height: 200, overflow: 'auto' }}>
            {compileStatus === 'compiling' && <LinearProgress sx={{ mb: 1 }} />}
            <Typography variant="body2" component="pre" sx={{ whiteSpace: 'pre-wrap', fontFamily: 'monospace' }}>
              {compileOutput || '暂无输出'}
            </Typography>
          </Box>
          
          <Divider />
          
          <Box sx={{ p: 2, height: 200, overflow: 'auto' }}>
            {simulationStatus === 'running' && <LinearProgress sx={{ mb: 1 }} />}
            <Typography variant="body2" component="pre" sx={{ whiteSpace: 'pre-wrap', fontFamily: 'monospace' }}>
              {simulationOutput || '暂无输出'}
            </Typography>
          </Box>
        </Paper>
      </Box>

      {/* 新建文件对话框 */}
      <Dialog open={newFileDialog} onClose={() => setNewFileDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>新建文件</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            margin="dense"
            label="文件名"
            fullWidth
            variant="outlined"
            value={newFileName}
            onChange={(e) => setNewFileName(e.target.value)}
            sx={{ mb: 2 }}
          />
          <FormControl fullWidth sx={{ mb: 2 }}>
            <InputLabel>文件类型</InputLabel>
            <Select
              value={newFileType}
              label="文件类型"
              onChange={(e) => setNewFileType(e.target.value)}
            >
              <MenuItem value="verilog">Verilog (.v)</MenuItem>
              <MenuItem value="vhdl">VHDL (.vhd)</MenuItem>
            </Select>
          </FormControl>
          <FormControl fullWidth>
            <InputLabel>所属文件夹</InputLabel>
            <Select
              value={newFileFolder}
              label="所属文件夹"
              onChange={(e) => setNewFileFolder(e.target.value)}
            >
              <MenuItem value="src">src</MenuItem>
              <MenuItem value="testbench">testbench</MenuItem>
            </Select>
          </FormControl>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setNewFileDialog(false)}>取消</Button>
          <Button onClick={createNewFile} variant="contained" disabled={!newFileName}>
            创建
          </Button>
        </DialogActions>
      </Dialog>

      {/* 设置对话框 */}
      <Dialog open={settingsDialog} onClose={() => setSettingsDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>编辑器设置</DialogTitle>
        <DialogContent>
          <FormControl fullWidth sx={{ mb: 2 }}>
            <InputLabel>主题</InputLabel>
            <Select
              value={editorSettings.theme}
              label="主题"
              onChange={(e) => setEditorSettings({ ...editorSettings, theme: e.target.value })}
            >
              <MenuItem value="vs-light">浅色</MenuItem>
              <MenuItem value="vs-dark">深色</MenuItem>
              <MenuItem value="hc-black">高对比度</MenuItem>
            </Select>
          </FormControl>
          <TextField
            fullWidth
            label="字体大小"
            type="number"
            value={editorSettings.fontSize}
            onChange={(e) => setEditorSettings({ ...editorSettings, fontSize: parseInt(e.target.value) })}
            sx={{ mb: 2 }}
          />
          <FormControl fullWidth sx={{ mb: 2 }}>
            <InputLabel>自动换行</InputLabel>
            <Select
              value={editorSettings.wordWrap}
              label="自动换行"
              onChange={(e) => setEditorSettings({ ...editorSettings, wordWrap: e.target.value })}
            >
              <MenuItem value="off">关闭</MenuItem>
              <MenuItem value="on">开启</MenuItem>
              <MenuItem value="wordWrapColumn">按列换行</MenuItem>
            </Select>
          </FormControl>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSettingsDialog(false)}>关闭</Button>
        </DialogActions>
      </Dialog>

      {/* 文件右键菜单 */}
      <Menu
        open={contextMenu !== null}
        onClose={handleContextMenuClose}
        anchorReference="anchorPosition"
        anchorPosition={
          contextMenu !== null
            ? { top: contextMenu.mouseY, left: contextMenu.mouseX }
            : undefined
        }
      >
        <MenuItem onClick={() => { openFile(selectedFile); handleContextMenuClose(); }}>
          <ListItemIcon>
            <Edit fontSize="small" />
          </ListItemIcon>
          <ListItemText>打开</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => { /* TODO: 重命名文件 */ handleContextMenuClose(); }}>
          <ListItemIcon>
            <Edit fontSize="small" />
          </ListItemIcon>
          <ListItemText>重命名</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => { /* TODO: 复制文件 */ handleContextMenuClose(); }}>
          <ListItemIcon>
            <FileCopy fontSize="small" />
          </ListItemIcon>
          <ListItemText>复制</ListItemText>
        </MenuItem>
        <Divider />
        <MenuItem onClick={deleteFile} sx={{ color: 'error.main' }}>
          <ListItemIcon>
            <Delete fontSize="small" color="error" />
          </ListItemIcon>
          <ListItemText>删除</ListItemText>
        </MenuItem>
      </Menu>
    </Box>
  );
};

export default CodeEditor;