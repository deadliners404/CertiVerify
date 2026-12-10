import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth, homeFor } from './hooks/useAuth.js';
import ProtectedRoute, { FullPageSpinner } from './routes/ProtectedRoute.jsx';
import AiChat from './components/ai/AiChat.jsx';

import Landing from './pages/public/Landing.jsx';
import Login from './pages/auth/Login.jsx';

const Register = lazy(() => import('./pages/auth/Register.jsx'));
const Forgot = lazy(() => import('./pages/auth/Forgot.jsx'));
const Verify = lazy(() => import('./pages/public/Verify.jsx'));
const RegisterStatus = lazy(() => import('./pages/auth/RegisterStatus.jsx'));
const NotFound = lazy(() => import('./pages/public/NotFound.jsx'));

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
const Transparency = lazy(() => import('./pages/admin/Transparency.jsx'));
const Profile = lazy(() => import('./pages/common/Profile.jsx'));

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

          <Route path="/student" element={<ProtectedRoute roles={['STUDENT']}><StudentDashboard /></ProtectedRoute>} />
          <Route path="/student/new" element={<ProtectedRoute roles={['STUDENT']}><NewApplication /></ProtectedRoute>} />
          <Route path="/student/applications" element={<ProtectedRoute roles={['STUDENT']}><Applications /></ProtectedRoute>} />
          <Route path="/student/applications/:id" element={<ProtectedRoute roles={['STUDENT']}><ApplicationDetail /></ProtectedRoute>} />

          <Route path="/staff" element={<ProtectedRoute roles={['HOD', 'ADMIN']}><StaffQueue /></ProtectedRoute>} />
          <Route path="/staff/applications/:id" element={<ProtectedRoute roles={['HOD', 'ADMIN']}><StaffReview /></ProtectedRoute>} />
          <Route path="/staff/documents" element={<ProtectedRoute roles={['HOD', 'ADMIN']}><StaffDocuments /></ProtectedRoute>} />
          <Route path="/staff/students" element={<ProtectedRoute roles={['HOD', 'ADMIN']}><StaffStudents /></ProtectedRoute>} />
          <Route path="/staff/registrations" element={<ProtectedRoute roles={['HOD', 'ADMIN']}><StaffRegistrations /></ProtectedRoute>} />

          <Route path="/admin" element={<ProtectedRoute roles={['ADMIN']}><AdminAnalytics /></ProtectedRoute>} />
          <Route path="/admin/users" element={<ProtectedRoute roles={['ADMIN']}><AdminUsers /></ProtectedRoute>} />
          <Route path="/admin/document-types" element={<ProtectedRoute roles={['ADMIN']}><AdminDocumentTypes /></ProtectedRoute>} />
          <Route path="/admin/audit" element={<ProtectedRoute roles={['ADMIN']}><AdminAudit /></ProtectedRoute>} />
          <Route path="/transparency" element={<ProtectedRoute roles={['ADMIN']}><Transparency /></ProtectedRoute>} />
          <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />

          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      <AiChat />
    </>
  );
}
