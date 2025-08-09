import React, { useState, useEffect } from 'react';
import {
  Box,
  CircularProgress,
  LinearProgress,
  Typography,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Alert,
  Snackbar,
  Backdrop,
  Card,
  CardContent,
  Skeleton,
  Chip,
  Avatar,
  IconButton,
  Tooltip,
  Fade,
  Grow,
  Slide,
  Zoom,
  Paper,
  Divider,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  ListItemButton,
  Badge,
  Switch,
  FormControlLabel,
  TextField,
  InputAdornment,
  Menu,
  MenuItem,
  Popover,
  Popper,
  ClickAwayListener,
  Collapse
} from '@mui/material';
import {
  CheckCircle,
  Error,
  Warning,
  Info,
  Close,
  ExpandMore,
  ExpandLess,
  Search,
  Clear,
  FilterList,
  Sort,
  MoreVert,
  Refresh,
  Download,
  Upload,
  Share,
  Copy,
  Edit,
  Delete,
  Visibility,
  VisibilityOff,
  Help,
  Settings,
  Star,
  StarBorder,
  Bookmark,
  BookmarkBorder,
  ThumbUp,
  ThumbDown,
  Comment,
  Send,
  Attachment,
  Image,
  Code,
  Build,
  PlayArrow,
  Stop,
  Pause,
  SkipNext,
  SkipPrevious,
  VolumeUp,
  VolumeOff,
  Fullscreen,
  FullscreenExit,
  ZoomIn,
  ZoomOut,
  RotateLeft,
  RotateRight,
  Flip,
  CropFree,
  Palette,
  FormatBold,
  FormatItalic,
  FormatUnderlined,
  FormatAlignLeft,
  FormatAlignCenter,
  FormatAlignRight,
  FormatListBulleted,
  FormatListNumbered,
  Link,
  LinkOff,
  Undo,
  Redo,
  Save,
  SaveAs,
  Print,
  Email,
  Phone,
  LocationOn,
  Schedule,
  Event,
  Person,
  Group,
  Business,
  School,
  Home,
  Work,
  Public,
  Lock,
  LockOpen,
  Security,
  Shield,
  VerifiedUser,
  Gavel,
  Balance,
  AccountBalance,
  CreditCard,
  Payment,
  ShoppingCart,
  Store,
  LocalShipping,
  Flight,
  Train,
  DirectionsCar,
  DirectionsBike,
  DirectionsWalk,
  Map,
  Navigation,
  Explore,
  Place,
  Room,
  MyLocation,
  GpsFixed,
  GpsNotFixed,
  GpsOff,
  SignalWifi4Bar,
  SignalWifiOff,
  SignalCellular4Bar,
  SignalCellularOff,
  Battery90,
  BatteryAlert,
  BatteryUnknown,
  Bluetooth,
  BluetoothDisabled,
  Wifi,
  WifiOff,
  Nfc,
  AirplanemodeActive,
  AirplanemodeInactive,
  Brightness7,
  Brightness4,
  BrightnessAuto,
  VolumeDown,
  VolumeMute,
  Vibration,
  RingVolume,
  NotificationsActive,
  NotificationsOff,
  DoNotDisturb,
  DoNotDisturbOff
} from '@mui/icons-material';

// 加载组件
export const LoadingComponent = ({ 
  size = 40, 
  message = '加载中...', 
  variant = 'circular',
  fullScreen = false,
  backdrop = false,
  color = 'primary'
}) => {
  const content = (
    <Box 
      sx={{ 
        display: 'flex', 
        flexDirection: 'column', 
        alignItems: 'center', 
        justifyContent: 'center',
        gap: 2,
        p: fullScreen ? 4 : 2
      }}
    >
      {variant === 'circular' ? (
        <CircularProgress size={size} color={color} />
      ) : (
        <Box sx={{ width: '100%', maxWidth: 300 }}>
          <LinearProgress color={color} />
        </Box>
      )}
      {message && (
        <Typography variant="body2" color="text.secondary" textAlign="center">
          {message}
        </Typography>
      )}
    </Box>
  );

  if (fullScreen) {
    return (
      <Box
        sx={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          bgcolor: backdrop ? 'rgba(0, 0, 0, 0.5)' : 'background.default',
          zIndex: 9999
        }}
      >
        {content}
      </Box>
    );
  }

  if (backdrop) {
    return (
      <Backdrop open sx={{ zIndex: 9999 }}>
        {content}
      </Backdrop>
    );
  }

  return content;
};

