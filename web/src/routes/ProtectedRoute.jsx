import { Navigate, useLocation } from 'react-router-dom';
import { useAuth, homeFor } from '../hooks/useAuth.js';
import DashboardShell from '../layouts/DashboardShell.jsx';
import { Spinner } from '../components/ui/index.js';

export const FullPageSpinner = () => (
  <div className="flex min-h-screen items-center justify-center bg-ink-50">
    <div className="flex items-center gap-2 text-sm font-medium text-ink-500">
      <Spinner /> Loading your workspace…
    </div>
  </div>
);

export default function ProtectedRoute({ roles, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <FullPageSpinner />;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to={homeFor(user.role)} replace />;

  return <DashboardShell>{children}</DashboardShell>;
}
