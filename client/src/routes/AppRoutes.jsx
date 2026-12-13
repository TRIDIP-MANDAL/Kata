import { Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import Navbar from '../components/layout/Navbar.jsx';
import EventsDashboard from '../features/events/EventsDashboard.jsx';
import MyBookingsPage from '../features/bookings/MyBookingsPage.jsx';
import AdminEventsPage from '../features/admin/AdminEventsPage.jsx';
import LoginPage from '../features/auth/LoginPage.jsx';
import RegisterPage from '../features/auth/RegisterPage.jsx';
import ProtectedRoute from './ProtectedRoute.jsx';
import PublicOnlyRoute from './PublicOnlyRoute.jsx';

function AppLayout() {
  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <main>
        <Outlet />
      </main>
    </div>
  );
}

function LoginRoute() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const destination = location.state?.from?.pathname || '/dashboard';

  return (
    <LoginPage
      onLoginSuccess={(response) => {
        if (response?.data) {
          login(response.data);
          navigate(destination, { replace: true });
        }
      }}
      onSwitchToRegister={() => navigate('/register')}
    />
  );
}

function RegisterRoute() {
  const navigate = useNavigate();

  return (
    <RegisterPage
      onRegisterSuccess={() => navigate('/login', { replace: true })}
      onSwitchToLogin={() => navigate('/login')}
    />
  );
}

function EventsRoute() {
  const { isAuthenticated } = useAuth();
  return <EventsDashboard canBook={isAuthenticated} />;
}

function AdminEventsRoute() {
  const navigate = useNavigate();
  return <AdminEventsPage onRedirect={() => navigate('/events', { replace: true })} />;
}

function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        {/* Public routes — everyone can view events */}
        <Route path="/" element={<EventsRoute />} />
        <Route path="/events" element={<EventsRoute />} />

        {/* Guest-only auth routes */}
        <Route element={<PublicOnlyRoute redirectTo="/dashboard" />}>
          <Route path="/login" element={<LoginRoute />} />
          <Route path="/register" element={<RegisterRoute />} />
        </Route>

        {/* Protected routes — logged-in users only */}
        <Route element={<ProtectedRoute redirectTo="/login" />}>
          <Route path="/dashboard" element={<EventsDashboard canBook />} />
          <Route path="/bookings" element={<MyBookingsPage />} />
        </Route>

        {/* Admin-only routes — create, update, delete, add seats */}
        <Route element={<ProtectedRoute allowedRoles={['admin']} forbiddenRedirectTo="/events" />}>
          <Route path="/admin/events" element={<AdminEventsRoute />} />
        </Route>

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/events" replace />} />
      </Route>
    </Routes>
  );
}

export default AppRoutes;
