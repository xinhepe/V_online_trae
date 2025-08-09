import React from 'react';
import {
  Menu,
  MenuItem,
  ListItemIcon,
  ListItemText,
  Divider,
  Typography,
  Box,
  Avatar,
  Chip,
} from '@mui/material';
import {
  AccountCircle as ProfileIcon,
  Settings as SettingsIcon,
  Help as HelpIcon,
  Logout as LogoutIcon,
  AdminPanelSettings as AdminIcon,
  Star as MemberIcon,
  Security as SecurityIcon,
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';

function UserMenu({ anchorEl, open, onClose, onLogout, user }) {
  const navigate = useNavigate();
  const { hasPermission } = useAuth();

  const handleMenuItemClick = (action) => {
    onClose();
    
    switch (action) {
      case 'profile':
        navigate('/profile');
        break;
      case 'settings':
        navigate('/settings');
        break;
      case 'admin':
        navigate('/admin');
        break;
      case 'help':
        navigate('/help');
        break;
      case 'logout':
        onLogout();
        break;
      default:
        break;
    }
  };

  const formatMembershipExpiry = (expiryDate) => {
    if (!expiryDate) return null;
    
    const expiry = new Date(expiryDate);
    const now = new Date();
    const diffTime = expiry - now;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays <= 0) {
      return '已过期';
    } else if (diffDays <= 7) {
      return `${diffDays}天后过期`;
    } else {
      return expiry.toLocaleDateString('zh-CN');
    }
  };

  return (
    <Menu
      anchorEl={anchorEl}
      open={open}
      onClose={onClose}
      onClick={onClose}
      PaperProps={{
        elevation: 3,
        sx: {
          overflow: 'visible',
          filter: 'drop-shadow(0px 2px 8px rgba(0,0,0,0.32))',
          mt: 1.5,
          minWidth: 280,
          '&:before': {
            content: '""',
            display: 'block',
            position: 'absolute',
            top: 0,
            right: 14,
            width: 10,
            height: 10,
            bgcolor: 'background.paper',
            transform: 'translateY(-50%) rotate(45deg)',
            zIndex: 0,
          },
        },
      }}
      transformOrigin={{ horizontal: 'right', vertical: 'top' }}
      anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
    >
      {/* 用户信息头部 */}
      <Box sx={{ px: 2, py: 1.5, borderBottom: 1, borderColor: 'divider' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Avatar
            src={user?.avatar}
            sx={{ width: 48, height: 48 }}
          >
            {user?.username?.charAt(0).toUpperCase()}
          </Avatar>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="subtitle1" noWrap sx={{ fontWeight: 600 }}>
              {user?.username}
            </Typography>
            <Typography variant="body2" color="text.secondary" noWrap>
              {user?.email}
            </Typography>
            <Box sx={{ display: 'flex', gap: 0.5, mt: 0.5 }}>
              {/* 角色标签 */}
              <Chip
                label={user?.role === 'admin' ? '管理员' : '用户'}
                size="small"
                color={user?.role === 'admin' ? 'error' : 'default'}
                variant="outlined"
                sx={{ height: 20, fontSize: '0.7rem' }}
              />
              
              {/* 会员标签 */}
              {user?.is_member && (
                <Chip
                  label="会员"
                  size="small"
                  color="primary"
                  variant="filled"
                  icon={<MemberIcon sx={{ fontSize: '0.8rem' }} />}
                  sx={{ height: 20, fontSize: '0.7rem' }}
                />
              )}
            </Box>
            
            {/* 会员到期时间 */}
            {user?.is_member && user?.member_expires_at && (
              <Typography variant="caption" color="text.secondary">
                会员到期: {formatMembershipExpiry(user.member_expires_at)}
              </Typography>
            )}
          </Box>
        </Box>
      </Box>

      {/* 菜单项 */}
      <MenuItem onClick={() => handleMenuItemClick('profile')}>
        <ListItemIcon>
          <ProfileIcon fontSize="small" />
        </ListItemIcon>
        <ListItemText>
          个人资料
        </ListItemText>
      </MenuItem>

      <MenuItem onClick={() => handleMenuItemClick('settings')}>
        <ListItemIcon>
          <SettingsIcon fontSize="small" />
        </ListItemIcon>
        <ListItemText>
          账户设置
        </ListItemText>
      </MenuItem>

      {/* 管理员菜单 */}
      {hasPermission('admin') && (
        <>
          <Divider />
          <MenuItem onClick={() => handleMenuItemClick('admin')}>
            <ListItemIcon>
              <AdminIcon fontSize="small" color="error" />
            </ListItemIcon>
            <ListItemText>
              <Typography color="error">管理面板</Typography>
            </ListItemText>
          </MenuItem>
        </>
      )}

      <Divider />

      <MenuItem onClick={() => handleMenuItemClick('help')}>
        <ListItemIcon>
          <HelpIcon fontSize="small" />
        </ListItemIcon>
        <ListItemText>
          帮助中心
        </ListItemText>
      </MenuItem>

      <MenuItem onClick={() => handleMenuItemClick('logout')}>
        <ListItemIcon>
          <LogoutIcon fontSize="small" color="error" />
        </ListItemIcon>
        <ListItemText>
          <Typography color="error">退出登录</Typography>
        </ListItemText>
      </MenuItem>

      {/* 版本信息 */}
      <Box sx={{ px: 2, py: 1, borderTop: 1, borderColor: 'divider' }}>
        <Typography variant="caption" color="text.secondary" align="center" display="block">
          Verilog IDE v1.0.0
        </Typography>
      </Box>
    </Menu>
  );
}

export default UserMenu;