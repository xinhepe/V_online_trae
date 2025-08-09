import axios from 'axios';

// 创建axios实例
const api = axios.create({
  baseURL: process.env.REACT_APP_API_URL || 'http://localhost:3001/api',
  timeout: 30000, // 30秒超时
  headers: {
    'Content-Type': 'application/json',
  },
});

// 请求拦截器
api.interceptors.request.use(
  (config) => {
    // 添加认证token
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    
    // 添加请求时间戳（用于调试）
    config.metadata = { startTime: new Date() };
    
    // 记录请求日志
    console.log(`[API Request] ${config.method?.toUpperCase()} ${config.url}`, {
      params: config.params,
      data: config.data,
    });
    
    return config;
  },
  (error) => {
    console.error('[API Request Error]', error);
    return Promise.reject(error);
  }
);

// 响应拦截器
api.interceptors.response.use(
  (response) => {
    // 计算请求耗时
    const endTime = new Date();
    const duration = endTime - response.config.metadata.startTime;
    
    // 记录响应日志
    console.log(`[API Response] ${response.config.method?.toUpperCase()} ${response.config.url}`, {
      status: response.status,
      duration: `${duration}ms`,
      data: response.data,
    });
    
    return response;
  },
  (error) => {
    // 计算请求耗时
    if (error.config?.metadata?.startTime) {
      const endTime = new Date();
      const duration = endTime - error.config.metadata.startTime;
      console.error(`[API Error] ${error.config.method?.toUpperCase()} ${error.config.url}`, {
        status: error.response?.status,
        duration: `${duration}ms`,
        message: error.message,
        data: error.response?.data,
      });
    }
    
    // 处理特定错误状态
    if (error.response) {
      const { status, data } = error.response;
      
      switch (status) {
        case 401:
          // 未授权，清除token并跳转到登录页
          localStorage.removeItem('token');
          delete api.defaults.headers.common['Authorization'];
          
          // 避免在登录页面重复跳转
          if (!window.location.pathname.includes('/login')) {
            window.location.href = '/login';
          }
          break;
        
        case 403:
          // 权限不足
          console.warn('Access denied:', data.message);
          break;
        
        case 404:
          // 资源不存在
          console.warn('Resource not found:', data.message);
          break;
        
        case 429:
          // 请求过于频繁
          console.warn('Rate limit exceeded:', data.message);
          break;
        
        case 500:
        case 502:
        case 503:
        case 504:
          // 服务器错误
          console.error('Server error:', data.message);
          break;
        
        default:
          console.error('API error:', data.message);
      }
    } else if (error.request) {
      // 网络错误
      console.error('Network error:', error.message);
    } else {
      // 其他错误
      console.error('Request error:', error.message);
    }
    
    return Promise.reject(error);
  }
);

