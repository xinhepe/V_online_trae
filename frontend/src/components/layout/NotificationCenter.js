import React from 'react';
import {
  Snackbar,
  Alert,
  AlertTitle,
  Slide,
  Stack
} from '@mui/material';
import { useNotification } from '../../contexts/NotificationContext';

function SlideTransition(props) {
  return <Slide {...props} direction="up" />;
}

const NotificationCenter = () => {
  const { notifications, removeNotification } = useNotification();

  const handleClose = (event, reason, notificationId) => {
    if (reason === 'clickaway') {
      return;
    }
    removeNotification(notificationId);
  };

  return (
    <Stack
      spacing={1}
      sx={{
        position: 'fixed',
        top: 24,
        right: 24,
        zIndex: 9999,
        maxWidth: 400,
        width: '100%'
      }}
    >
      {notifications.map((notification) => (
        <Snackbar
          key={notification.id}
          open={true}
          autoHideDuration={notification.duration || 6000}
          onClose={(event, reason) => handleClose(event, reason, notification.id)}
          TransitionComponent={SlideTransition}
          anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
        >
          <Alert
            onClose={() => removeNotification(notification.id)}
            severity={notification.type}
            variant="filled"
            sx={{ width: '100%' }}
          >
            {notification.title && (
              <AlertTitle>{notification.title}</AlertTitle>
            )}
            {notification.message}
          </Alert>
        </Snackbar>
      ))}
    </Stack>
  );
};

export default NotificationCenter;