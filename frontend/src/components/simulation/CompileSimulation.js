import React, { useState, useEffect, useRef } from 'react';
import {
  Container,
  Paper,
  Box,
  Typography,
  Button,
  IconButton,
  Card,
  CardContent,
  CardActions,
  Grid,
  Tabs,
  Tab,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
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
  Collapse,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Switch,
  FormControlLabel,
  Stepper,
  Step,
  StepLabel,
  StepContent
} from '@mui/material';
import {
  PlayArrow,
  Stop,
  Build,
  Memory,
  Timeline,
  Settings,
  Refresh,
  Download,
  Upload,
  Clear,
  Error,
  Warning,
  CheckCircle,
  Info,
  ExpandMore,
  Folder,
  InsertDriveFile,
  Code,
  BugReport,
  Speed,
  Storage,
  Visibility,
  VisibilityOff,
  Launch,
  History
} from '@mui/icons-material';
import { useProject } from '../../contexts/ProjectContext';
import { useAuth } from '../../contexts/AuthContext';
import { useNotification } from '../../contexts/NotificationContext';
import { apiMethods } from '../../services/api';
import { useNavigate } from 'react-router-dom';

// 代码高亮组件
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';

const CompileSimulation = () => {
  const [activeTab, setActiveTab] = useState(0);
  const [compileStatus, setCompileStatus] = useState('idle'); // idle, compiling, success, error
  const [simulationStatus, setSimulationStatus] = useState('idle'); // idle, running, success, error
  const [compileOutput, setCompileOutput] = useState('');
  const [simulationOutput, setSimulationOutput] = useState('');
  const [compileErrors, setCompileErrors] = useState([]);
  const [simulationResults, setSimulationResults] = useState(null);
  const [compileSettings, setCompileSettings] = useState({
    target: 'simulation',
    optimization: 'none',
    warnings: true,
    debug: true,
    language: 'verilog'
  });
  const [simulationSettings, setSimulationSettings] = useState({
    duration: '1000ns',
    timeUnit: 'ns',
    resolution: 'ps',
    testbench: '',
    generateVcd: true,
    maxEvents: 10000
  });
  const [projectFiles, setProjectFiles] = useState([]);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [testbenches, setTestbenches] = useState([]);
  const [compileHistory, setCompileHistory] = useState([]);
  const [simulationHistory, setSimulationHistory] = useState([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [outputExpanded, setOutputExpanded] = useState(true);
  const [activeStep, setActiveStep] = useState(0);
  
  const outputRef = useRef(null);
  const navigate = useNavigate();
  
  const { currentProject, files } = useProject();
  const { user } = useAuth();
  const { showSuccess, showError, showWarning, showInfo } = useNotification();

  useEffect(() => {
    if (currentProject) {
      loadProjectFiles();
      loadCompileHistory();
      loadSimulationHistory();
    }
  }, [currentProject]);

  useEffect(() => {
    if (outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [compileOutput, simulationOutput]);

  const loadProjectFiles = async () => {
    try {
      if (files && files.length > 0) {
        setProjectFiles(files);
        
        // 自动选择源文件
        const sourceFiles = files.filter(file => 
          file.name.endsWith('.v') || 
          file.name.endsWith('.vhd') || 
          file.name.endsWith('.vhdl') ||
          file.name.endsWith('.sv')
        );
        setSelectedFiles(sourceFiles.map(f => f.id));
        
        // 查找测试台文件
        const testbenchFiles = files.filter(file => 
          (file.name.includes('tb_') || 
           file.name.includes('test') || 
           file.folder === 'testbench') &&
          (file.name.endsWith('.v') || 
           file.name.endsWith('.vhd') || 
           file.name.endsWith('.vhdl') ||
           file.name.endsWith('.sv'))
        );
        setTestbenches(testbenchFiles);
        
        if (testbenchFiles.length > 0) {
          setSimulationSettings(prev => ({
            ...prev,
            testbench: testbenchFiles[0].id
          }));
        }
        
        // 检测语言
        if (sourceFiles.length > 0) {
          const firstFile = sourceFiles[0];
          const language = firstFile.name.endsWith('.vhd') || firstFile.name.endsWith('.vhdl') 
            ? 'vhdl' : 'verilog';
          setCompileSettings(prev => ({ ...prev, language }));
        }
      }
    } catch (error) {
      showError('加载项目文件失败');
    }
  };

  const loadCompileHistory = async () => {
    try {
      const response = await apiMethods.compile.getHistory(currentProject.id);
      setCompileHistory(response.data.history || []);
    } catch (error) {
      console.error('Failed to load compile history:', error);
    }
  };

  const loadSimulationHistory = async () => {
    try {
      const response = await apiMethods.simulate.getHistory(currentProject.id);
      setSimulationHistory(response.data.history || []);
    } catch (error) {
      console.error('Failed to load simulation history:', error);
    }
  };

  const startCompile = async () => {
    if (!currentProject || selectedFiles.length === 0) {
      showWarning('请选择要编译的文件');
      return;
    }

    setCompileStatus('compiling');
    setCompileOutput('');
    setCompileErrors([]);
    setActiveStep(0);

    try {
      const response = await apiMethods.compile.start({
        projectId: currentProject.id,
        files: selectedFiles,
        settings: compileSettings
      });

      // 轮询编译状态
      const jobId = response.data.jobId;
      pollCompileStatus(jobId);
      
    } catch (error) {
      setCompileStatus('error');
      setCompileOutput(error.response?.data?.message || '编译启动失败');
      showError('编译失败');
    }
  };

  const pollCompileStatus = async (jobId) => {
    try {
      const response = await apiMethods.compile.getStatus(jobId);
      const { status, output, errors, progress } = response.data;
      
      setCompileOutput(output || '');
      setCompileErrors(errors || []);
      
      if (status === 'completed') {
        setCompileStatus('success');
        setActiveStep(1);
        showSuccess('编译完成');
        loadCompileHistory();
      } else if (status === 'failed') {
        setCompileStatus('error');
        showError('编译失败');
      } else if (status === 'running') {
        // 继续轮询
        setTimeout(() => pollCompileStatus(jobId), 1000);
      }
    } catch (error) {
      setCompileStatus('error');
      showError('获取编译状态失败');
    }
  };

  const startSimulation = async () => {
    if (!currentProject || !simulationSettings.testbench) {
      showWarning('请选择测试台文件');
      return;
    }

    if (compileStatus !== 'success') {
      showWarning('请先成功编译项目');
      return;
    }

    setSimulationStatus('running');
    setSimulationOutput('');
    setSimulationResults(null);
    setActiveStep(1);

    try {
      const response = await apiMethods.simulate.start({
        projectId: currentProject.id,
        testbench: simulationSettings.testbench,
        settings: simulationSettings
      });

      // 轮询仿真状态
      const jobId = response.data.jobId;
      pollSimulationStatus(jobId);
      
    } catch (error) {
      setSimulationStatus('error');
      setSimulationOutput(error.response?.data?.message || '仿真启动失败');
      showError('仿真失败');
    }
  };

  const pollSimulationStatus = async (jobId) => {
    try {
      const response = await apiMethods.simulate.getStatus(jobId);
      const { status, output, results, waveformFile } = response.data;
      
      setSimulationOutput(output || '');
      
      if (status === 'completed') {
        setSimulationStatus('success');
        setSimulationResults({
          ...results,
          waveformFile
        });
        setActiveStep(2);
        showSuccess('仿真完成');
        loadSimulationHistory();
      } else if (status === 'failed') {
        setSimulationStatus('error');
        showError('仿真失败');
      } else if (status === 'running') {
        // 继续轮询
        setTimeout(() => pollSimulationStatus(jobId), 1000);
      }
    } catch (error) {
      setSimulationStatus('error');
      showError('获取仿真状态失败');
    }
  };

  const stopSimulation = async () => {
    try {
      await apiMethods.simulate.stop(currentProject.id);
      setSimulationStatus('idle');
      showInfo('仿真已停止');
    } catch (error) {
      showError('停止仿真失败');
    }
  };

  const openWaveformViewer = () => {
    if (simulationResults?.waveformFile) {
      navigate('/waveform', { 
        state: { 
          waveformFile: simulationResults.waveformFile,
          projectId: currentProject.id 
        }
      });
    }
  };

  const downloadResults = async () => {
    try {
      const response = await apiMethods.simulate.downloadResults(currentProject.id);
      
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `simulation_results_${Date.now()}.zip`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      
      showSuccess('仿真结果已下载');
    } catch (error) {
      showError('下载失败');
    }
  };

  const clearOutput = () => {
    setCompileOutput('');
    setSimulationOutput('');
    setCompileErrors([]);
    setSimulationResults(null);
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'success':
        return <CheckCircle color="success" />;
      case 'error':
        return <Error color="error" />;
      case 'compiling':
      case 'running':
        return <LinearProgress sx={{ width: 20 }} />;
      default:
        return <Info color="disabled" />;
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'success':
        return 'success';
      case 'error':
        return 'error';
      case 'compiling':
      case 'running':
        return 'warning';
      default:
        return 'default';
    }
  };

  const renderFileTree = (files, level = 0) => {
    const folders = {};
    const fileItems = [];
    
    files.forEach(file => {
      if (file.folder) {
        if (!folders[file.folder]) {
          folders[file.folder] = [];
        }
        folders[file.folder].push(file);
      } else {
        fileItems.push(file);
      }
    });
    
    return (
      <>
        {Object.entries(folders).map(([folderName, folderFiles]) => (
          <Box key={folderName} sx={{ ml: level * 2 }}>
            <ListItem>
              <ListItemIcon>
                <Folder />
              </ListItemIcon>
              <ListItemText primary={folderName} />
            </ListItem>
            {renderFileTree(folderFiles, level + 1)}
          </Box>
        ))}
        {fileItems.map(file => (
          <ListItem 
            key={file.id} 
            sx={{ ml: level * 2 }}
            button
            selected={selectedFiles.includes(file.id)}
            onClick={() => {
              setSelectedFiles(prev => 
                prev.includes(file.id)
                  ? prev.filter(id => id !== file.id)
                  : [...prev, file.id]
              );
            }}
          >
            <ListItemIcon>
              <InsertDriveFile />
            </ListItemIcon>
            <ListItemText 
              primary={file.name}
              secondary={`${file.size || 0} bytes`}
            />
          </ListItem>
        ))}
      </>
    );
  };

  const steps = [
    {
      label: '编译',
      description: '编译源代码文件',
      status: compileStatus
    },
    {
      label: '仿真',
      description: '运行仿真测试',
      status: simulationStatus
    },
    {
      label: '结果',
      description: '查看仿真结果',
      status: simulationResults ? 'success' : 'idle'
    }
  ];

  if (!currentProject) {
    return (
      <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
        <Alert severity="warning">
          请先选择一个项目进行编译和仿真。
        </Alert>
      </Container>
    );
  }

  return (
    <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
      {/* 页面标题 */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">
          编译与仿真
        </Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Tooltip title="历史记录">
            <IconButton onClick={() => setHistoryOpen(true)}>
              <History />
            </IconButton>
          </Tooltip>
          <Tooltip title="设置">
            <IconButton onClick={() => setSettingsOpen(true)}>
              <Settings />
            </IconButton>
          </Tooltip>
          <Tooltip title="清空输出">
            <IconButton onClick={clearOutput}>
              <Clear />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>

      {/* 项目信息 */}
      <Alert severity="info" sx={{ mb: 3 }}>
        当前项目: <strong>{currentProject.name}</strong> ({currentProject.language})
      </Alert>

      <Grid container spacing={3}>
        {/* 左侧控制面板 */}
        <Grid item xs={12} md={4}>
          {/* 流程步骤 */}
          <Paper sx={{ p: 2, mb: 2 }}>
            <Typography variant="h6" gutterBottom>
              流程步骤
            </Typography>
            <Stepper activeStep={activeStep} orientation="vertical">
              {steps.map((step, index) => (
                <Step key={step.label}>
                  <StepLabel
                    icon={getStatusIcon(step.status)}
                    error={step.status === 'error'}
                  >
                    {step.label}
                  </StepLabel>
                  <StepContent>
                    <Typography variant="body2" color="text.secondary">
                      {step.description}
                    </Typography>
                  </StepContent>
                </Step>
              ))}
            </Stepper>
          </Paper>

          {/* 快速操作 */}
          <Paper sx={{ p: 2, mb: 2 }}>
            <Typography variant="h6" gutterBottom>
              快速操作
            </Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              <Button
                variant="contained"
                startIcon={<Build />}
                onClick={startCompile}
                disabled={compileStatus === 'compiling' || selectedFiles.length === 0}
                fullWidth
              >
                {compileStatus === 'compiling' ? '编译中...' : '开始编译'}
              </Button>
              
              <Button
                variant="contained"
                color="secondary"
                startIcon={<PlayArrow />}
                onClick={startSimulation}
                disabled={
                  simulationStatus === 'running' || 
                  compileStatus !== 'success' || 
                  !simulationSettings.testbench
                }
                fullWidth
              >
                {simulationStatus === 'running' ? '仿真中...' : '开始仿真'}
              </Button>
              
              {simulationStatus === 'running' && (
                <Button
                  variant="outlined"
                  color="error"
                  startIcon={<Stop />}
                  onClick={stopSimulation}
                  fullWidth
                >
                  停止仿真
                </Button>
              )}
              
              {simulationResults?.waveformFile && (
                <Button
                  variant="outlined"
                  startIcon={<Timeline />}
                  onClick={openWaveformViewer}
                  fullWidth
                >
                  查看波形
                </Button>
              )}
            </Box>
          </Paper>

          {/* 文件选择 */}
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>
              源文件选择
            </Typography>
            <Typography variant="body2" color="text.secondary" gutterBottom>
              已选择 {selectedFiles.length} 个文件
            </Typography>
            <List dense sx={{ maxHeight: 200, overflow: 'auto' }}>
              {renderFileTree(projectFiles)}
            </List>
          </Paper>
        </Grid>

        {/* 右侧输出区域 */}
        <Grid item xs={12} md={8}>
          <Paper sx={{ height: '70vh', display: 'flex', flexDirection: 'column' }}>
            {/* 标签页 */}
            <Tabs value={activeTab} onChange={(e, newValue) => setActiveTab(newValue)}>
              <Tab 
                label={(
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    编译输出
                    <Chip 
                      size="small" 
                      label={compileStatus} 
                      color={getStatusColor(compileStatus)}
                    />
                  </Box>
                )} 
              />
              <Tab 
                label={(
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    仿真输出
                    <Chip 
                      size="small" 
                      label={simulationStatus} 
                      color={getStatusColor(simulationStatus)}
                    />
                  </Box>
                )} 
              />
              <Tab label="错误信息" />
              <Tab label="仿真结果" />
            </Tabs>

            {/* 编译输出 */}
            {activeTab === 0 && (
              <Box sx={{ flexGrow: 1, p: 2, overflow: 'auto', bgcolor: '#1e1e1e', color: '#fff' }}>
                <pre ref={outputRef} style={{ margin: 0, fontFamily: 'monospace', fontSize: '12px' }}>
                  {compileOutput || '等待编译...'}
                </pre>
                {compileStatus === 'compiling' && (
                  <LinearProgress sx={{ mt: 2 }} />
                )}
              </Box>
            )}

            {/* 仿真输出 */}
            {activeTab === 1 && (
              <Box sx={{ flexGrow: 1, p: 2, overflow: 'auto', bgcolor: '#1e1e1e', color: '#fff' }}>
                <pre ref={outputRef} style={{ margin: 0, fontFamily: 'monospace', fontSize: '12px' }}>
                  {simulationOutput || '等待仿真...'}
                </pre>
                {simulationStatus === 'running' && (
                  <LinearProgress sx={{ mt: 2 }} />
                )}
              </Box>
            )}

            {/* 错误信息 */}
            {activeTab === 2 && (
              <Box sx={{ flexGrow: 1, p: 2, overflow: 'auto' }}>
                {compileErrors.length === 0 ? (
                  <Typography color="text.secondary">无错误信息</Typography>
                ) : (
                  <List>
                    {compileErrors.map((error, index) => (
                      <ListItem key={index}>
                        <ListItemIcon>
                          <Error color="error" />
                        </ListItemIcon>
                        <ListItemText
                          primary={error.message}
                          secondary={`${error.file}:${error.line}:${error.column}`}
                        />
                      </ListItem>
                    ))}
                  </List>
                )}
              </Box>
            )}

            {/* 仿真结果 */}
            {activeTab === 3 && (
              <Box sx={{ flexGrow: 1, p: 2, overflow: 'auto' }}>
                {!simulationResults ? (
                  <Typography color="text.secondary">无仿真结果</Typography>
                ) : (
                  <Box>
                    <Grid container spacing={2} sx={{ mb: 2 }}>
                      <Grid item xs={6}>
                        <Card>
                          <CardContent>
                            <Typography variant="h6">仿真时间</Typography>
                            <Typography variant="h4">{simulationResults.duration}</Typography>
                          </CardContent>
                        </Card>
                      </Grid>
                      <Grid item xs={6}>
                        <Card>
                          <CardContent>
                            <Typography variant="h6">事件数量</Typography>
                            <Typography variant="h4">{simulationResults.events}</Typography>
                          </CardContent>
                        </Card>
                      </Grid>
                    </Grid>
                    
                    <Box sx={{ display: 'flex', gap: 1, mb: 2 }}>
                      <Button
                        variant="contained"
                        startIcon={<Timeline />}
                        onClick={openWaveformViewer}
                        disabled={!simulationResults.waveformFile}
                      >
                        查看波形
                      </Button>
                      <Button
                        variant="outlined"
                        startIcon={<Download />}
                        onClick={downloadResults}
                      >
                        下载结果
                      </Button>
                    </Box>
                    
                    {simulationResults.summary && (
                      <Paper sx={{ p: 2 }}>
                        <Typography variant="h6" gutterBottom>仿真摘要</Typography>
                        <Typography variant="body2" component="pre">
                          {simulationResults.summary}
                        </Typography>
                      </Paper>
                    )}
                  </Box>
                )}
              </Box>
            )}
          </Paper>
        </Grid>
      </Grid>

      {/* 设置对话框 */}
      <Dialog open={settingsOpen} onClose={() => setSettingsOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>编译与仿真设置</DialogTitle>
        <DialogContent>
          <Tabs value={0}>
            <Tab label="编译设置" />
            <Tab label="仿真设置" />
          </Tabs>
          
          <Box sx={{ mt: 2 }}>
            {/* 编译设置 */}
            <Grid container spacing={2}>
              <Grid item xs={6}>
                <FormControl fullWidth>
                  <InputLabel>编译目标</InputLabel>
                  <Select
                    value={compileSettings.target}
                    label="编译目标"
                    onChange={(e) => setCompileSettings(prev => ({ ...prev, target: e.target.value }))}
                  >
                    <MenuItem value="simulation">仿真</MenuItem>
                    <MenuItem value="synthesis">综合</MenuItem>
                    <MenuItem value="implementation">实现</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={6}>
                <FormControl fullWidth>
                  <InputLabel>优化级别</InputLabel>
                  <Select
                    value={compileSettings.optimization}
                    label="优化级别"
                    onChange={(e) => setCompileSettings(prev => ({ ...prev, optimization: e.target.value }))}
                  >
                    <MenuItem value="none">无优化</MenuItem>
                    <MenuItem value="basic">基本优化</MenuItem>
                    <MenuItem value="aggressive">激进优化</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12}>
                <FormControlLabel
                  control={
                    <Switch
                      checked={compileSettings.warnings}
                      onChange={(e) => setCompileSettings(prev => ({ ...prev, warnings: e.target.checked }))}
                    />
                  }
                  label="显示警告"
                />
                <FormControlLabel
                  control={
                    <Switch
                      checked={compileSettings.debug}
                      onChange={(e) => setCompileSettings(prev => ({ ...prev, debug: e.target.checked }))}
                    />
                  }
                  label="调试信息"
                />
              </Grid>
            </Grid>
            
            <Divider sx={{ my: 2 }} />
            
            {/* 仿真设置 */}
            <Grid container spacing={2}>
              <Grid item xs={6}>
                <TextField
                  fullWidth
                  label="仿真时长"
                  value={simulationSettings.duration}
                  onChange={(e) => setSimulationSettings(prev => ({ ...prev, duration: e.target.value }))}
                />
              </Grid>
              <Grid item xs={6}>
                <FormControl fullWidth>
                  <InputLabel>测试台</InputLabel>
                  <Select
                    value={simulationSettings.testbench}
                    label="测试台"
                    onChange={(e) => setSimulationSettings(prev => ({ ...prev, testbench: e.target.value }))}
                  >
                    {testbenches.map(tb => (
                      <MenuItem key={tb.id} value={tb.id}>{tb.name}</MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12}>
                <FormControlLabel
                  control={
                    <Switch
                      checked={simulationSettings.generateVcd}
                      onChange={(e) => setSimulationSettings(prev => ({ ...prev, generateVcd: e.target.checked }))}
                    />
                  }
                  label="生成VCD波形文件"
                />
              </Grid>
            </Grid>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSettingsOpen(false)}>取消</Button>
          <Button variant="contained" onClick={() => setSettingsOpen(false)}>保存</Button>
        </DialogActions>
      </Dialog>

      {/* 历史记录对话框 */}
      <Dialog open={historyOpen} onClose={() => setHistoryOpen(false)} maxWidth="lg" fullWidth>
        <DialogTitle>历史记录</DialogTitle>
        <DialogContent>
          <Tabs value={0}>
            <Tab label={`编译记录 (${compileHistory.length})`} />
            <Tab label={`仿真记录 (${simulationHistory.length})`} />
          </Tabs>
          {/* TODO: 实现历史记录详细视图 */}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setHistoryOpen(false)}>关闭</Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
};

export default CompileSimulation;