import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { UserRole } from './types';
import { LoginPage } from './pages/LoginPage';
import { AdminPortal } from './pages/AdminPortal';
import { StaffPortal } from './pages/StaffPortal';
import { MobileBankingApp } from './pages/MobileBankingApp';
import { AttendanceScannerPage } from './pages/AttendanceScannerPage';
import { ProtectedRoute } from './components/common/ProtectedRoute';
import { ToastContainer } from './components/common/ToastContainer';
import { OfflineIndicator } from './components/common/PWAInstallButton';

const RootRedirect: React.FC = () => {
  const { session } = useApp();
  if (!session) return <Navigate to="/login" replace />;
  return (
    <Navigate
      to={
        session.role === UserRole.Admin
          ? '/admin'
          : session.role === UserRole.Staff
          ? '/staff'
          : '/mobilebanking'
      }
      replace
    />
  );
};

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRole={UserRole.Admin}>
                <AdminPortal />
              </ProtectedRoute>
            }
          />
          <Route
            path="/staff"
            element={
              <ProtectedRoute allowedRole={UserRole.Staff}>
                <StaffPortal />
              </ProtectedRoute>
            }
          />
          <Route
            path="/mobilebanking"
            element={
              <ProtectedRoute allowedRole={UserRole.Member}>
                <MobileBankingApp />
              </ProtectedRoute>
            }
          />
          <Route path="/attendancescanner" element={<AttendanceScannerPage />} />
          <Route path="/" element={<RootRedirect />} />
          <Route path="*" element={<RootRedirect />} />
        </Routes>
        <OfflineIndicator />
        <ToastContainer />
      </BrowserRouter>
    </AppProvider>
  );
}
