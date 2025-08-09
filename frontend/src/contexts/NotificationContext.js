import React, { createContext, useContext, useReducer, useCallback } from 'react';
import { Snackbar, Alert, AlertTitle } from '@mui/material';

// 创建通知上下文
const NotificationContext = createContext();

// 通知状态的初始值
const initialState = {
  notifications: [],
  nextId: 1,
};

// 通知状态的reducer
function notificationReducer(state, action) {
  switch (action.type) {
    case 'ADD_NOTIFICATION':
      return {
        ...state,
        notifications: [
          ...state.notifications,
          {
            id: state.nextId,
            ...action.payload,
            timestamp: Date.now(),
          },
        ],
        nextId: state.nextId + 1,
      };
    
    case 'REMOVE_NOTIFICATION':
      return {
        ...state,
        notifications: state.notifications.filter(
          notification => notification.id !== action.payload
        ),
      };
    
    case 'CLEAR_ALL_NOTIFICATIONS':
      return {
        ...state,
        notifications: [],
      };
    
    default:
      return state;
  }
}

// 全局通知函数（可以在组件外使用）
let globalDispatch = null;

export const showNotification = (message, severity = 'info', options = {}) => {
  if (globalDispatch) {
    globalDispatch({
      type: 'ADD_NOTIFICATION',
      payload: {
        message,
        severity,
        autoHideDuration: 6000,
        ...options,
      },
    });
  }
};

export const showSuccess = (message, options = {}) => {
  showNotification(message, 'success', options);
};

export const showError = (message, options = {}) => {
  showNotification(message, 'error', { autoHideDuration: 8000, ...options });
};

export const showWarning = (message, options = {}) => {
  showNotification(message, 'warning', { autoHideDuration: 7000, ...options });
};

export const showInfo = (message, options = {}) => {
  showNotification(message, 'info', options);
};

// 通知提供者组件
export function NotificationProvider({ children }) {
  const [state, dispatch] = useReducer(notificationReducer, initialState);

  // 设置全局dispatch
  React.useEffect(() => {
    globalDispatch = dispatch;
    return () => {
      globalDispatch = null;
    };
  }, [dispatch]);

  // 添加通知
  const addNotification = useCallback((message, severity = 'info', options = {}) => {
    dispatch({
      type: 'ADD_NOTIFICATION',
      payload: {
        message,
        severity,
        autoHideDuration: 6000,
        ...options,
      },
    });
  }, []);

  // 移除通知
  const removeNotification = useCallback((id) => {
    dispatch({
      type: 'REMOVE_NOTIFICATION',
      payload: id,
    });
  }, []);

  // 清除所有通知
  const clearAllNotifications = useCallback(() => {
    dispatch({ type: 'CLEAR_ALL_NOTIFICATIONS' });
  }, []);

  // 处理通知关闭
  const handleClose = useCallback((event, reason, notificationId) => {
    if (reason === 'clickaway') {
      return;
    }
    removeNotification(notificationId);
  }, [removeNotification]);

  // 上下文值
  const value = {
    notifications: state.notifications,
    addNotification,
    removeNotification,
    clearAllNotifications,
    showNotification: addNotification,
    showSuccess: (message, options) => addNotification(message, 'success', options),
    showError: (message, options) => addNotification(message, 'error', { autoHideDuration: 8000, ...options }),
    showWarning: (message, options) => addNotification(message, 'warning', { autoHideDuration: 7000, ...options }),
    showInfo: (message, options) => addNotification(message, 'info', options),
  };

  return (
    <NotificationContext.Provider value={value}>
      {children}
      
      {/* 渲染通知 */}
      {state.notifications.map((notification) => (
        <Snackbar
          key={notification.id}
          open={true}
          autoHideDuration={notification.autoHideDuration}
          onClose={(event, reason) => handleClose(event, reason, notification.id)}
          anchorOrigin={{
            vertical: notification.vertical || 'top',
            horizontal: notification.horizontal || 'right',
          }}
          sx={{
            mt: notification.vertical === 'top' ? 8 : 0,
            mb: notification.vertical === 'bottom' ? 2 : 0,
          }}
        >
          <Alert
            onClose={() => removeNotification(notification.id)}
            severity={notification.severity}
            variant={notification.variant || 'filled'}
            sx={{
              width: '100%',
              minWidth: 300,
              maxWidth: 500,
            }}
          >
            {notification.title && (
              <AlertTitle>{notification.title}</AlertTitle>
            )}
            {notification.message}
          </Alert>
        </Snackbar>
      ))}
    </NotificationContext.Provider>
  );
}

// 使用通知上下文的Hook
export function useNotification() {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotification must be used within a NotificationProvider');
  }
  return context;
}

// 导出上下文（用于测试）
export { NotificationContext };