// 确认对话框
export const ConfirmDialog = ({ 
  open, 
  onClose, 
  onConfirm, 
  title = '确认操作', 
  message = '您确定要执行此操作吗？',
  confirmText = '确认',
  cancelText = '取消',
  severity = 'warning',
  loading = false
}) => {
  const getIcon = () => {
    switch (severity) {
      case 'error': return <Error color="error" />;
      case 'warning': return <Warning color="warning" />;
      case 'info': return <Info color="info" />;
      case 'success': return <CheckCircle color="success" />;
      default: return <Warning color="warning" />;
    }
  };

  const getColor = () => {
    switch (severity) {
      case 'error': return 'error';
      case 'warning': return 'warning';
      case 'info': return 'info';
      case 'success': return 'success';
      default: return 'warning';
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        {getIcon()}
        {title}
      </DialogTitle>
      <DialogContent>
        <Typography variant="body1">
          {message}
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={loading}>
          {cancelText}
        </Button>
        <Button 
          onClick={onConfirm} 
          color={getColor()}
          variant="contained"
          disabled={loading}
          startIcon={loading ? <CircularProgress size={16} /> : null}
        >
          {loading ? '处理中...' : confirmText}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

// 通知组件
export const NotificationSnackbar = ({ 
  open, 
  onClose, 
  message, 
  severity = 'info', 
  autoHideDuration = 6000,
  action
}) => {
  return (
    <Snackbar
      open={open}
      autoHideDuration={autoHideDuration}
      onClose={onClose}
      anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
    >
      <Alert 
        onClose={onClose} 
        severity={severity} 
        variant="filled"
        action={action}
      >
        {message}
      </Alert>
    </Snackbar>
  );
};

// 骨架屏组件
export const SkeletonLoader = ({ 
  variant = 'rectangular', 
  width = '100%', 
  height = 40,
  count = 1,
  spacing = 1
}) => {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: spacing }}>
      {Array.from({ length: count }).map((_, index) => (
        <Skeleton 
          key={index}
          variant={variant} 
          width={width} 
          height={height}
          animation="wave"
        />
      ))}
    </Box>
  );
};

// 空状态组件
export const EmptyState = ({ 
  icon, 
  title = '暂无数据', 
  description, 
  action,
  illustration
}) => {
  return (
    <Box 
      sx={{ 
        display: 'flex', 
        flexDirection: 'column', 
        alignItems: 'center', 
        justifyContent: 'center',
        textAlign: 'center',
        py: 8,
        px: 2
      }}
    >
      {illustration ? (
        <Box sx={{ mb: 3, opacity: 0.6 }}>
          {illustration}
        </Box>
      ) : icon ? (
        <Box sx={{ mb: 3, color: 'text.secondary', fontSize: 80 }}>
          {icon}
        </Box>
      ) : null}
      
      <Typography variant="h6" color="text.secondary" gutterBottom>
        {title}
      </Typography>
      
      {description && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3, maxWidth: 400 }}>
          {description}
        </Typography>
      )}
      
      {action}
    </Box>
  );
};

// 搜索框组件
export const SearchBox = ({ 
  value, 
  onChange, 
  onSearch,
  placeholder = '搜索...', 
  fullWidth = false,
  size = 'medium',
  variant = 'outlined'
}) => {
  const [localValue, setLocalValue] = useState(value || '');

  useEffect(() => {
    setLocalValue(value || '');
  }, [value]);

  const handleChange = (e) => {
    const newValue = e.target.value;
    setLocalValue(newValue);
    if (onChange) {
      onChange(newValue);
    }
  };

  const handleClear = () => {
    setLocalValue('');
    if (onChange) {
      onChange('');
    }
    if (onSearch) {
      onSearch('');
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && onSearch) {
      onSearch(localValue);
    }
  };

  return (
    <TextField
      value={localValue}
      onChange={handleChange}
      onKeyPress={handleKeyPress}
      placeholder={placeholder}
      fullWidth={fullWidth}
      size={size}
      variant={variant}
      InputProps={{
        startAdornment: (
          <InputAdornment position="start">
            <Search />
          </InputAdornment>
        ),
        endAdornment: localValue && (
          <InputAdornment position="end">
            <IconButton onClick={handleClear} size="small">
              <Clear />
            </IconButton>
          </InputAdornment>
        )
      }}
    />
  );
};

// 状态指示器
export const StatusIndicator = ({ 
  status, 
  label, 
  size = 'small',
  showLabel = true
}) => {
  const getColor = () => {
    switch (status) {
      case 'success':
      case 'active':
      case 'online':
      case 'running':
        return 'success';
      case 'error':
      case 'failed':
      case 'offline':
      case 'stopped':
        return 'error';
      case 'warning':
      case 'pending':
      case 'paused':
        return 'warning';
      case 'info':
      case 'loading':
      case 'processing':
        return 'info';
      default:
        return 'default';
    }
  };

  const getIcon = () => {
    switch (status) {
      case 'success':
      case 'active':
      case 'online':
      case 'running':
        return <CheckCircle />;
      case 'error':
      case 'failed':
      case 'offline':
      case 'stopped':
        return <Error />;
      case 'warning':
      case 'pending':
      case 'paused':
        return <Warning />;
      case 'info':
      case 'loading':
      case 'processing':
        return <Info />;
      default:
        return null;
    }
  };

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      <Chip
        icon={getIcon()}
        label={showLabel ? (label || status) : ''}
        color={getColor()}
        size={size}
        variant={showLabel ? 'filled' : 'outlined'}
      />
    </Box>
  );
};

