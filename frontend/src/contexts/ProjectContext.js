import React, { createContext, useContext, useReducer, useCallback } from 'react';
import { apiMethods } from '../services/api';
import { showNotification } from './NotificationContext';

// 创建项目上下文
const ProjectContext = createContext();

// 项目状态的初始值
const initialState = {
  projects: [],
  currentProject: null,
  files: [],
  currentFile: null,
  isLoading: false,
  error: null,
  pagination: {
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  },
  filters: {
    search: '',
    language: '',
    isPublic: null,
  },
};

// 项目状态的reducer
function projectReducer(state, action) {
  switch (action.type) {
    case 'SET_LOADING':
      return {
        ...state,
        isLoading: action.payload,
      };
    
    case 'SET_ERROR':
      return {
        ...state,
        error: action.payload,
        isLoading: false,
      };
    
    case 'CLEAR_ERROR':
      return {
        ...state,
        error: null,
      };
    
    case 'SET_PROJECTS':
      return {
        ...state,
        projects: action.payload.projects,
        pagination: action.payload.pagination,
        isLoading: false,
        error: null,
      };
    
    case 'ADD_PROJECT':
      return {
        ...state,
        projects: [action.payload, ...state.projects],
      };
    
    case 'UPDATE_PROJECT':
      return {
        ...state,
        projects: state.projects.map(project =>
          project.id === action.payload.id ? action.payload : project
        ),
        currentProject: state.currentProject?.id === action.payload.id
          ? action.payload
          : state.currentProject,
      };
    
    case 'DELETE_PROJECT':
      return {
        ...state,
        projects: state.projects.filter(project => project.id !== action.payload),
        currentProject: state.currentProject?.id === action.payload
          ? null
          : state.currentProject,
      };
    
    case 'SET_CURRENT_PROJECT':
      return {
        ...state,
        currentProject: action.payload,
      };
    
    case 'SET_FILES':
      return {
        ...state,
        files: action.payload,
        isLoading: false,
        error: null,
      };
    
    case 'ADD_FILE':
      return {
        ...state,
        files: [...state.files, action.payload],
      };
    
    case 'UPDATE_FILE':
      return {
        ...state,
        files: state.files.map(file =>
          file.id === action.payload.id ? action.payload : file
        ),
        currentFile: state.currentFile?.id === action.payload.id
          ? action.payload
          : state.currentFile,
      };
    
    case 'DELETE_FILE':
      return {
        ...state,
        files: state.files.filter(file => file.id !== action.payload),
        currentFile: state.currentFile?.id === action.payload
          ? null
          : state.currentFile,
      };
    
    case 'SET_CURRENT_FILE':
      return {
        ...state,
        currentFile: action.payload,
      };
    
    case 'SET_FILTERS':
      return {
        ...state,
        filters: { ...state.filters, ...action.payload },
      };
    
    case 'SET_PAGINATION':
      return {
        ...state,
        pagination: { ...state.pagination, ...action.payload },
      };
    
    default:
      return state;
  }
}

