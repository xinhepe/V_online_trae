import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Container,
  Paper,
  Box,
  Typography,
  Button,
  IconButton,
  Toolbar,
  Divider,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
  Checkbox,
  TextField,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Menu,
  MenuItem,
  Tooltip,
  Chip,
  Card,
  CardContent,
  Grid,
  Slider,
  FormControl,
  InputLabel,
  Select,
  FormControlLabel,
  Switch,
  Alert,
  LinearProgress,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Breadcrumbs,
  Link
} from '@mui/material';
import {
  ZoomIn,
  ZoomOut,
  ZoomOutMap,
  PlayArrow,
  Pause,
  Stop,
  SkipNext,
  SkipPrevious,
  Timeline,
  Visibility,
  VisibilityOff,
  Settings,
  Download,
  Upload,
  Search,
  Clear,
  Refresh,
  ExpandMore,
  Add,
  Remove,
  ColorLens,
  GridOn,
  GridOff,
  Straighten,
  Speed,
  Memory,
  Info,
  Warning,
  Error,
  CheckCircle,
  Bookmark,
  BookmarkBorder,
  Comment,
  Share,
  Print,
  Fullscreen,
  FullscreenExit
} from '@mui/icons-material';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useNotification } from '../../contexts/NotificationContext';
import { apiMethods } from '../../services/api';