// 可折叠面板
export const CollapsiblePanel = ({ 
  title, 
  children, 
  defaultExpanded = false,
  icon,
  actions
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);

  return (
    <Paper sx={{ mb: 2 }}>
      <Box 
        sx={{ 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'space-between',
          p: 2,
          cursor: 'pointer',
          '&:hover': {
            bgcolor: 'action.hover'
          }
        }}
        onClick={() => setExpanded(!expanded)}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          {icon}
          <Typography variant="h6">
            {title}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          {actions}
          <IconButton size="small">
            {expanded ? <ExpandLess /> : <ExpandMore />}
          </IconButton>
        </Box>
      </Box>
      <Collapse in={expanded}>
        <Divider />
        <Box sx={{ p: 2 }}>
          {children}
        </Box>
      </Collapse>
    </Paper>
  );
};

// 操作菜单
export const ActionMenu = ({ 
  actions, 
  icon = <MoreVert />,
  size = 'medium'
}) => {
  const [anchorEl, setAnchorEl] = useState(null);
  const open = Boolean(anchorEl);

  const handleClick = (event) => {
    event.stopPropagation();
    setAnchorEl(event.currentTarget);
  };

  const handleClose = (event) => {
    if (event) {
      event.stopPropagation();
    }
    setAnchorEl(null);
  };

  const handleAction = (action, event) => {
    event.stopPropagation();
    handleClose();
    if (action.onClick) {
      action.onClick();
    }
  };

  return (
    <>
      <IconButton
        size={size}
        onClick={handleClick}
        aria-label="更多操作"
      >
        {icon}
      </IconButton>
      <Menu
        anchorEl={anchorEl}
        open={open}
        onClose={handleClose}
        onClick={(e) => e.stopPropagation()}
      >
        {actions.map((action, index) => (
          <MenuItem 
            key={index} 
            onClick={(e) => handleAction(action, e)}
            disabled={action.disabled}
          >
            {action.icon && (
              <Box sx={{ mr: 1, display: 'flex' }}>
                {action.icon}
              </Box>
            )}
            {action.label}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
};

// 进度条组件
export const ProgressBar = ({ 
  value, 
  max = 100, 
  label, 
  showValue = true,
  color = 'primary',
  variant = 'determinate',
  size = 'medium'
}) => {
  const percentage = Math.round((value / max) * 100);
  
  const height = {
    small: 4,
    medium: 6,
    large: 8
  }[size];

  return (
    <Box sx={{ width: '100%' }}>
      {(label || showValue) && (
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
          {label && (
            <Typography variant="body2" color="text.secondary">
              {label}
            </Typography>
          )}
          {showValue && (
            <Typography variant="body2" color="text.secondary">
              {percentage}%
            </Typography>
          )}
        </Box>
      )}
      <LinearProgress 
        variant={variant}
        value={percentage}
        color={color}
        sx={{ height }}
      />
    </Box>
  );
};

// 标签组件
export const TagList = ({ 
  tags, 
  onTagClick,
  onTagRemove,
  color = 'default',
  size = 'small',
  variant = 'filled',
  maxTags,
  showMore = true
}) => {
  const [showAll, setShowAll] = useState(false);
  
  const displayTags = maxTags && !showAll ? tags.slice(0, maxTags) : tags;
  const hiddenCount = maxTags && !showAll ? tags.length - maxTags : 0;

  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
      {displayTags.map((tag, index) => (
        <Chip
          key={index}
          label={tag}
          color={color}
          size={size}
          variant={variant}
          onClick={onTagClick ? () => onTagClick(tag) : undefined}
          onDelete={onTagRemove ? () => onTagRemove(tag) : undefined}
          clickable={!!onTagClick}
        />
      ))}
      {hiddenCount > 0 && showMore && (
        <Chip
          label={`+${hiddenCount}`}
          color="default"
          size={size}
          variant="outlined"
          onClick={() => setShowAll(true)}
          clickable
        />
      )}
    </Box>
  );
};

// 用户头像组件
export const UserAvatar = ({ 
  user, 
  size = 40,
  showStatus = false,
  showTooltip = true,
  onClick
}) => {
  const avatar = (
    <Badge
      overlap="circular"
      anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      badgeContent={
        showStatus && user?.status ? (
          <Box
            sx={{
              width: 12,
              height: 12,
              borderRadius: '50%',
              bgcolor: user.status === 'online' ? 'success.main' : 'grey.400',
              border: '2px solid white'
            }}
          />
        ) : null
      }
    >
      <Avatar
        src={user?.avatar}
        sx={{ 
          width: size, 
          height: size,
          cursor: onClick ? 'pointer' : 'default'
        }}
        onClick={onClick}
      >
        {user?.username?.[0]?.toUpperCase()}
      </Avatar>
    </Badge>
  );

  if (showTooltip && user) {
    return (
      <Tooltip title={`${user.username} (${user.role})`}>
        {avatar}
      </Tooltip>
    );
  }

  return avatar;
};

export default {
  LoadingComponent,
  ConfirmDialog,
  NotificationSnackbar,
  SkeletonLoader,
  EmptyState,
  SearchBox,
  StatusIndicator,
  CollapsiblePanel,
  ActionMenu,
  ProgressBar,
  TagList,
  UserAvatar
};