// API方法封装
export const apiMethods = {
  // 认证相关
  auth: {
    login: (credentials) => api.post('/auth/login', credentials),
    register: (userData) => api.post('/auth/register', userData),
    logout: () => api.post('/auth/logout'),
    me: () => api.get('/auth/me'),
    refresh: () => api.post('/auth/refresh'),
    changePassword: (passwordData) => api.put('/auth/change-password', passwordData),
    verify: (token) => api.post('/auth/verify', { token }),
  },
  
  // 用户相关
  users: {
    list: (params) => api.get('/users', { params }),
    get: (userId) => api.get(`/users/${userId}`),
    update: (userId, userData) => api.put(`/users/${userId}`, userData),
    updateProfile: (userData) => api.put('/users/profile', userData),
    updateRole: (userId, role) => api.put(`/users/${userId}/role`, { role }),
    updateMembership: (userId, membershipData) => api.put(`/users/${userId}/membership`, membershipData),
    delete: (userId) => api.delete(`/users/${userId}`),
    resetAIQuota: (userId) => api.post(`/users/${userId}/reset-ai-quota`),
  },
  
  // 项目相关
  projects: {
    list: (params) => api.get('/api/projects', { params }),
    get: (projectId) => api.get(`/api/projects/${projectId}`),
    create: (projectData) => api.post('/api/projects', projectData),
    update: (projectId, projectData) => api.put(`/api/projects/${projectId}`, projectData),
    delete: (projectId) => api.delete(`/api/projects/${projectId}`),
    duplicate: (projectId) => api.post(`/api/projects/${projectId}/duplicate`),
    clone: (projectId, data) => api.post(`/api/projects/${projectId}/clone`, data),
    export: (projectId) => api.get(`/api/projects/${projectId}/export`),
    import: (formData) => api.post('/api/projects/import', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    }),
    getShareInfo: (projectId) => api.get(`/api/projects/${projectId}/share`),
    getFiles: (projectId) => api.get(`/api/projects/${projectId}/files`),
    getTestbenches: (projectId) => api.get(`/api/projects/${projectId}/testbenches`),
  },
  
  // 文件相关
    files: {
      list: (projectId) => api.get(`/api/projects/${projectId}/files`),
      get: (projectId, fileId) => api.get(`/api/projects/${projectId}/files/${fileId}`),
      getContent: (fileId) => api.get(`/api/files/${fileId}/content`),
      create: (projectId, fileData) => api.post(`/api/projects/${projectId}/files`, fileData),
      update: (projectId, fileId, fileData) => api.put(`/api/projects/${projectId}/files/${fileId}`, fileData),
      delete: (projectId, fileId) => api.delete(`/api/projects/${projectId}/files/${fileId}`),
      rename: (projectId, fileId, data) => api.put(`/api/projects/${projectId}/files/${fileId}/rename`, data),
      move: (projectId, fileId, data) => api.put(`/api/projects/${projectId}/files/${fileId}/move`, data),
      upload: (projectId, formData) => api.post(`/api/projects/${projectId}/files/upload`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      }),
      download: (fileId) => api.get(`/api/files/${fileId}/download`, { responseType: 'blob' }),
      batchDelete: (projectId, fileIds) => api.delete(`/api/projects/${projectId}/files/batch`, { data: { file_ids: fileIds } })
    },
  
  // 编译相关
  compile: {
    start: (compileData) => api.post('/compile', compileData),
    getStatus: (compileId) => api.get(`/compile/${compileId}/status`),
    getHistory: (params) => api.get('/compile/history', { params }),
    delete: (compileId) => api.delete(`/compile/${compileId}`),
  },
  
  // 仿真相关
  simulation: {
    start: (simulationData) => api.post('/simulate', simulationData),
    getStatus: (simulationId) => api.get(`/simulate/${simulationId}/status`),
    getHistory: (params) => api.get('/simulate/simulations', { params }),
    downloadVCD: (simulationId) => api.get(`/simulate/${simulationId}/vcd`, {
      responseType: 'blob'
    }),
    delete: (simulationId) => api.delete(`/simulate/${simulationId}`),
  },
  
  // 波形相关
  waveform: {
    parse: (parseData) => api.post('/waveform/parse', parseData),
    getInfo: (simulationId) => api.get(`/waveform/info/${simulationId}`),
    generateImage: (imageData) => api.post('/waveform/generate-image', imageData),
    uploadVCD: (vcdData) => api.post('/waveform/upload-vcd', vcdData),
    compare: (compareData) => api.post('/waveform/compare', compareData),
  },
  
  // AI相关
  ai: {
    chat: (data) => api.post('/api/ai/chat', data),
    analyze: (data) => api.post('/api/ai/analyze', data),
    getHistory: (type, limit = 20) => api.get(`/api/ai/history?type=${type}&limit=${limit}`),
    getStats: () => api.get('/api/ai/stats')
  },
  
  // 代码转换相关
  convert: {
    convert: (convertData) => api.post('/convert', convertData),
    convertFile: (convertData) => api.post('/convert/convert-file', convertData),
    getStatus: (convertId) => api.get(`/convert/${convertId}/status`),
    getHistory: (params) => api.get('/convert/history', { params }),
    download: (convertId) => api.get(`/convert/${convertId}/download`, {
      responseType: 'blob'
    }),
    save: (convertId, saveData) => api.post(`/convert/${convertId}/save`, saveData),
    delete: (convertId) => api.delete(`/convert/${convertId}`),
    getSupportedConversions: () => api.get('/convert/supported-conversions'),
  },

  // 代码转换相关
  codeConversion: {
    convert: (conversionData) => api.post('/api/conversion/convert', conversionData),
    getHistory: (limit = 20) => api.get(`/api/conversion/history?limit=${limit}`),
    getStats: () => api.get('/api/conversion/stats'),
    getStatus: (jobId) => api.get(`/api/conversion/status/${jobId}`),
    deleteHistory: (historyId) => api.delete(`/api/conversion/history/${historyId}`)
  },

  // 仪表板相关
  dashboard: {
    getStats: () => api.get('/api/dashboard/stats'),
    getActivities: (limit = 10) => api.get(`/api/dashboard/activities?limit=${limit}`)
  },

  // 系统相关
  system: {
    getStatus: () => api.get('/api/system/status')
  },

  // 管理员相关
  admin: {
    getDashboard: () => api.get('/admin/dashboard'),
    getStats: () => api.get('/admin/stats'),
    getSystemStats: () => api.get('/admin/system/stats'),
    getSettings: () => api.get('/admin/settings'),
    updateSettings: (settings) => api.put('/admin/settings', settings),
    userAction: (userId, action) => api.post(`/admin/users/${userId}/${action}`),
  },

  // 编译相关
  compile: {
    start: (compileData) => api.post(`/projects/${compileData.projectId}/compile`, compileData),
    getStatus: (jobId) => api.get(`/compile/status/${jobId}`),
    getHistory: (projectId) => api.get(`/projects/${projectId}/compile/history`),
    stop: (jobId) => api.post(`/compile/${jobId}/stop`),
  },

  // 仿真相关
  simulate: {
    start: (simulateData) => api.post(`/projects/${simulateData.projectId}/simulate`, simulateData),
    getStatus: (jobId) => api.get(`/simulation/status/${jobId}`),
    getHistory: (projectId) => api.get(`/projects/${projectId}/simulation/history`),
    stop: (projectId) => api.post(`/projects/${projectId}/simulation/stop`),
    downloadResults: (projectId) => api.get(`/projects/${projectId}/simulation/download`, { responseType: 'blob' }),
  },
};

// 工具函数
export const apiUtils = {
  // 处理文件下载
  downloadFile: (response, filename) => {
    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
  
  // 处理错误消息
  getErrorMessage: (error) => {
    if (error.response?.data?.message) {
      return error.response.data.message;
    }
    if (error.message) {
      return error.message;
    }
    return '未知错误';
  },
  
  // 检查网络连接
  checkConnection: async () => {
    try {
      await api.get('/health', { timeout: 5000 });
      return true;
    } catch (error) {
      return false;
    }
  },
  
  // 重试请求
  retryRequest: async (requestFn, maxRetries = 3, delay = 1000) => {
    for (let i = 0; i < maxRetries; i++) {
      try {
        return await requestFn();
      } catch (error) {
        if (i === maxRetries - 1) {
          throw error;
        }
        await new Promise(resolve => setTimeout(resolve, delay * Math.pow(2, i)));
      }
    }
  },
};

export default api;