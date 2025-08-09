import React, { createContext, useContext, useReducer, useEffect } from 'react';
import api, { apiMethods } from '../services/api';
import { showNotification } from './NotificationContext';

// 创建认证上下文
const AuthContext = createContext();

// 认证状态的初始值
const initialState = {
  user: null,
  token: localStorage.getItem('token'),
  isAuthenticated: false,
  isLoading: true,
  error: null,
};

// 认证状态的reducer
function authReducer(state, action) {
  switch (action.type) {
    case 'AUTH_START':
      return {
        ...state,
        isLoading: true,
        error: null,
      };
    
    case 'AUTH_SUCCESS':
      return {
        ...state,
        user: action.payload.user,
        token: action.payload.token,
        isAuthenticated: true,
        isLoading: false,
        error: null,
      };
    
    case 'AUTH_FAILURE':
      return {
        ...state,
        user: null,
        token: null,
        isAuthenticated: false,
        isLoading: false,
        error: action.payload,
      };
    
    case 'LOGOUT':
      return {
        ...state,
        user: null,
        token: null,
        isAuthenticated: false,
        isLoading: false,
        error: null,
      };
    
    case 'UPDATE_USER':
      return {
        ...state,
        user: { ...state.user, ...action.payload },
      };
    
    case 'CLEAR_ERROR':
      return {
        ...state,
        error: null,
      };
    
    case 'SET_LOADING':
      return {
        ...state,
        isLoading: action.payload,
      };
    
    default:
      return state;
  }
}

// 认证提供者组件
export function AuthProvider({ children }) {
  const [state, dispatch] = useReducer(authReducer, initialState);

  // 检查用户是否已登录
  useEffect(() => {
    const checkAuth = async () => {
      const token = localStorage.getItem('token');
      if (token) {
        try {
          // 设置API默认token
          api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
          
          // 验证token并获取用户信息
          const response = await api.get('/auth/me');
          
          dispatch({
            type: 'AUTH_SUCCESS',
            payload: {
              user: response.data.data.user,
              token,
            },
          });
        } catch (error) {
          console.error('Token validation failed:', error);
          localStorage.removeItem('token');
          delete api.defaults.headers.common['Authorization'];
          dispatch({ type: 'AUTH_FAILURE', payload: 'Token expired' });
        }
      } else {
        dispatch({ type: 'SET_LOADING', payload: false });
      }
    };

    checkAuth();
  }, []);

  // 登录函数
  const login = async (credentials) => {
    dispatch({ type: 'AUTH_START' });
    
    try {
      const response = await api.post('/auth/login', credentials);
      const { user, token } = response.data.data;
      
      // 保存token到localStorage
      localStorage.setItem('token', token);
      
      // 设置API默认token
      api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      
      dispatch({
        type: 'AUTH_SUCCESS',
        payload: { user, token },
      });
      
      showNotification('登录成功', 'success');
      return { success: true };
    } catch (error) {
      const errorMessage = error.response?.data?.message || '登录失败';
      dispatch({ type: 'AUTH_FAILURE', payload: errorMessage });
      showNotification(errorMessage, 'error');
      return { success: false, error: errorMessage };
    }
  };

  // 注册函数
  const register = async (userData) => {
    dispatch({ type: 'AUTH_START' });
    
    try {
      const response = await api.post('/auth/register', userData);
      const { user, token } = response.data.data;
      
      // 保存token到localStorage
      localStorage.setItem('token', token);
      
      // 设置API默认token
      api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      
      dispatch({
        type: 'AUTH_SUCCESS',
        payload: { user, token },
      });
      
      showNotification('注册成功', 'success');
      return { success: true };
    } catch (error) {
      const errorMessage = error.response?.data?.message || '注册失败';
      dispatch({ type: 'AUTH_FAILURE', payload: errorMessage });
      showNotification(errorMessage, 'error');
      return { success: false, error: errorMessage };
    }
  };

  // 登出函数
  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      // 清除本地存储
      localStorage.removeItem('token');
      
      // 清除API默认token
      delete api.defaults.headers.common['Authorization'];
      
      dispatch({ type: 'LOGOUT' });
      showNotification('已退出登录', 'info');
    }
  };

  // 更新用户信息
  const updateUser = async (userData) => {
    try {
      const response = await api.put('/users/profile', userData);
      const updatedUser = response.data.data.user;
      
      dispatch({
        type: 'UPDATE_USER',
        payload: updatedUser,
      });
      
      showNotification('用户信息更新成功', 'success');
      return { success: true, user: updatedUser };
    } catch (error) {
      const errorMessage = error.response?.data?.message || '更新失败';
      showNotification(errorMessage, 'error');
      return { success: false, error: errorMessage };
    }
  };

  // 修改密码
  const changePassword = async (passwordData) => {
    try {
      await api.put('/auth/change-password', passwordData);
      showNotification('密码修改成功', 'success');
      return { success: true };
    } catch (error) {
      const errorMessage = error.response?.data?.message || '密码修改失败';
      showNotification(errorMessage, 'error');
      return { success: false, error: errorMessage };
    }
  };

  // 刷新token
  const refreshToken = async () => {
    try {
      const response = await api.post('/auth/refresh');
      const { token } = response.data.data;
      
      // 更新localStorage
      localStorage.setItem('token', token);
      
      // 更新API默认token
      api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      
      dispatch({
        type: 'UPDATE_USER',
        payload: { token },
      });
      
      return { success: true };
    } catch (error) {
      console.error('Token refresh failed:', error);
      logout();
      return { success: false };
    }
  };

  // 检查用户权限
  const hasPermission = (permission) => {
    if (!state.user) return false;
    
    // 管理员拥有所有权限
    if (state.user.role === 'admin') return true;
    
    // 检查具体权限
    switch (permission) {
      case 'admin':
        return state.user.role === 'admin';
      case 'member':
        return state.user.is_member || state.user.role === 'admin';
      case 'ai_access':
        return state.user.is_member || state.user.role === 'admin';
      default:
        return true;
    }
  };

  // 检查AI配额
  const checkAIQuota = () => {
    if (!state.user) return { hasQuota: false, remaining: 0 };
    
    const dailyLimit = state.user.is_member ? 100 : 10;
    const used = state.user.ai_quota_used || 0;
    const remaining = Math.max(0, dailyLimit - used);
    
    return {
      hasQuota: remaining > 0,
      remaining,
      dailyLimit,
      used,
    };
  };

  // 清除错误
  const clearError = () => {
    dispatch({ type: 'CLEAR_ERROR' });
  };

  // 上下文值
  const value = {
    // 状态
    user: state.user,
    token: state.token,
    isAuthenticated: state.isAuthenticated,
    isLoading: state.isLoading,
    error: state.error,
    
    // 方法
    login,
    register,
    logout,
    updateUser,
    changePassword,
    refreshToken,
    hasPermission,
    checkAIQuota,
    clearError,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

// 使用认证上下文的Hook
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

// 导出上下文（用于测试）
export { AuthContext };