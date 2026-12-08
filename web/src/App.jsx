import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth, homeFor } from './lib/auth.jsx';
import Shell from './components/Shell.jsx';
import AiChat from './components/AiChat.jsx';
import { Spinner } from './components/ui.jsx';

import Landing from './pages/Landing.jsx';
import Login from './pages/Login.jsx';

const Register = lazy(() => import('./pages/Register.jsx'));
const Forgot = lazy(() => import('./pages/Forgot.jsx'));
const Verify = lazy(() => import('./pages/Verify.jsx'));
const Transparency = lazy(() => import('./pages/Transparency.jsx'));
const RegisterStatus = lazy(() => import('./pages/RegisterStatus.jsx'));
const NotFound = lazy(() => import('./pages/NotFound.jsx'));

const StudentDashboard = lazy(() => import('./pages/student/Dashboard.jsx'));
const NewApplication = lazy(() => import('./pages/student/NewApplication.jsx'));
const Applications = lazy(() => import('./pages/student/Applications.jsx'));
const ApplicationDetail = lazy(() => import('./pages/student/ApplicationDetail.jsx'));

const StaffQueue = lazy(() => import('./pages/staff/Queue.jsx'));
const StaffReview = lazy(() => import('./pages/staff/Review.jsx'));
const StaffDocuments = lazy(() => import('./pages/staff/Documents.jsx'));
const StaffStudents = lazy(() => import('./pages/staff/Students.jsx'));
const StaffRegistrations = lazy(() => import('./pages/staff/Registrations.jsx'));

const AdminAnalytics = lazy(() => import('./pages/admin/Analytics.jsx'));
const AdminUsers = lazy(() => import('./pages/admin/Users.jsx'));
const AdminDocumentTypes = lazy(() => import('./pages/admin/DocumentTypes.jsx'));
const AdminAudit = lazy(() => import('./pages/admin/Audit.jsx'));
const Profile = lazy(() => import('./pages/Profile.jsx'));

const FullPageSpinner = () => (
  <div className="flex min-h-screen items-center justify-center bg-ink-50">
    <div className="flex items-center gap-2 text-sm font-medium text-ink-500">
      <Spinner /> Loading your workspace…
    </div>
  </div>
);

const Protected = ({ roles, children }) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <FullPageSpinner />;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to={homeFor(user.role)} replace />;

  return <Shell>{children}</Shell>;
};

export default function App() {
  const { user, loading, hasSessionHint } = useAuth();
  const waitAuth = loading && hasSessionHint;

  return (
    <>
      <Suspense fallback={<FullPageSpinner />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={waitAuth ? <FullPageSpinner /> : user ? <Navigate to={homeFor(user.role)} replace /> : <Login />} />
          <Route path="/register" element={waitAuth ? <FullPageSpinner /> : user ? <Navigate to={homeFor(user.role)} replace /> : <Register />} />
          <Route path="/forgot" element={<Forgot />} />
          <Route path="/register/status/:token" element={<RegisterStatus />} />
          <Route path="/verify" element={<Verify />} />
          <Route path="/verify/*" element={<Verify />} />

          <Route path="/student" element={<Protected roles={['STUDENT']}><StudentDashboard /></Protected>} />
          <Route path="/student/new" element={<Protected roles={['STUDENT']}><NewApplication /></Protected>} />
          <Route path="/student/applications" element={<Protected roles={['STUDENT']}><Applications /></Protected>} />
          <Route path="/student/applications/:id" element={<Protected roles={['STUDENT']}><ApplicationDetail /></Protected>} />

          <Route path="/staff" element={<Protected roles={['HOD', 'ADMIN']}><StaffQueue /></Protected>} />
          <Route path="/staff/applications/:id" element={<Protected roles={['HOD', 'ADMIN']}><StaffReview /></Protected>} />
          <Route path="/staff/documents" element={<Protected roles={['HOD', 'ADMIN']}><StaffDocuments /></Protected>} />
          <Route path="/staff/students" element={<Protected roles={['HOD', 'ADMIN']}><StaffStudents /></Protected>} />
          <Route path="/staff/registrations" element={<Protected roles={['HOD', 'ADMIN']}><StaffRegistrations /></Protected>} />

          <Route path="/admin" element={<Protected roles={['ADMIN']}><AdminAnalytics /></Protected>} />
          <Route path="/admin/users" element={<Protected roles={['ADMIN']}><AdminUsers /></Protected>} />
          <Route path="/admin/document-types" element={<Protected roles={['ADMIN']}><AdminDocumentTypes /></Protected>} />
          <Route path="/admin/audit" element={<Protected roles={['ADMIN']}><AdminAudit /></Protected>} />
          <Route path="/transparency" element={<Protected roles={['ADMIN']}><Transparency /></Protected>} />
          <Route path="/profile" element={<Protected roles={['STUDENT', 'HOD', 'ADMIN']}><Profile /></Protected>} />

          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      <AiChat />
    </>
  );
}
