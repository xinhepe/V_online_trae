import React, { useState, useEffect, useRef } from 'react';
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
  TextField,
  Card,
  CardContent,
  CardActions,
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
  Chip,
  Tooltip,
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
  Menu,
  Stepper,
  Step,
  StepLabel,
  StepContent
} from '@mui/material';
import {
  SwapHoriz,
  Code,
  Download,
  Upload,
  Clear,
  Settings,
  History,
  FileCopy,
  Share,
  Refresh,
  CheckCircle,
  Error,
  Warning,
  Info,
  ExpandMore,
  AttachFile,
  Visibility,
  VisibilityOff,
  Compare,
  Transform,
  Speed,
  Security,
  BugReport,
  Style,
  Memory,
  Timeline,
  Launch
} from '@mui/icons-material';
import { useAuth } from '../../contexts/AuthContext';
import { useNotification } from '../../contexts/NotificationContext';
import { apiMethods } from '../../services/api';

// 代码高亮组件
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus, vs } from 'react-syntax-highlighter/dist/esm/styles/prism';

const CodeConversion = () => {
  const [sourceCode, setSourceCode] = useState('');
  const [targetCode, setTargetCode] = useState('');
  const [sourceLanguage, setSourceLanguage] = useState('verilog');
  const [targetLanguage, setTargetLanguage] = useState('vhdl');
  const [conversionStatus, setConversionStatus] = useState('idle'); // idle, converting, success, error
  const [conversionOutput, setConversionOutput] = useState('');
  const [conversionErrors, setConversionErrors] = useState([]);
  const [conversionWarnings, setConversionWarnings] = useState([]);
  const [conversionSettings, setConversionSettings] = useState({
    preserveComments: true,
    optimizeCode: false,
    generateTestbench: false,
    codeStyle: 'standard',
    clockEdge: 'rising',
    resetType: 'async'
  });
  const [conversionHistory, setConversionHistory] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [activeTab, setActiveTab] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [darkMode, setDarkMode] = useState(true);
  const [conversionStats, setConversionStats] = useState(null);
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [activeStep, setActiveStep] = useState(0);
  
  const fileInputRef = useRef(null);
  const sourceCodeRef = useRef(null);
  const targetCodeRef = useRef(null);
  
  const { user } = useAuth();
  const { showSuccess, showError, showWarning, showInfo } = useNotification();

  useEffect(() => {
    loadConversionHistory();
    loadConversionStats();
  }, []);

  const loadConversionHistory = async () => {
    try {
      const response = await apiMethods.codeConversion.getHistory(20);
      setConversionHistory(response.data.history || []);
    } catch (error) {
      console.error('Failed to load conversion history:', error);
    }
  };

  const loadConversionStats = async () => {
    try {
      const response = await apiMethods.codeConversion.getStats();
      setConversionStats(response.data.stats);
    } catch (error) {
      console.error('Failed to load conversion stats:', error);
    }
  };

  const detectLanguage = (code) => {
    if (!code.trim()) return 'unknown';
    
    // Verilog关键字检测
    const verilogKeywords = ['module', 'endmodule', 'always', 'wire', 'reg', 'assign', 'begin', 'end'];
    const verilogMatches = verilogKeywords.filter(keyword => 
      new RegExp(`\\b${keyword}\\b`, 'i').test(code)
    ).length;
    
    // VHDL关键字检测
    const vhdlKeywords = ['entity', 'architecture', 'process', 'signal', 'variable', 'component', 'port', 'map'];
    const vhdlMatches = vhdlKeywords.filter(keyword => 
      new RegExp(`\\b${keyword}\\b`, 'i').test(code)
    ).length;
    
    if (verilogMatches > vhdlMatches) {
      return 'verilog';
    } else if (vhdlMatches > verilogMatches) {
      return 'vhdl';
    }
    
    return 'unknown';
  };

  const handleSourceCodeChange = (value) => {
    setSourceCode(value);
    
    // 自动检测语言
    if (value.trim()) {
      const detectedLang = detectLanguage(value);
      if (detectedLang !== 'unknown' && detectedLang !== sourceLanguage) {
        setSourceLanguage(detectedLang);
        setTargetLanguage(detectedLang === 'verilog' ? 'vhdl' : 'verilog');
      }
    }
  };

  const swapLanguages = () => {
    const tempLang = sourceLanguage;
    const tempCode = sourceCode;
    
    setSourceLanguage(targetLanguage);
    setTargetLanguage(tempLang);
    setSourceCode(targetCode);
    setTargetCode(tempCode);
    
    showInfo('源语言和目标语言已交换');
  };

  const startConversion = async () => {
    if (!sourceCode.trim()) {
      showWarning('请输入要转换的代码');
      return;
    }

    setConversionStatus('converting');
    setTargetCode('');
    setConversionOutput('');
    setConversionErrors([]);
    setConversionWarnings([]);
    setActiveStep(0);

    try {
      const response = await apiMethods.codeConversion.convert({
        sourceCode,
        sourceLanguage,
        targetLanguage,
        settings: conversionSettings
      });

      // 轮询转换状态
      const jobId = response.data.jobId;
      pollConversionStatus(jobId);
      
    } catch (error) {
      setConversionStatus('error');
      setConversionOutput(error.response?.data?.message || '转换启动失败');
      showError('代码转换失败');
    }
  };

  const pollConversionStatus = async (jobId) => {
    try {
      const response = await apiMethods.codeConversion.getStatus(jobId);
      const { status, output, targetCode: convertedCode, errors, warnings, stats } = response.data;
      
      setConversionOutput(output || '');
      setConversionErrors(errors || []);
      setConversionWarnings(warnings || []);
      
      if (status === 'completed') {
        setConversionStatus('success');
        setTargetCode(convertedCode || '');
        setActiveStep(2);
        
        if (stats) {
          setConversionStats(stats);
        }
        
        showSuccess('代码转换完成');
        loadConversionHistory();
      } else if (status === 'failed') {
        setConversionStatus('error');
        showError('代码转换失败');
      } else if (status === 'running') {
        setActiveStep(1);
        // 继续轮询
        setTimeout(() => pollConversionStatus(jobId), 1000);
      }
    } catch (error) {
      setConversionStatus('error');
      showError('获取转换状态失败');
    }
  };

  const handleFileUpload = (event) => {
    const file = event.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const content = e.target.result;
        setSourceCode(content);
        setSelectedFile(file);
        
        // 根据文件扩展名设置语言
        const extension = file.name.split('.').pop().toLowerCase();
        if (extension === 'v' || extension === 'sv') {
          setSourceLanguage('verilog');
          setTargetLanguage('vhdl');
        } else if (extension === 'vhd' || extension === 'vhdl') {
          setSourceLanguage('vhdl');
          setTargetLanguage('verilog');
        }
      };
      reader.readAsText(file);
    }
  };

  const downloadCode = (code, filename) => {
    const blob = new Blob([code], { type: 'text/plain' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text).then(() => {
      showSuccess('代码已复制到剪贴板');
    }).catch(() => {
      showError('复制失败');
    });
  };

  const clearAll = () => {
    setSourceCode('');
    setTargetCode('');
    setConversionOutput('');
    setConversionErrors([]);
    setConversionWarnings([]);
    setSelectedFile(null);
    setConversionStatus('idle');
    showInfo('已清空所有内容');
  };

  const loadHistoryItem = (item) => {
    setSourceCode(item.sourceCode || '');
    setTargetCode(item.targetCode || '');
    setSourceLanguage(item.sourceLanguage || 'verilog');
    setTargetLanguage(item.targetLanguage || 'vhdl');
    setHistoryOpen(false);
    showInfo('历史记录已加载');
  };

  const getLanguageLabel = (lang) => {
    const labels = {
      verilog: 'Verilog',
      vhdl: 'VHDL',
      systemverilog: 'SystemVerilog'
    };
    return labels[lang] || lang;
  };

  const getFileExtension = (lang) => {
    const extensions = {
      verilog: '.v',
      vhdl: '.vhd',
      systemverilog: '.sv'
    };
    return extensions[lang] || '.txt';
  };

  const renderCodeEditor = (code, language, onChange, readOnly = false) => {
    return (
      <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
        <Box sx={{ p: 1, bgcolor: 'grey.100', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Chip label={getLanguageLabel(language)} color="primary" size="small" />
          <Box>
            {!readOnly && (
              <Tooltip title="上传文件">
                <IconButton size="small" onClick={() => fileInputRef.current?.click()}>
                  <AttachFile />
                </IconButton>
              </Tooltip>
            )}
            <Tooltip title="复制代码">
              <IconButton size="small" onClick={() => copyToClipboard(code)}>
                <FileCopy />
              </IconButton>
            </Tooltip>
            {code && (
              <Tooltip title="下载代码">
                <IconButton 
                  size="small" 
                  onClick={() => downloadCode(code, `converted_code${getFileExtension(language)}`)}
                >
                  <Download />
                </IconButton>
              </Tooltip>
            )}
          </Box>
        </Box>
        
        {readOnly ? (
          <SyntaxHighlighter
            language={language === 'vhdl' ? 'vhdl' : 'verilog'}
            style={darkMode ? vscDarkPlus : vs}
            customStyle={{
              margin: 0,
              height: '100%',
              overflow: 'auto'
            }}
          >
            {code || '// 转换结果将显示在这里'}
          </SyntaxHighlighter>
        ) : (
          <TextField
            multiline
            fullWidth
            value={code}
            onChange={(e) => onChange(e.target.value)}
            placeholder={`输入${getLanguageLabel(language)}代码...`}
            sx={{
              flexGrow: 1,
              '& .MuiInputBase-root': {
                height: '100%',
                alignItems: 'flex-start'
              },
              '& .MuiInputBase-input': {
                fontFamily: 'monospace',
                fontSize: '14px',
                height: '100% !important',
                overflow: 'auto !important'
              }
            }}
          />
        )}
      </Box>
    );
  };

  const steps = [
    {
      label: '代码分析',
      description: '分析源代码结构和语法'
    },
    {
      label: '语言转换',
      description: '执行代码转换'
    },
    {
      label: '结果生成',
      description: '生成目标代码'
    }
  ];

  return (
    <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
      {/* 页面标题 */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">
          代码转换
        </Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Tooltip title="比较模式">
            <IconButton onClick={() => setCompareMode(!compareMode)}>
              <Compare color={compareMode ? 'primary' : 'default'} />
            </IconButton>
          </Tooltip>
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
          <Tooltip title="清空">
            <IconButton onClick={clearAll}>
              <Clear />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>

      {/* 统计信息 */}
      {conversionStats && (
        <Alert severity="info" sx={{ mb: 3 }}>
          今日转换: {conversionStats.todayCount} 次 | 
          总转换: {conversionStats.totalCount} 次 | 
          成功率: {((conversionStats.successCount / conversionStats.totalCount) * 100).toFixed(1)}%
        </Alert>
      )}

      <Grid container spacing={3}>
        {/* 左侧控制面板 */}
        <Grid item xs={12} md={3}>
          {/* 转换控制 */}
          <Paper sx={{ p: 2, mb: 2 }}>
            <Typography variant="h6" gutterBottom>
              转换设置
            </Typography>
            
            <FormControl fullWidth sx={{ mb: 2 }}>
              <InputLabel>源语言</InputLabel>
              <Select
                value={sourceLanguage}
                label="源语言"
                onChange={(e) => setSourceLanguage(e.target.value)}
              >
                <MenuItem value="verilog">Verilog</MenuItem>
                <MenuItem value="vhdl">VHDL</MenuItem>
                <MenuItem value="systemverilog">SystemVerilog</MenuItem>
              </Select>
            </FormControl>
            
            <Box sx={{ display: 'flex', justifyContent: 'center', mb: 2 }}>
              <IconButton onClick={swapLanguages} color="primary">
                <SwapHoriz />
              </IconButton>
            </Box>
            
            <FormControl fullWidth sx={{ mb: 2 }}>
              <InputLabel>目标语言</InputLabel>
              <Select
                value={targetLanguage}
                label="目标语言"
                onChange={(e) => setTargetLanguage(e.target.value)}
              >
                <MenuItem value="verilog">Verilog</MenuItem>
                <MenuItem value="vhdl">VHDL</MenuItem>
                <MenuItem value="systemverilog">SystemVerilog</MenuItem>
              </Select>
            </FormControl>
            
            <Button
              fullWidth
              variant="contained"
              startIcon={<Transform />}
              onClick={startConversion}
              disabled={conversionStatus === 'converting' || !sourceCode.trim()}
              sx={{ mb: 2 }}
            >
              {conversionStatus === 'converting' ? '转换中...' : '开始转换'}
            </Button>
            
            {selectedFile && (
              <Chip
                label={selectedFile.name}
                onDelete={() => setSelectedFile(null)}
                sx={{ mb: 2 }}
              />
            )}
          </Paper>

          {/* 转换步骤 */}
          {conversionStatus !== 'idle' && (
            <Paper sx={{ p: 2, mb: 2 }}>
              <Typography variant="h6" gutterBottom>
                转换进度
              </Typography>
              <Stepper activeStep={activeStep} orientation="vertical">
                {steps.map((step, index) => (
                  <Step key={step.label}>
                    <StepLabel>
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
          )}

          {/* 快速操作 */}
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>
              快速操作
            </Typography>
            <List dense>
              <ListItem button onClick={() => {
                setSourceLanguage('verilog');
                setTargetLanguage('vhdl');
              }}>
                <ListItemIcon>
                  <Code />
                </ListItemIcon>
                <ListItemText primary="Verilog → VHDL" />
              </ListItem>
              <ListItem button onClick={() => {
                setSourceLanguage('vhdl');
                setTargetLanguage('verilog');
              }}>
                <ListItemIcon>
                  <Code />
                </ListItemIcon>
                <ListItemText primary="VHDL → Verilog" />
              </ListItem>
            </List>
          </Paper>
        </Grid>

        {/* 右侧代码区域 */}
        <Grid item xs={12} md={9}>
          <Paper sx={{ height: '70vh', display: 'flex', flexDirection: 'column' }}>
            {/* 标签页 */}
            <Tabs value={activeTab} onChange={(e, newValue) => setActiveTab(newValue)}>
              <Tab label="代码编辑" />
              <Tab label="转换输出" />
              <Tab label="错误信息" />
            </Tabs>

            {/* 代码编辑界面 */}
            {activeTab === 0 && (
              <Box sx={{ flexGrow: 1, display: 'flex' }}>
                {/* 源代码 */}
                <Box sx={{ width: '50%', borderRight: 1, borderColor: 'divider' }}>
                  <Typography variant="subtitle1" sx={{ p: 1, bgcolor: 'grey.50' }}>
                    源代码 ({getLanguageLabel(sourceLanguage)})
                  </Typography>
                  {renderCodeEditor(sourceCode, sourceLanguage, handleSourceCodeChange)}
                </Box>
                
                {/* 目标代码 */}
                <Box sx={{ width: '50%' }}>
                  <Typography variant="subtitle1" sx={{ p: 1, bgcolor: 'grey.50' }}>
                    转换结果 ({getLanguageLabel(targetLanguage)})
                    {conversionStatus === 'success' && (
                      <CheckCircle color="success" sx={{ ml: 1, fontSize: 16 }} />
                    )}
                    {conversionStatus === 'converting' && (
                      <LinearProgress sx={{ ml: 1, width: 100, display: 'inline-block' }} />
                    )}
                  </Typography>
                  {renderCodeEditor(targetCode, targetLanguage, () => {}, true)}
                </Box>
              </Box>
            )}

            {/* 转换输出 */}
            {activeTab === 1 && (
              <Box sx={{ flexGrow: 1, p: 2, overflow: 'auto', bgcolor: '#1e1e1e', color: '#fff' }}>
                <pre style={{ margin: 0, fontFamily: 'monospace', fontSize: '12px' }}>
                  {conversionOutput || '等待转换...'}
                </pre>
                {conversionStatus === 'converting' && (
                  <LinearProgress sx={{ mt: 2 }} />
                )}
              </Box>
            )}

            {/* 错误信息 */}
            {activeTab === 2 && (
              <Box sx={{ flexGrow: 1, p: 2, overflow: 'auto' }}>
                {conversionErrors.length === 0 && conversionWarnings.length === 0 ? (
                  <Typography color="text.secondary">无错误或警告信息</Typography>
                ) : (
                  <>
                    {conversionErrors.length > 0 && (
                      <>
                        <Typography variant="h6" color="error" gutterBottom>
                          错误 ({conversionErrors.length})
                        </Typography>
                        <List>
                          {conversionErrors.map((error, index) => (
                            <ListItem key={index}>
                              <ListItemIcon>
                                <Error color="error" />
                              </ListItemIcon>
                              <ListItemText
                                primary={error.message}
                                secondary={error.line ? `行 ${error.line}` : ''}
                              />
                            </ListItem>
                          ))}
                        </List>
                      </>
                    )}
                    
                    {conversionWarnings.length > 0 && (
                      <>
                        <Typography variant="h6" color="warning.main" gutterBottom>
                          警告 ({conversionWarnings.length})
                        </Typography>
                        <List>
                          {conversionWarnings.map((warning, index) => (
                            <ListItem key={index}>
                              <ListItemIcon>
                                <Warning color="warning" />
                              </ListItemIcon>
                              <ListItemText
                                primary={warning.message}
                                secondary={warning.line ? `行 ${warning.line}` : ''}
                              />
                            </ListItem>
                          ))}
                        </List>
                      </>
                    )}
                  </>
                )}
              </Box>
            )}
          </Paper>
        </Grid>
      </Grid>

      {/* 文件上传输入 */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileUpload}
        accept=".v,.vhd,.vhdl,.sv"
        style={{ display: 'none' }}
      />

      {/* 设置对话框 */}
      <Dialog open={settingsOpen} onClose={() => setSettingsOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>转换设置</DialogTitle>
        <DialogContent>
          <Grid container spacing={2}>
            <Grid item xs={12}>
              <Typography variant="h6" gutterBottom>
                代码转换选项
              </Typography>
              <FormControlLabel
                control={
                  <Switch
                    checked={conversionSettings.preserveComments}
                    onChange={(e) => setConversionSettings(prev => ({ 
                      ...prev, 
                      preserveComments: e.target.checked 
                    }))}
                  />
                }
                label="保留注释"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={conversionSettings.optimizeCode}
                    onChange={(e) => setConversionSettings(prev => ({ 
                      ...prev, 
                      optimizeCode: e.target.checked 
                    }))}
                  />
                }
                label="代码优化"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={conversionSettings.generateTestbench}
                    onChange={(e) => setConversionSettings(prev => ({ 
                      ...prev, 
                      generateTestbench: e.target.checked 
                    }))}
                  />
                }
                label="生成测试台"
              />
            </Grid>
            
            <Grid item xs={6}>
              <FormControl fullWidth>
                <InputLabel>代码风格</InputLabel>
                <Select
                  value={conversionSettings.codeStyle}
                  label="代码风格"
                  onChange={(e) => setConversionSettings(prev => ({ 
                    ...prev, 
                    codeStyle: e.target.value 
                  }))}
                >
                  <MenuItem value="standard">标准</MenuItem>
                  <MenuItem value="compact">紧凑</MenuItem>
                  <MenuItem value="verbose">详细</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            
            <Grid item xs={6}>
              <FormControl fullWidth>
                <InputLabel>时钟边沿</InputLabel>
                <Select
                  value={conversionSettings.clockEdge}
                  label="时钟边沿"
                  onChange={(e) => setConversionSettings(prev => ({ 
                    ...prev, 
                    clockEdge: e.target.value 
                  }))}
                >
                  <MenuItem value="rising">上升沿</MenuItem>
                  <MenuItem value="falling">下降沿</MenuItem>
                  <MenuItem value="both">双边沿</MenuItem>
                </Select>
              </FormControl>
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSettingsOpen(false)}>取消</Button>
          <Button variant="contained" onClick={() => setSettingsOpen(false)}>保存</Button>
        </DialogActions>
      </Dialog>

      {/* 历史记录对话框 */}
      <Dialog open={historyOpen} onClose={() => setHistoryOpen(false)} maxWidth="lg" fullWidth>
        <DialogTitle>转换历史</DialogTitle>
        <DialogContent>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>时间</TableCell>
                  <TableCell>源语言</TableCell>
                  <TableCell>目标语言</TableCell>
                  <TableCell>状态</TableCell>
                  <TableCell>操作</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {conversionHistory.map((item, index) => (
                  <TableRow key={index}>
                    <TableCell>{new Date(item.created_at).toLocaleString()}</TableCell>
                    <TableCell>{getLanguageLabel(item.sourceLanguage)}</TableCell>
                    <TableCell>{getLanguageLabel(item.targetLanguage)}</TableCell>
                    <TableCell>
                      <Chip 
                        label={item.status} 
                        color={item.status === 'success' ? 'success' : 'error'}
                        size="small"
                      />
                    </TableCell>
                    <TableCell>
                      <Button size="small" onClick={() => loadHistoryItem(item)}>
                        加载
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setHistoryOpen(false)}>关闭</Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
};

export default CodeConversion;