// 项目提供者组件
export function ProjectProvider({ children }) {
  const [state, dispatch] = useReducer(projectReducer, initialState);

  // 获取项目列表
  const fetchProjects = useCallback(async (options = {}) => {
    dispatch({ type: 'SET_LOADING', payload: true });
    
    try {
      const params = {
        page: state.pagination.page,
        limit: state.pagination.limit,
        ...state.filters,
        ...options,
      };
      
      // 移除空值
      Object.keys(params).forEach(key => {
        if (params[key] === '' || params[key] === null || params[key] === undefined) {
          delete params[key];
        }
      });
      
      const response = await apiMethods.projects.list(params);
      const { projects, pagination } = response.data.data;
      
      dispatch({
        type: 'SET_PROJECTS',
        payload: { projects, pagination },
      });
      
      return { success: true, data: { projects, pagination } };
    } catch (error) {
      const errorMessage = error.response?.data?.message || '获取项目列表失败';
      dispatch({ type: 'SET_ERROR', payload: errorMessage });
      return { success: false, error: errorMessage };
    }
  }, [state.pagination.page, state.pagination.limit, state.filters]);

  // 获取单个项目
  const fetchProject = useCallback(async (projectId) => {
    dispatch({ type: 'SET_LOADING', payload: true });
    
    try {
      const response = await apiMethods.projects.get(projectId);
      const project = response.data.data.project;
      
      dispatch({ type: 'SET_CURRENT_PROJECT', payload: project });
      dispatch({ type: 'SET_LOADING', payload: false });
      
      return { success: true, data: project };
    } catch (error) {
      const errorMessage = error.response?.data?.message || '获取项目详情失败';
      dispatch({ type: 'SET_ERROR', payload: errorMessage });
      return { success: false, error: errorMessage };
    }
  }, []);

  // 创建项目
  const createProject = useCallback(async (projectData) => {
    dispatch({ type: 'SET_LOADING', payload: true });
    
    try {
      const response = await apiMethods.projects.create(projectData);
      const project = response.data.data.project;
      
      dispatch({ type: 'ADD_PROJECT', payload: project });
      dispatch({ type: 'SET_LOADING', payload: false });
      
      showNotification('项目创建成功', 'success');
      return { success: true, data: project };
    } catch (error) {
      const errorMessage = error.response?.data?.message || '创建项目失败';
      dispatch({ type: 'SET_ERROR', payload: errorMessage });
      showNotification(errorMessage, 'error');
      return { success: false, error: errorMessage };
    }
  }, []);

  // 更新项目
  const updateProject = useCallback(async (projectId, projectData) => {
    try {
      const response = await apiMethods.projects.update(projectId, projectData);
      const project = response.data.data.project;
      
      dispatch({ type: 'UPDATE_PROJECT', payload: project });
      
      showNotification('项目更新成功', 'success');
      return { success: true, data: project };
    } catch (error) {
      const errorMessage = error.response?.data?.message || '更新项目失败';
      showNotification(errorMessage, 'error');
      return { success: false, error: errorMessage };
    }
  }, []);

  // 删除项目
  const deleteProject = useCallback(async (projectId) => {
    try {
      await apiMethods.projects.delete(projectId);
      
      dispatch({ type: 'DELETE_PROJECT', payload: projectId });
      
      showNotification('项目删除成功', 'success');
      return { success: true };
    } catch (error) {
      const errorMessage = error.response?.data?.message || '删除项目失败';
      showNotification(errorMessage, 'error');
      return { success: false, error: errorMessage };
    }
  }, []);

  // 克隆项目
  const cloneProject = useCallback(async (projectId, newName) => {
    dispatch({ type: 'SET_LOADING', payload: true });
    
    try {
      const response = await apiMethods.projects.clone(projectId, {
        name: newName,
      });
      const project = response.data.data.project;
      
      dispatch({ type: 'ADD_PROJECT', payload: project });
      dispatch({ type: 'SET_LOADING', payload: false });
      
      showNotification('项目克隆成功', 'success');
      return { success: true, data: project };
    } catch (error) {
      const errorMessage = error.response?.data?.message || '克隆项目失败';
      dispatch({ type: 'SET_ERROR', payload: errorMessage });
      showNotification(errorMessage, 'error');
      return { success: false, error: errorMessage };
    }
  }, []);

  // 获取项目文件列表
  const fetchFiles = useCallback(async (projectId) => {
    dispatch({ type: 'SET_LOADING', payload: true });
    
    try {
      const response = await apiMethods.files.list(projectId);
      const files = response.data.data.files;
      
      dispatch({ type: 'SET_FILES', payload: files });
      
      return { success: true, data: files };
    } catch (error) {
      const errorMessage = error.response?.data?.message || '获取文件列表失败';
      dispatch({ type: 'SET_ERROR', payload: errorMessage });
      return { success: false, error: errorMessage };
    }
  }, []);

  // 获取文件内容
  const fetchFile = useCallback(async (projectId, fileId) => {
    try {
      const response = await apiMethods.files.get(projectId, fileId);
      const file = response.data.data.file;
      
      dispatch({ type: 'SET_CURRENT_FILE', payload: file });
      
      return { success: true, data: file };
    } catch (error) {
      const errorMessage = error.response?.data?.message || '获取文件内容失败';
      showNotification(errorMessage, 'error');
      return { success: false, error: errorMessage };
    }
  }, []);

  // 创建文件
  const createFile = useCallback(async (projectId, fileData) => {
    try {
      const response = await apiMethods.files.create(projectId, fileData);
      const file = response.data.data.file;
      
      dispatch({ type: 'ADD_FILE', payload: file });
      
      showNotification('文件创建成功', 'success');
      return { success: true, data: file };
    } catch (error) {
      const errorMessage = error.response?.data?.message || '创建文件失败';
      showNotification(errorMessage, 'error');
      return { success: false, error: errorMessage };
    }
  }, []);

  // 更新文件
  const updateFile = useCallback(async (projectId, fileId, fileData) => {
    try {
      const response = await apiMethods.files.update(projectId, fileId, fileData);
      const file = response.data.data.file;
      
      dispatch({ type: 'UPDATE_FILE', payload: file });
      
      return { success: true, data: file };
    } catch (error) {
      const errorMessage = error.response?.data?.message || '更新文件失败';
      showNotification(errorMessage, 'error');
      return { success: false, error: errorMessage };
    }
  }, []);

  // 删除文件
  const deleteFile = useCallback(async (projectId, fileId) => {
    try {
      await apiMethods.files.delete(projectId, fileId);
      
      dispatch({ type: 'DELETE_FILE', payload: fileId });
      
      showNotification('文件删除成功', 'success');
      return { success: true };
    } catch (error) {
      const errorMessage = error.response?.data?.message || '删除文件失败';
      showNotification(errorMessage, 'error');
      return { success: false, error: errorMessage };
    }
  }, []);

  // 重命名文件
  const renameFile = useCallback(async (projectId, fileId, newName) => {
    try {
      const response = await apiMethods.files.rename(projectId, fileId, {
        new_name: newName,
      });
      const file = response.data.data.file;
      
      dispatch({ type: 'UPDATE_FILE', payload: file });
      
      showNotification('文件重命名成功', 'success');
      return { success: true, data: file };
    } catch (error) {
      const errorMessage = error.response?.data?.message || '重命名文件失败';
      showNotification(errorMessage, 'error');
      return { success: false, error: errorMessage };
    }
  }, []);

  // 移动文件
  const moveFile = useCallback(async (projectId, fileId, newFolder) => {
    try {
      const response = await apiMethods.files.move(projectId, fileId, {
        new_folder: newFolder,
      });
      const file = response.data.data.file;
      
      dispatch({ type: 'UPDATE_FILE', payload: file });
      
      showNotification('文件移动成功', 'success');
      return { success: true, data: file };
    } catch (error) {
      const errorMessage = error.response?.data?.message || '移动文件失败';
      showNotification(errorMessage, 'error');
      return { success: false, error: errorMessage };
    }
  }, []);

  // 上传文件
  const uploadFile = useCallback(async (projectId, formData) => {
    try {
      const response = await apiMethods.files.upload(projectId, formData);
      const file = response.data.data.file;
      
      dispatch({ type: 'ADD_FILE', payload: file });
      
      showNotification('文件上传成功', 'success');
      return { success: true, data: file };
    } catch (error) {
      const errorMessage = error.response?.data?.message || '上传文件失败';
      showNotification(errorMessage, 'error');
      return { success: false, error: errorMessage };
    }
  }, []);

  // 设置过滤器
  const setFilters = useCallback((filters) => {
    dispatch({ type: 'SET_FILTERS', payload: filters });
  }, []);

  // 设置分页
  const setPagination = useCallback((pagination) => {
    dispatch({ type: 'SET_PAGINATION', payload: pagination });
  }, []);

  // 清除错误
  const clearError = useCallback(() => {
    dispatch({ type: 'CLEAR_ERROR' });
  }, []);

  // 清除当前项目
  const clearCurrentProject = useCallback(() => {
    dispatch({ type: 'SET_CURRENT_PROJECT', payload: null });
  }, []);

  // 清除当前文件
  const clearCurrentFile = useCallback(() => {
    dispatch({ type: 'SET_CURRENT_FILE', payload: null });
  }, []);

  // 上下文值
  const value = {
    // 状态
    projects: state.projects,
    currentProject: state.currentProject,
    files: state.files,
    currentFile: state.currentFile,
    isLoading: state.isLoading,
    error: state.error,
    pagination: state.pagination,
    filters: state.filters,
    
    // 项目方法
    fetchProjects,
    fetchProject,
    createProject,
    updateProject,
    deleteProject,
    cloneProject,
    
    // 文件方法
    fetchFiles,
    fetchFile,
    createFile,
    updateFile,
    deleteFile,
    renameFile,
    moveFile,
    uploadFile,
    
    // 工具方法
    setFilters,
    setPagination,
    clearError,
    clearCurrentProject,
    clearCurrentFile,
  };

  return (
    <ProjectContext.Provider value={value}>
      {children}
    </ProjectContext.Provider>
  );
}

// 使用项目上下文的Hook
export function useProject() {
  const context = useContext(ProjectContext);
  if (!context) {
    throw new Error('useProject must be used within a ProjectProvider');
  }
  return context;
}

// 导出上下文（用于测试）
export { ProjectContext };