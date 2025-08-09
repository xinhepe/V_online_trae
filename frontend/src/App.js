import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Box } from '@mui/material';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import zhCN from 'date-fns/locale/zh-CN';

// Context Providers
import { AuthProvider } from './contexts/AuthContext';
import { ProjectProvider } from './contexts/ProjectContext';
import { NotificationProvider } from './contexts/NotificationContext';
import CustomThemeProvider from './contexts/ThemeContext';

// Components
import Layout from './components/layout/Layout';
import ProtectedRoute from './components/common/ProtectedRoute';
import { ErrorBoundary } from './components/error/ErrorPages';

// Auth Components
import Login from './components/auth/Login';
import Register from './components/auth/Register';

// Main Components
import Dashboard from './components/dashboard/Dashboard';
import ProjectManagement from './components/projects/ProjectManagement';
import CodeEditor from './components/editor/CodeEditor';
import CompileSimulation from './components/simulation/CompileSimulation';
import WaveformViewer from './components/waveform/WaveformViewer';
import AIAssistant from './components/ai/AIAssistant';
import CodeConversion from './components/conversion/CodeConversion';
import AdminPanel from './components/admin/AdminPanel';

// Error Pages
import { NotFoundPage, ForbiddenPage, ServerErrorPage } from './components/error/ErrorPages';
import './App.css';



// 主应用组件
function App() {
  return (
    <ErrorBoundary>
      <LocalizationProvider dateAdapter={AdapterDateFns} adapterLocale={zhCN}>
        <CustomThemeProvider>
          <>
              <NotificationProvider>
                <AuthProvider>
                  <ProjectProvider>
                    <Router>
                      <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
                        <Routes>
                          {/* 公开路由 */}
                          <Route path="/login" element={<Login />} />
                          <Route path="/register" element={<Register />} />
                          <Route path="/403" element={<ForbiddenPage />} />
                          <Route path="/500" element={<ServerErrorPage />} />
                          
                          {/* 受保护的路由 */}
                          <Route path="/" element={
                            <ProtectedRoute>
                              <Layout />
                            </ProtectedRoute>
                          }>
                            {/* 默认重定向到仪表板 */}
                            <Route index element={<Navigate to="/dashboard" replace />} />
                            
                            {/* 主要功能页面 */}
                            <Route path="dashboard" element={<Dashboard />} />
                            <Route path="projects" element={<ProjectManagement />} />
                            <Route path="editor" element={<CodeEditor />} />
                            <Route path="editor/:projectId" element={<CodeEditor />} />
                            <Route path="compile" element={<CompileSimulation />} />
                            <Route path="compile/:projectId" element={<CompileSimulation />} />
                            <Route path="waveform" element={<WaveformViewer />} />
                            <Route path="waveform/:simulationId" element={<WaveformViewer />} />
                            <Route path="ai" element={<AIAssistant />} />
                            <Route path="conversion" element={<CodeConversion />} />
                            
                            {/* 管理员页面 */}
                            <Route path="admin" element={
                              <ProtectedRoute requireRole="admin">
                                <AdminPanel />
                              </ProtectedRoute>
                            } />
                            
                            {/* 404 页面 - 必须放在最后 */}
                            <Route path="*" element={<NotFoundPage />} />
                          </Route>
                          
                          {/* 404 页面 - 处理所有未匹配的路由 */}
                          <Route path="*" element={<NotFoundPage />} />
                        </Routes>
                      </Box>
                    </Router>
                  </ProjectProvider>
                </AuthProvider>
              </NotificationProvider>
            </>
        </CustomThemeProvider>
      </LocalizationProvider>
    </ErrorBoundary>
  );
}

export default App;