// 波形渲染组件
const WaveformCanvas = ({ waveformData, timeRange, selectedSignals, zoom, offset, onTimeSelect }) => {
  const canvasRef = useRef(null);
  const [canvasSize, setCanvasSize] = useState({ width: 800, height: 400 });
  
  useEffect(() => {
    const updateCanvasSize = () => {
      if (canvasRef.current && canvasRef.current.parentElement) {
        const parent = canvasRef.current.parentElement;
        setCanvasSize({
          width: parent.clientWidth - 20,
          height: Math.max(400, selectedSignals.length * 40 + 100)
        });
      }
    };
    
    updateCanvasSize();
    window.addEventListener('resize', updateCanvasSize);
    return () => window.removeEventListener('resize', updateCanvasSize);
  }, [selectedSignals]);
  
  useEffect(() => {
    drawWaveform();
  }, [waveformData, timeRange, selectedSignals, zoom, offset, canvasSize]);
  
  const drawWaveform = () => {
    const canvas = canvasRef.current;
    if (!canvas || !waveformData) return;
    
    const ctx = canvas.getContext('2d');
    const { width, height } = canvasSize;
    
    // 清空画布
    ctx.clearRect(0, 0, width, height);
    
    // 设置画布大小
    canvas.width = width;
    canvas.height = height;
    
    // 绘制背景
    ctx.fillStyle = '#fafafa';
    ctx.fillRect(0, 0, width, height);
    
    // 绘制网格
    drawGrid(ctx, width, height);
    
    // 绘制时间轴
    drawTimeAxis(ctx, width, height);
    
    // 绘制信号
    drawSignals(ctx, width, height);
    
    // 绘制游标
    drawCursor(ctx, width, height);
  };
  
  const drawGrid = (ctx, width, height) => {
    ctx.strokeStyle = '#e0e0e0';
    ctx.lineWidth = 1;
    
    // 垂直网格线
    const timeStep = (timeRange.end - timeRange.start) / 10;
    for (let i = 0; i <= 10; i++) {
      const x = (width * i) / 10;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    
    // 水平网格线
    const signalHeight = 40;
    for (let i = 0; i < selectedSignals.length; i++) {
      const y = 60 + i * signalHeight;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  };
  
  const drawTimeAxis = (ctx, width, height) => {
    ctx.fillStyle = '#333';
    ctx.font = '12px Arial';
    ctx.textAlign = 'center';
    
    const timeStep = (timeRange.end - timeRange.start) / 10;
    for (let i = 0; i <= 10; i++) {
      const time = timeRange.start + i * timeStep;
      const x = (width * i) / 10;
      ctx.fillText(`${time.toFixed(2)}ns`, x, 20);
    }
  };
  
  const drawSignals = (ctx, width, height) => {
    const signalHeight = 40;
    const signalPadding = 5;
    
    selectedSignals.forEach((signal, index) => {
      const y = 60 + index * signalHeight;
      const signalData = waveformData.signals[signal.name];
      
      if (!signalData) return;
      
      // 绘制信号名称
      ctx.fillStyle = '#333';
      ctx.font = '14px Arial';
      ctx.textAlign = 'left';
      ctx.fillText(signal.name, 10, y - 10);
      
      // 绘制信号波形
      ctx.strokeStyle = signal.color || '#2196f3';
      ctx.lineWidth = 2;
      
      if (signal.type === 'digital') {
        drawDigitalSignal(ctx, signalData, y, width, signalHeight - signalPadding * 2);
      } else {
        drawAnalogSignal(ctx, signalData, y, width, signalHeight - signalPadding * 2);
      }
    });
  };
  
  const drawDigitalSignal = (ctx, data, y, width, height) => {
    ctx.beginPath();
    let lastValue = null;
    
    data.forEach((point, index) => {
      const x = (point.time / (timeRange.end - timeRange.start)) * width;
      const value = point.value === '1' || point.value === 'H' ? 1 : 0;
      const signalY = y + (1 - value) * height;
      
      if (index === 0) {
        ctx.moveTo(x, signalY);
      } else {
        // 绘制垂直跳变
        if (lastValue !== value) {
          ctx.lineTo(x, y + (1 - lastValue) * height);
          ctx.lineTo(x, signalY);
        } else {
          ctx.lineTo(x, signalY);
        }
      }
      
      lastValue = value;
    });
    
    ctx.stroke();
  };
  
  const drawAnalogSignal = (ctx, data, y, width, height) => {
    ctx.beginPath();
    
    data.forEach((point, index) => {
      const x = (point.time / (timeRange.end - timeRange.start)) * width;
      const value = parseFloat(point.value) || 0;
      const signalY = y + height - (value * height); // 假设值在0-1范围内
      
      if (index === 0) {
        ctx.moveTo(x, signalY);
      } else {
        ctx.lineTo(x, signalY);
      }
    });
    
    ctx.stroke();
  };
  
  const drawCursor = (ctx, width, height) => {
    // TODO: 实现游标绘制
  };
  
  const handleCanvasClick = (event) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const time = timeRange.start + (x / canvas.width) * (timeRange.end - timeRange.start);
    onTimeSelect && onTimeSelect(time);
  };
  
  return (
    <canvas
      ref={canvasRef}
      onClick={handleCanvasClick}
      style={{
        border: '1px solid #ddd',
        cursor: 'crosshair',
        width: '100%',
        height: canvasSize.height
      }}
    />
  );
};

const WaveformViewer = () => {
  const [waveformData, setWaveformData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedSignals, setSelectedSignals] = useState([]);
  const [allSignals, setAllSignals] = useState([]);
  const [timeRange, setTimeRange] = useState({ start: 0, end: 1000 });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playSpeed, setPlaySpeed] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [signalMenuAnchor, setSignalMenuAnchor] = useState(null);
  const [selectedSignal, setSelectedSignal] = useState(null);
  const [bookmarks, setBookmarks] = useState([]);
  const [measurements, setMeasurements] = useState([]);
  const [showGrid, setShowGrid] = useState(true);
  const [showValues, setShowValues] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [signalColors] = useState([
    '#2196f3', '#4caf50', '#ff9800', '#f44336', '#9c27b0',
    '#00bcd4', '#8bc34a', '#ffc107', '#e91e63', '#3f51b5'
  ]);
  
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showSuccess, showError, showWarning } = useNotification();
  
  const playIntervalRef = useRef(null);
  const containerRef = useRef(null);

  useEffect(() => {
    const { waveformFile, projectId } = location.state || {};
    if (waveformFile) {
      loadWaveformData(waveformFile, projectId);
    } else {
      setError('未指定波形文件');
      setLoading(false);
    }
  }, [location.state]);

  useEffect(() => {
    return () => {
      if (playIntervalRef.current) {
        clearInterval(playIntervalRef.current);
      }
    };
  }, []);

  const loadWaveformData = async (waveformFile, projectId) => {
    try {
      setLoading(true);
      const response = await apiMethods.waveform.get(projectId, waveformFile);
      const data = response.data;
      
      setWaveformData(data);
      
      // 提取所有信号
      const signals = Object.keys(data.signals || {}).map((name, index) => ({
        name,
        type: detectSignalType(data.signals[name]),
        visible: index < 10, // 默认显示前10个信号
        color: signalColors[index % signalColors.length]
      }));
      
      setAllSignals(signals);
      setSelectedSignals(signals.filter(s => s.visible));
      
      // 设置时间范围
      if (data.timeRange) {
        setTimeRange(data.timeRange);
      }
      
      setLoading(false);
    } catch (error) {
      setError(error.response?.data?.message || '加载波形数据失败');
      setLoading(false);
    }
  };

  const detectSignalType = (signalData) => {
    if (!signalData || signalData.length === 0) return 'digital';
    
    // 检查是否为数字信号（只包含0, 1, X, Z等）
    const digitalPattern = /^[01xzXZ]$/;
    const isDigital = signalData.every(point => 
      digitalPattern.test(point.value) || point.value === 'H' || point.value === 'L'
    );
    
    return isDigital ? 'digital' : 'analog';
  };

  const handleSignalToggle = (signalName) => {
    setSelectedSignals(prev => {
      const exists = prev.find(s => s.name === signalName);
      if (exists) {
        return prev.filter(s => s.name !== signalName);
      } else {
        const signal = allSignals.find(s => s.name === signalName);
        return signal ? [...prev, signal] : prev;
      }
    });
  };

  const handleZoomIn = () => {
    setZoom(prev => Math.min(prev * 2, 100));
  };

  const handleZoomOut = () => {
    setZoom(prev => Math.max(prev / 2, 0.1));
  };

  const handleZoomFit = () => {
    setZoom(1);
    setOffset(0);
  };

  const handlePlay = () => {
    if (isPlaying) {
      clearInterval(playIntervalRef.current);
      setIsPlaying(false);
    } else {
      setIsPlaying(true);
      playIntervalRef.current = setInterval(() => {
        setCurrentTime(prev => {
          const next = prev + playSpeed;
          if (next >= timeRange.end) {
            clearInterval(playIntervalRef.current);
            setIsPlaying(false);
            return timeRange.start;
          }
          return next;
        });
      }, 100);
    }
  };

  const handleStop = () => {
    clearInterval(playIntervalRef.current);
    setIsPlaying(false);
    setCurrentTime(timeRange.start);
  };

  const handleTimeSelect = (time) => {
    setCurrentTime(time);
  };

  const addBookmark = () => {
    const bookmark = {
      id: Date.now(),
      time: currentTime,
      name: `Bookmark ${bookmarks.length + 1}`,
      description: ''
    };
    setBookmarks(prev => [...prev, bookmark]);
    showSuccess('书签已添加');
  };

  const exportWaveform = async () => {
    try {
      // TODO: 实现波形导出功能
      showSuccess('波形导出功能正在开发中');
    } catch (error) {
      showError('导出失败');
    }
  };

  const filteredSignals = allSignals.filter(signal =>
    signal.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (loading) {
    return (
      <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
        <Box sx={{ textAlign: 'center', py: 4 }}>
          <LinearProgress sx={{ mb: 2 }} />
          <Typography>加载波形数据中...</Typography>
        </Box>
      </Container>
    );
  }

  if (error) {
    return (
      <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
        <Alert severity="error">
          {error}
        </Alert>
        <Box sx={{ mt: 2 }}>
          <Button onClick={() => navigate(-1)}>返回</Button>
        </Box>
      </Container>
    );
  }

  return (
    <Container 
      maxWidth={fullscreen ? false : "lg"} 
      sx={{ 
        mt: fullscreen ? 0 : 4, 
        mb: fullscreen ? 0 : 4,
        height: fullscreen ? '100vh' : 'auto'
      }}
      ref={containerRef}
    >
      {/* 工具栏 */}
      <Paper sx={{ mb: 2 }}>
        <Toolbar>
          {/* 导航 */}
          <Box sx={{ flexGrow: 1 }}>
            <Breadcrumbs>
              <Link color="inherit" onClick={() => navigate(-1)} sx={{ cursor: 'pointer' }}>
                返回
              </Link>
              <Typography color="text.primary">波形查看器</Typography>
            </Breadcrumbs>
          </Box>
          
          {/* 播放控制 */}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mr: 2 }}>
            <IconButton onClick={() => setCurrentTime(timeRange.start)}>
              <SkipPrevious />
            </IconButton>
            <IconButton onClick={handlePlay}>
              {isPlaying ? <Pause /> : <PlayArrow />}
            </IconButton>
            <IconButton onClick={handleStop}>
              <Stop />
            </IconButton>
            <IconButton onClick={() => setCurrentTime(timeRange.end)}>
              <SkipNext />
            </IconButton>
            
            <Typography variant="body2" sx={{ minWidth: 100 }}>
              {currentTime.toFixed(2)}ns
            </Typography>
          </Box>
          
          {/* 缩放控制 */}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mr: 2 }}>
            <IconButton onClick={handleZoomOut}>
              <ZoomOut />
            </IconButton>
            <Typography variant="body2" sx={{ minWidth: 60 }}>
              {(zoom * 100).toFixed(0)}%
            </Typography>
            <IconButton onClick={handleZoomIn}>
              <ZoomIn />
            </IconButton>
            <IconButton onClick={handleZoomFit}>
              <ZoomOutMap />
            </IconButton>
          </Box>
          
          {/* 其他控制 */}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Tooltip title="添加书签">
              <IconButton onClick={addBookmark}>
                <BookmarkBorder />
              </IconButton>
            </Tooltip>
            <Tooltip title="网格">
              <IconButton onClick={() => setShowGrid(!showGrid)}>
                {showGrid ? <GridOn /> : <GridOff />}
              </IconButton>
            </Tooltip>
            <Tooltip title="导出">
              <IconButton onClick={exportWaveform}>
                <Download />
              </IconButton>
            </Tooltip>
            <Tooltip title="设置">
              <IconButton onClick={() => setSettingsOpen(true)}>
                <Settings />
              </IconButton>
            </Tooltip>
            <Tooltip title={fullscreen ? "退出全屏" : "全屏"}>
              <IconButton onClick={() => setFullscreen(!fullscreen)}>
                {fullscreen ? <FullscreenExit /> : <Fullscreen />}
              </IconButton>
            </Tooltip>
          </Box>
        </Toolbar>
      </Paper>

      <Grid container spacing={2} sx={{ height: fullscreen ? 'calc(100vh - 80px)' : '70vh' }}>
        {/* 信号列表 */}
        <Grid item xs={3}>
          <Paper sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            <Box sx={{ p: 2, borderBottom: 1, borderColor: 'divider' }}>
              <Typography variant="h6" gutterBottom>
                信号列表
              </Typography>
              <TextField
                fullWidth
                size="small"
                placeholder="搜索信号..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                InputProps={{
                  startAdornment: <Search sx={{ mr: 1, color: 'text.secondary' }} />
                }}
              />
            </Box>
            
            <List sx={{ flexGrow: 1, overflow: 'auto' }} dense>
              {filteredSignals.map((signal) => (
                <ListItem key={signal.name}>
                  <Checkbox
                    checked={selectedSignals.some(s => s.name === signal.name)}
                    onChange={() => handleSignalToggle(signal.name)}
                  />
                  <Box
                    sx={{
                      width: 12,
                      height: 12,
                      bgcolor: signal.color,
                      mr: 1,
                      borderRadius: '50%'
                    }}
                  />
                  <ListItemText
                    primary={signal.name}
                    secondary={signal.type}
                  />
                </ListItem>
              ))}
            </List>
            
            <Box sx={{ p: 1, borderTop: 1, borderColor: 'divider' }}>
              <Typography variant="caption" color="text.secondary">
                已选择 {selectedSignals.length} / {allSignals.length} 个信号
              </Typography>
            </Box>
          </Paper>
        </Grid>
        
        {/* 波形显示区域 */}
        <Grid item xs={9}>
          <Paper sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            <Box sx={{ p: 1, borderBottom: 1, borderColor: 'divider' }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography variant="h6">
                  波形显示
                </Typography>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                  <Typography variant="body2">
                    时间范围: {timeRange.start}ns - {timeRange.end}ns
                  </Typography>
                  <Chip 
                    label={`${selectedSignals.length} 个信号`} 
                    size="small" 
                    color="primary"
                  />
                </Box>
              </Box>
            </Box>
            
            <Box sx={{ flexGrow: 1, p: 1, overflow: 'auto' }}>
              {selectedSignals.length === 0 ? (
                <Box sx={{ 
                  display: 'flex', 
                  flexDirection: 'column',
                  alignItems: 'center', 
                  justifyContent: 'center',
                  height: '100%',
                  color: 'text.secondary'
                }}>
                  <Timeline sx={{ fontSize: 64, mb: 2 }} />
                  <Typography variant="h6" gutterBottom>
                    请选择要显示的信号
                  </Typography>
                  <Typography variant="body2">
                    从左侧信号列表中选择要查看的信号
                  </Typography>
                </Box>
              ) : (
                <WaveformCanvas
                  waveformData={waveformData}
                  timeRange={timeRange}
                  selectedSignals={selectedSignals}
                  zoom={zoom}
                  offset={offset}
                  onTimeSelect={handleTimeSelect}
                />
              )}
            </Box>
          </Paper>
        </Grid>
      </Grid>

      {/* 底部信息面板 */}
      {(bookmarks.length > 0 || measurements.length > 0) && (
        <Paper sx={{ mt: 2, p: 2 }}>
          <Grid container spacing={2}>
            {bookmarks.length > 0 && (
              <Grid item xs={6}>
                <Typography variant="h6" gutterBottom>
                  书签
                </Typography>
                <List dense>
                  {bookmarks.map((bookmark) => (
                    <ListItem key={bookmark.id}>
                      <ListItemIcon>
                        <Bookmark />
                      </ListItemIcon>
                      <ListItemText
                        primary={bookmark.name}
                        secondary={`${bookmark.time.toFixed(2)}ns`}
                      />
                    </ListItem>
                  ))}
                </List>
              </Grid>
            )}
            
            {measurements.length > 0 && (
              <Grid item xs={6}>
                <Typography variant="h6" gutterBottom>
                  测量
                </Typography>
                <List dense>
                  {measurements.map((measurement, index) => (
                    <ListItem key={index}>
                      <ListItemIcon>
                        <Straighten />
                      </ListItemIcon>
                      <ListItemText
                        primary={measurement.name}
                        secondary={measurement.value}
                      />
                    </ListItem>
                  ))}
                </List>
              </Grid>
            )}
          </Grid>
        </Paper>
      )}

      {/* 设置对话框 */}
      <Dialog open={settingsOpen} onClose={() => setSettingsOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>波形查看器设置</DialogTitle>
        <DialogContent>
          <Grid container spacing={2}>
            <Grid item xs={12}>
              <Typography variant="h6" gutterBottom>
                显示设置
              </Typography>
              <FormControlLabel
                control={
                  <Switch
                    checked={showGrid}
                    onChange={(e) => setShowGrid(e.target.checked)}
                  />
                }
                label="显示网格"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={showValues}
                    onChange={(e) => setShowValues(e.target.checked)}
                  />
                }
                label="显示数值"
              />
            </Grid>
            
            <Grid item xs={6}>
              <Typography variant="h6" gutterBottom>
                播放设置
              </Typography>
              <Typography gutterBottom>播放速度</Typography>
              <Slider
                value={playSpeed}
                onChange={(e, value) => setPlaySpeed(value)}
                min={0.1}
                max={10}
                step={0.1}
                marks={[
                  { value: 0.1, label: '0.1x' },
                  { value: 1, label: '1x' },
                  { value: 5, label: '5x' },
                  { value: 10, label: '10x' }
                ]}
                valueLabelDisplay="auto"
              />
            </Grid>
            
            <Grid item xs={6}>
              <Typography variant="h6" gutterBottom>
                时间设置
              </Typography>
              <TextField
                fullWidth
                label="开始时间 (ns)"
                type="number"
                value={timeRange.start}
                onChange={(e) => setTimeRange(prev => ({ ...prev, start: parseFloat(e.target.value) || 0 }))}
                sx={{ mb: 2 }}
              />
              <TextField
                fullWidth
                label="结束时间 (ns)"
                type="number"
                value={timeRange.end}
                onChange={(e) => setTimeRange(prev => ({ ...prev, end: parseFloat(e.target.value) || 1000 }))}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSettingsOpen(false)}>取消</Button>
          <Button variant="contained" onClick={() => setSettingsOpen(false)}>保存</Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
};

export default WaveformViewer;