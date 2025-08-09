import React from 'react';
import {
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Badge,
  Chip,
  Tooltip,
  alpha,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';

function NavigationItem({ item, isActive, onClick, disabled = false }) {
  const theme = useTheme();

  const handleClick = () => {
    if (!disabled && !item.disabled && onClick) {
      onClick();
    }
  };

  const isDisabled = disabled || item.disabled;

  return (
    <ListItem disablePadding>
      <Tooltip
        title={isDisabled ? '此功能暂不可用' : item.tooltip || ''}
        placement="right"
        arrow
      >
        <ListItemButton
          onClick={handleClick}
          disabled={isDisabled}
          sx={{
            mx: 1,
            borderRadius: 2,
            mb: 0.5,
            minHeight: 48,
            position: 'relative',
            overflow: 'hidden',
            transition: 'all 0.2s ease-in-out',
            
            // 活跃状态样式
            ...(isActive && {
              bgcolor: alpha(theme.palette.primary.main, 0.12),
              color: theme.palette.primary.main,
              '&:hover': {
                bgcolor: alpha(theme.palette.primary.main, 0.16),
              },
              '&::before': {
                content: '""',
                position: 'absolute',
                left: 0,
                top: 0,
                bottom: 0,
                width: 3,
                bgcolor: theme.palette.primary.main,
              },
            }),
            
            // 悬停状态样式
            '&:hover': {
              bgcolor: isActive 
                ? alpha(theme.palette.primary.main, 0.16)
                : alpha(theme.palette.action.hover, 0.08),
              transform: 'translateX(2px)',
            },
            
            // 禁用状态样式
            ...(isDisabled && {
              opacity: 0.5,
              '&:hover': {
                transform: 'none',
              },
            }),
          }}
        >
          {/* 图标 */}
          <ListItemIcon
            sx={{
              minWidth: 40,
              color: isActive ? theme.palette.primary.main : 'inherit',
              transition: 'color 0.2s ease-in-out',
            }}
          >
            {item.badge ? (
              <Badge
                badgeContent={item.badge}
                color="error"
                sx={{
                  '& .MuiBadge-badge': {
                    fontSize: '0.6rem',
                    height: 16,
                    minWidth: 16,
                  },
                }}
              >
                {item.icon}
              </Badge>
            ) : (
              item.icon
            )}
          </ListItemIcon>

          {/* 文本 */}
          <ListItemText
            primary={item.text}
            primaryTypographyProps={{
              variant: 'body2',
              fontWeight: isActive ? 600 : 400,
              sx: {
                transition: 'font-weight 0.2s ease-in-out',
              },
            }}
          />

          {/* 标签 */}
          {item.label && (
            <Chip
              label={item.label}
              size="small"
              color={item.labelColor || 'default'}
              variant={item.labelVariant || 'filled'}
              sx={{
                height: 20,
                fontSize: '0.65rem',
                fontWeight: 500,
              }}
            />
          )}

          {/* 新功能标识 */}
          {item.isNew && (
            <Chip
              label="NEW"
              size="small"
              color="error"
              variant="filled"
              sx={{
                height: 18,
                fontSize: '0.6rem',
                fontWeight: 600,
                animation: 'pulse 2s infinite',
                '@keyframes pulse': {
                  '0%': {
                    opacity: 1,
                  },
                  '50%': {
                    opacity: 0.7,
                  },
                  '100%': {
                    opacity: 1,
                  },
                },
              }}
            />
          )}

          {/* Beta标识 */}
          {item.isBeta && (
            <Chip
              label="BETA"
              size="small"
              color="warning"
              variant="outlined"
              sx={{
                height: 18,
                fontSize: '0.6rem',
                fontWeight: 500,
              }}
            />
          )}
        </ListItemButton>
      </Tooltip>
    </ListItem>
  );
}

export default NavigationItem;