import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth, homeFor } from './lib/auth.jsx';
import Shell from './components/Shell.jsx';
import AiChat from './components/AiChat.jsx';
import { Spinner } from './components/ui.jsx';

import Landing from './pages/Landing.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Forgot from './pages/Forgot.jsx';
import Verify from './pages/Verify.jsx';
import Transparency from './pages/Transparency.jsx';
import RegisterStatus from './pages/RegisterStatus.jsx';
import NotFound from './pages/NotFound.jsx';

import StudentDashboard from './pages/student/Dashboard.jsx';
import NewApplication from './pages/student/NewApplication.jsx';
import Applications from './pages/student/Applications.jsx';
import ApplicationDetail from './pages/student/ApplicationDetail.jsx';

import StaffQueue from './pages/staff/Queue.jsx';
import StaffReview from './pages/staff/Review.jsx';
import StaffDocuments from './pages/staff/Documents.jsx';
import StaffStudents from './pages/staff/Students.jsx';
import StaffRegistrations from './pages/staff/Registrations.jsx';

import AdminAnalytics from './pages/admin/Analytics.jsx';
import AdminUsers from './pages/admin/Users.jsx';
import AdminDocumentTypes from './pages/admin/DocumentTypes.jsx';
import AdminAudit from './pages/admin/Audit.jsx';
import Profile from './pages/Profile.jsx';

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
  const { user, loading } = useAuth();

  return (
    <>
      <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={loading ? <FullPageSpinner /> : user ? <Navigate to={homeFor(user.role)} replace /> : <Login />} />
      <Route path="/register" element={loading ? <FullPageSpinner /> : user ? <Navigate to={homeFor(user.role)} replace /> : <Register />} />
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
      <AiChat />
    </>
  );
}
