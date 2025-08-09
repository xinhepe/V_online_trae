import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Box, CircularProgress, Typography } from '@mui/material';
import { useAuth } from '../../contexts/AuthContext';

// 加载组件
const LoadingComponent = () => (
  <Box
    display="flex"
    flexDirection="column"
    justifyContent="center"
    alignItems="center"
    minHeight="100vh"
    bgcolor="background.default"
  >
    <CircularProgress size={60} thickness={4} />
    <Typography variant="h6" sx={{ mt: 2, color: 'text.secondary' }}>
      正在验证身份...
    </Typography>
  </Box>
);

// 受保护的路由组件
function ProtectedRoute({ 
  children, 
  requireRole = null, 
  requireMembership = false,
  requirePermission = null,
  fallback = null 
}) {
  const { isAuthenticated, isLoading, user, hasPermission } = useAuth();
  const location = useLocation();

  // 如果正在加载，显示加载组件
  if (isLoading) {
    return <LoadingComponent />;
  }

  // 如果未认证，重定向到登录页面
  if (!isAuthenticated) {
    return (
      <Navigate 
        to="/login" 
        state={{ from: location }} 
        replace 
      />
    );
  }

  // 如果需要特定角色
  if (requireRole && user?.role !== requireRole) {
    // 如果是管理员权限要求，但用户不是管理员
    if (requireRole === 'admin' && user?.role !== 'admin') {
      return (
        <Navigate 
          to="/403" 
          state={{ 
            message: '您没有访问此页面的权限',
            requiredRole: requireRole,
            userRole: user?.role 
          }} 
          replace 
        />
      );
    }
    
    // 其他角色要求
    return (
      <Navigate 
        to="/403" 
        state={{ 
          message: `需要 ${requireRole} 权限才能访问此页面`,
          requiredRole: requireRole,
          userRole: user?.role 
        }} 
        replace 
      />
    );
  }

  // 如果需要会员权限
  if (requireMembership && !user?.is_member && user?.role !== 'admin') {
    return (
      <Navigate 
        to="/membership" 
        state={{ 
          message: '此功能需要会员权限',
          from: location 
        }} 
        replace 
      />
    );
  }

  // 如果需要特定权限
  if (requirePermission && !hasPermission(requirePermission)) {
    return (
      <Navigate 
        to="/403" 
        state={{ 
          message: `需要 ${requirePermission} 权限才能访问此页面`,
          requiredPermission: requirePermission 
        }} 
        replace 
      />
    );
  }

  // 如果所有检查都通过，渲染子组件
  return children;
}

// 权限检查Hook
export function usePermissionCheck() {
  const { user, hasPermission } = useAuth();

  const checkPermission = (permission) => {
    return hasPermission(permission);
  };

  const checkRole = (role) => {
    if (!user) return false;
    return user.role === role || user.role === 'admin';
  };

  const checkMembership = () => {
    if (!user) return false;
    return user.is_member || user.role === 'admin';
  };

  const checkAIAccess = () => {
    if (!user) return false;
    return user.is_member || user.role === 'admin';
  };

  return {
    checkPermission,
    checkRole,
    checkMembership,
    checkAIAccess,
    isAdmin: user?.role === 'admin',
    isMember: user?.is_member || user?.role === 'admin',
    user,
  };
}

// 条件渲染组件
export function ConditionalRender({ 
  condition, 
  requireRole = null,
  requireMembership = false,
  requirePermission = null,
  children,
  fallback = null 
}) {
  const { user, hasPermission } = useAuth();

  // 自定义条件
  if (condition !== undefined) {
    return condition ? children : fallback;
  }

  // 角色检查
  if (requireRole) {
    const hasRole = user?.role === requireRole || user?.role === 'admin';
    return hasRole ? children : fallback;
  }

  // 会员检查
  if (requireMembership) {
    const isMember = user?.is_member || user?.role === 'admin';
    return isMember ? children : fallback;
  }

  // 权限检查
  if (requirePermission) {
    const hasRequiredPermission = hasPermission(requirePermission);
    return hasRequiredPermission ? children : fallback;
  }

  // 默认渲染
  return children;
}

// 管理员专用组件
export function AdminOnly({ children, fallback = null }) {
  return (
    <ConditionalRender requireRole="admin" fallback={fallback}>
      {children}
    </ConditionalRender>
  );
}

// 会员专用组件
export function MemberOnly({ children, fallback = null }) {
  return (
    <ConditionalRender requireMembership={true} fallback={fallback}>
      {children}
    </ConditionalRender>
  );
}

// 权限按钮组件
export function PermissionButton({ 
  requireRole = null,
  requireMembership = false,
  requirePermission = null,
  children,
  disabled = false,
  ...props 
}) {
  const { user, hasPermission } = useAuth();

  let hasAccess = true;

  // 检查角色
  if (requireRole) {
    hasAccess = hasAccess && (user?.role === requireRole || user?.role === 'admin');
  }

  // 检查会员
  if (requireMembership) {
    hasAccess = hasAccess && (user?.is_member || user?.role === 'admin');
  }

  // 检查权限
  if (requirePermission) {
    hasAccess = hasAccess && hasPermission(requirePermission);
  }

  return React.cloneElement(children, {
    ...props,
    disabled: disabled || !hasAccess,
  });
}

export default ProtectedRoute;