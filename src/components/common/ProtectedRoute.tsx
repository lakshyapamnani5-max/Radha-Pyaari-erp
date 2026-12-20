import React from 'react';
import { Navigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { UserRole } from '../../types';

interface ProtectedRouteProps {
  allowedRole: UserRole;
  children: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ allowedRole, children }) => {
  const { session } = useApp();

  if (!session) {
    return <Navigate to="/login" replace />;
  }

  if (session.role !== allowedRole) {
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
  }

  return <>{children}</>;
};
