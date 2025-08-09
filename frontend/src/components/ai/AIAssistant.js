import React, { useState, useEffect, useRef } from 'react';
import {
  Container,
  Paper,
  Box,
  Typography,
  TextField,
  Button,
  IconButton,
  Avatar,
  Chip,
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
  Tooltip,
  Collapse,
  Menu
} from '@mui/material';
import {
  Send,
  SmartToy,
  Person,
  Code,
  BugReport,
  Speed,
  Security,
  Style,
  Clear,
  History,
  Settings,
  ExpandMore,
  ExpandLess,
  FileCopy,
  Download,
  Share,
  ThumbUp,
  ThumbDown,
  Refresh,
  AttachFile,
  MoreVert
} from '@mui/icons-material';
import { useAuth } from '../../contexts/AuthContext';
import { useNotification } from '../../contexts/NotificationContext';
import { apiMethods } from '../../services/api';

// 代码高亮组件
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';

const AIAssistant = () => {
  const [messages, setMessages] = useState([]);
  const [inputMessage, setInputMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState(0);
  const [chatHistory, setChatHistory] = useState([]);
  const [analysisHistory, setAnalysisHistory] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [analysisType, setAnalysisType] = useState('syntax');
  const [codeInput, setCodeInput] = useState('');
  const [aiQuota, setAiQuota] = useState({ used: 0, limit: 100 });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [expandedMessages, setExpandedMessages] = useState(new Set());
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [selectedMessage, setSelectedMessage] = useState(null);
  
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  
  const { user, checkAIQuota } = useAuth();
  const { showSuccess, showError, showWarning } = useNotification();

  useEffect(() => {
    loadAIStats();
    loadChatHistory();
    loadAnalysisHistory();
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const loadAIStats = async () => {
    try {
      const response = await apiMethods.ai.getStats();
      setAiQuota(response.data.quota);
    } catch (error) {
      console.error('Failed to load AI stats:', error);
    }
  };

  const loadChatHistory = async () => {
    try {
      const response = await apiMethods.ai.getHistory('chat', 20);
      setChatHistory(response.data.history || []);
    } catch (error) {
      console.error('Failed to load chat history:', error);
    }
  };

  const loadAnalysisHistory = async () => {
    try {
      const response = await apiMethods.ai.getHistory('analysis', 20);
      setAnalysisHistory(response.data.history || []);
    } catch (error) {
      console.error('Failed to load analysis history:', error);
    }
  };

  const sendMessage = async () => {
    if (!inputMessage.trim() || isLoading) return;

    // 检查AI配额
    if (aiQuota.used >= aiQuota.limit) {
      showWarning('AI配额已用完，请升级会员或等待配额重置');
      return;
    }

    const userMessage = {
      id: Date.now(),
      type: 'user',
      content: inputMessage,
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMessage]);
    setInputMessage('');
    setIsLoading(true);

    try {
      const response = await apiMethods.ai.chat({
        message: inputMessage,
        context: messages.slice(-5) // 发送最近5条消息作为上下文
      });

      const aiMessage = {
        id: Date.now() + 1,
        type: 'ai',
        content: response.data.response,
        timestamp: new Date(),
        metadata: response.data.metadata
      };

      setMessages(prev => [...prev, aiMessage]);
      
      // 更新配额
      setAiQuota(prev => ({ ...prev, used: prev.used + 1 }));
      
      // 刷新历史记录
      loadChatHistory();
    } catch (error) {
      showError(error.response?.data?.message || 'AI助手暂时不可用');
      
      const errorMessage = {
        id: Date.now() + 1,
        type: 'error',
        content: '抱歉，我现在无法回应。请稍后再试。',
        timestamp: new Date()
      };
      
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const analyzeCode = async () => {
    if (!codeInput.trim() || isLoading) return;

    // 检查AI配额
    if (aiQuota.used >= aiQuota.limit) {
      showWarning('AI配额已用完，请升级会员或等待配额重置');
      return;
    }

    setIsLoading(true);

    try {
      const response = await apiMethods.ai.analyze({
        code: codeInput,
        analysisType: analysisType,
        language: detectLanguage(codeInput)
      });

      const analysisResult = {
        id: Date.now(),
        type: 'analysis',
        code: codeInput,
        analysisType: analysisType,
        result: response.data.analysis,
        timestamp: new Date(),
        language: response.data.language
      };

      setMessages(prev => [...prev, {
        id: Date.now(),
        type: 'ai',
        content: `## ${getAnalysisTypeLabel(analysisType)}分析结果\n\n${response.data.analysis}`,
        timestamp: new Date(),
        metadata: { analysisType, language: response.data.language }
      }]);
      
      // 更新配额
      setAiQuota(prev => ({ ...prev, used: prev.used + 1 }));
      
      // 刷新历史记录
      loadAnalysisHistory();
      
      showSuccess('代码分析完成');
    } catch (error) {
      showError(error.response?.data?.message || '代码分析失败');
    } finally {
      setIsLoading(false);
    }
  };

  const detectLanguage = (code) => {
    if (code.includes('module') && code.includes('endmodule')) {
      return 'verilog';
    } else if (code.includes('entity') && code.includes('architecture')) {
      return 'vhdl';
    }
    return 'unknown';
  };

  const getAnalysisTypeLabel = (type) => {
    const labels = {
      syntax: '语法',
      logic: '逻辑',
      performance: '性能',
      style: '代码风格',
      security: '安全性'
    };
    return labels[type] || type;
  };

  const handleFileUpload = (event) => {
    const file = event.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        setCodeInput(e.target.result);
        setSelectedFile(file);
      };
      reader.readAsText(file);
    }
  };

  const clearChat = () => {
    setMessages([]);
    showSuccess('聊天记录已清空');
  };

  const loadHistoryItem = (item) => {
    if (item.type === 'chat') {
      setMessages(item.messages || []);
      setActiveTab(0);
    } else if (item.type === 'analysis') {
      setCodeInput(item.code || '');
      setAnalysisType(item.analysisType || 'syntax');
      setActiveTab(1);
    }
    setHistoryOpen(false);
  };

  const toggleMessageExpansion = (messageId) => {
    setExpandedMessages(prev => {
      const newSet = new Set(prev);
      if (newSet.has(messageId)) {
        newSet.delete(messageId);
      } else {
        newSet.add(messageId);
      }
      return newSet;
    });
  };

  const handleMessageMenu = (event, message) => {
    setMenuAnchor(event.currentTarget);
    setSelectedMessage(message);
  };

  const copyMessage = () => {
    if (selectedMessage) {
      navigator.clipboard.writeText(selectedMessage.content);
      showSuccess('内容已复制到剪贴板');
    }
    setMenuAnchor(null);
  };

  const formatMessage = (content) => {
    // 简单的Markdown渲染
    return content
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.*?)\*/g, '<em>$1</em>')
      .replace(/`(.*?)`/g, '<code>$1</code>')
      .replace(/\n/g, '<br>');
  };

  const renderMessage = (message) => {
    const isExpanded = expandedMessages.has(message.id);
    const shouldTruncate = message.content.length > 500;
    const displayContent = shouldTruncate && !isExpanded 
      ? message.content.substring(0, 500) + '...' 
      : message.content;

    return (
      <Box key={message.id} sx={{ mb: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
          <Avatar sx={{ 
            bgcolor: message.type === 'user' ? 'primary.main' : message.type === 'ai' ? 'secondary.main' : 'error.main',
            width: 32,
            height: 32
          }}>
            {message.type === 'user' ? <Person /> : message.type === 'ai' ? <SmartToy /> : <BugReport />}
          </Avatar>
          
          <Box sx={{ flexGrow: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
              <Typography variant="subtitle2">
                {message.type === 'user' ? user?.username : message.type === 'ai' ? 'AI助手' : '系统'}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {message.timestamp.toLocaleTimeString()}
              </Typography>
              {message.metadata?.analysisType && (
                <Chip label={getAnalysisTypeLabel(message.metadata.analysisType)} size="small" />
              )}
            </Box>
            
            <Paper sx={{ p: 2, bgcolor: message.type === 'user' ? 'primary.50' : 'grey.50' }}>
              {message.content.includes('```') ? (
                // 代码块渲染
                <Box>
                  {message.content.split('```').map((part, index) => {
                    if (index % 2 === 1) {
                      const lines = part.split('\n');
                      const language = lines[0] || 'text';
                      const code = lines.slice(1).join('\n');
                      return (
                        <SyntaxHighlighter
                          key={index}
                          language={language}
                          style={vscDarkPlus}
                          customStyle={{ margin: '8px 0', borderRadius: '4px' }}
                        >
                          {code}
                        </SyntaxHighlighter>
                      );
                    } else {
                      return (
                        <Typography
                          key={index}
                          variant="body2"
                          component="div"
                          dangerouslySetInnerHTML={{ __html: formatMessage(part) }}
                        />
                      );
                    }
                  })}
                </Box>
              ) : (
                <Typography
                  variant="body2"
                  component="div"
                  dangerouslySetInnerHTML={{ __html: formatMessage(displayContent) }}
                />
              )}
              
              {shouldTruncate && (
                <Button
                  size="small"
                  onClick={() => toggleMessageExpansion(message.id)}
                  endIcon={isExpanded ? <ExpandLess /> : <ExpandMore />}
                >
                  {isExpanded ? '收起' : '展开'}
                </Button>
              )}
            </Paper>
          </Box>
          
          <IconButton size="small" onClick={(e) => handleMessageMenu(e, message)}>
            <MoreVert />
          </IconButton>
        </Box>
      </Box>
    );
  };

  return (
    <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
      {/* 页面标题和状态 */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">
          AI 助手
        </Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <Box sx={{ textAlign: 'right' }}>
            <Typography variant="body2" color="text.secondary">
              今日使用: {aiQuota.used} / {aiQuota.limit}
            </Typography>
            <LinearProgress 
              variant="determinate" 
              value={(aiQuota.used / aiQuota.limit) * 100}
              sx={{ width: 100, height: 4 }}
            />
          </Box>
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
        </Box>
      </Box>

      {/* AI配额警告 */}
      {aiQuota.used / aiQuota.limit > 0.8 && (
        <Alert severity="warning" sx={{ mb: 3 }}>
          AI配额即将用完 ({aiQuota.used}/{aiQuota.limit})，请考虑升级会员或等待配额重置。
        </Alert>
      )}

      <Grid container spacing={3}>
        {/* 主要内容区域 */}
        <Grid item xs={12} md={8}>
          <Paper sx={{ height: '70vh', display: 'flex', flexDirection: 'column' }}>
            {/* 标签页 */}
            <Tabs value={activeTab} onChange={(e, newValue) => setActiveTab(newValue)}>
              <Tab label="智能对话" icon={<SmartToy />} />
              <Tab label="代码分析" icon={<Code />} />
            </Tabs>

            {/* 对话界面 */}
            {activeTab === 0 && (
              <>
                {/* 消息列表 */}
                <Box sx={{ flexGrow: 1, p: 2, overflow: 'auto' }}>
                  {messages.length === 0 ? (
                    <Box sx={{ textAlign: 'center', py: 4 }}>
                      <SmartToy sx={{ fontSize: 64, color: 'text.secondary', mb: 2 }} />
                      <Typography variant="h6" color="text.secondary" gutterBottom>
                        AI助手已准备就绪
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        您可以询问关于 Verilog/VHDL 编程的任何问题
                      </Typography>
                    </Box>
                  ) : (
                    messages.map(renderMessage)
                  )}
                  
                  {isLoading && (
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                      <Avatar sx={{ bgcolor: 'secondary.main', width: 32, height: 32 }}>
                        <SmartToy />
                      </Avatar>
                      <Paper sx={{ p: 2, bgcolor: 'grey.50' }}>
                        <Typography variant="body2">AI助手正在思考...</Typography>
                        <LinearProgress sx={{ mt: 1 }} />
                      </Paper>
                    </Box>
                  )}
                  
                  <div ref={messagesEndRef} />
                </Box>

                {/* 输入区域 */}
                <Box sx={{ p: 2, borderTop: 1, borderColor: 'divider' }}>
                  <Box sx={{ display: 'flex', gap: 1 }}>
                    <TextField
                      fullWidth
                      multiline
                      maxRows={4}
                      placeholder="输入您的问题..."
                      value={inputMessage}
                      onChange={(e) => setInputMessage(e.target.value)}
                      onKeyPress={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          sendMessage();
                        }
                      }}
                      disabled={isLoading || aiQuota.used >= aiQuota.limit}
                    />
                    <Button
                      variant="contained"
                      onClick={sendMessage}
                      disabled={!inputMessage.trim() || isLoading || aiQuota.used >= aiQuota.limit}
                      sx={{ minWidth: 'auto', px: 2 }}
                    >
                      <Send />
                    </Button>
                  </Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 1 }}>
                    <Typography variant="caption" color="text.secondary">
                      按 Enter 发送，Shift+Enter 换行
                    </Typography>
                    <Button size="small" onClick={clearChat} disabled={messages.length === 0}>
                      <Clear sx={{ mr: 0.5 }} />
                      清空对话
                    </Button>
                  </Box>
                </Box>
              </>
            )}

            {/* 代码分析界面 */}
            {activeTab === 1 && (
              <Box sx={{ flexGrow: 1, p: 2, display: 'flex', flexDirection: 'column' }}>
                {/* 分析类型选择 */}
                <Box sx={{ mb: 2 }}>
                  <FormControl size="small" sx={{ minWidth: 120, mr: 2 }}>
                    <InputLabel>分析类型</InputLabel>
                    <Select
                      value={analysisType}
                      label="分析类型"
                      onChange={(e) => setAnalysisType(e.target.value)}
                    >
                      <MenuItem value="syntax">语法检查</MenuItem>
                      <MenuItem value="logic">逻辑分析</MenuItem>
                      <MenuItem value="performance">性能优化</MenuItem>
                      <MenuItem value="style">代码风格</MenuItem>
                      <MenuItem value="security">安全性检查</MenuItem>
                    </Select>
                  </FormControl>
                  
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileUpload}
                    accept=".v,.vhd,.vhdl,.sv"
                    style={{ display: 'none' }}
                  />
                  <Button
                    size="small"
                    startIcon={<AttachFile />}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    上传文件
                  </Button>
                  
                  {selectedFile && (
                    <Chip
                      label={selectedFile.name}
                      onDelete={() => {
                        setSelectedFile(null);
                        setCodeInput('');
                      }}
                      sx={{ ml: 1 }}
                    />
                  )}
                </Box>

                {/* 代码输入区域 */}
                <TextField
                  fullWidth
                  multiline
                  rows={12}
                  placeholder="粘贴您的 Verilog/VHDL 代码..."
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  sx={{ mb: 2, fontFamily: 'monospace' }}
                />

                {/* 分析按钮 */}
                <Button
                  variant="contained"
                  onClick={analyzeCode}
                  disabled={!codeInput.trim() || isLoading || aiQuota.used >= aiQuota.limit}
                  startIcon={<BugReport />}
                >
                  {isLoading ? '分析中...' : '开始分析'}
                </Button>
              </Box>
            )}
          </Paper>
        </Grid>

        {/* 侧边栏 */}
        <Grid item xs={12} md={4}>
          {/* 快速操作 */}
          <Paper sx={{ p: 2, mb: 2 }}>
            <Typography variant="h6" gutterBottom>
              快速操作
            </Typography>
            <Grid container spacing={1}>
              <Grid item xs={6}>
                <Button
                  fullWidth
                  variant="outlined"
                  size="small"
                  startIcon={<Code />}
                  onClick={() => {
                    setInputMessage('请帮我解释这段代码的功能');
                    setActiveTab(0);
                  }}
                >
                  代码解释
                </Button>
              </Grid>
              <Grid item xs={6}>
                <Button
                  fullWidth
                  variant="outlined"
                  size="small"
                  startIcon={<BugReport />}
                  onClick={() => {
                    setAnalysisType('syntax');
                    setActiveTab(1);
                  }}
                >
                  语法检查
                </Button>
              </Grid>
              <Grid item xs={6}>
                <Button
                  fullWidth
                  variant="outlined"
                  size="small"
                  startIcon={<Speed />}
                  onClick={() => {
                    setAnalysisType('performance');
                    setActiveTab(1);
                  }}
                >
                  性能优化
                </Button>
              </Grid>
              <Grid item xs={6}>
                <Button
                  fullWidth
                  variant="outlined"
                  size="small"
                  startIcon={<Style />}
                  onClick={() => {
                    setAnalysisType('style');
                    setActiveTab(1);
                  }}
                >
                  代码风格
                </Button>
              </Grid>
            </Grid>
          </Paper>

          {/* 最近历史 */}
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>
              最近历史
            </Typography>
            <List dense>
              {[...chatHistory.slice(0, 3), ...analysisHistory.slice(0, 2)]
                .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
                .slice(0, 5)
                .map((item, index) => (
                <ListItem key={index} button onClick={() => loadHistoryItem(item)}>
                  <ListItemIcon>
                    {item.type === 'chat' ? <SmartToy /> : <Code />}
                  </ListItemIcon>
                  <ListItemText
                    primary={item.title || (item.type === 'chat' ? '对话记录' : '代码分析')}
                    secondary={new Date(item.created_at).toLocaleDateString()}
                  />
                </ListItem>
              ))}
            </List>
            {(chatHistory.length > 0 || analysisHistory.length > 0) && (
              <Button size="small" onClick={() => setHistoryOpen(true)} fullWidth>
                查看全部历史
              </Button>
            )}
          </Paper>
        </Grid>
      </Grid>

      {/* 消息菜单 */}
      <Menu
        anchorEl={menuAnchor}
        open={Boolean(menuAnchor)}
        onClose={() => setMenuAnchor(null)}
      >
        <MenuItem onClick={copyMessage}>
          <ListItemIcon>
            <FileCopy fontSize="small" />
          </ListItemIcon>
          <ListItemText>复制内容</ListItemText>
        </MenuItem>
      </Menu>

      {/* 历史记录对话框 */}
      <Dialog open={historyOpen} onClose={() => setHistoryOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>历史记录</DialogTitle>
        <DialogContent>
          <Tabs value={0}>
            <Tab label={`对话记录 (${chatHistory.length})`} />
            <Tab label={`分析记录 (${analysisHistory.length})`} />
          </Tabs>
          {/* TODO: 实现历史记录详细视图 */}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setHistoryOpen(false)}>关闭</Button>
        </DialogActions>
      </Dialog>

      {/* 设置对话框 */}
      <Dialog open={settingsOpen} onClose={() => setSettingsOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>AI助手设置</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            AI助手设置功能正在开发中...
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSettingsOpen(false)}>关闭</Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
};

export default AIAssistant;