import { useState } from 'react';
import { useAuth } from './context/AuthContext.jsx';
import LoginPage from './features/auth/LoginPage.jsx';
import RegisterPage from './features/auth/RegisterPage.jsx';
import EventsDashboard from './features/events/EventsDashboard.jsx';
import MyBookingsPage from './features/bookings/MyBookingsPage.jsx';
import Button from './components/ui/Button.jsx';

function App() {
  const { user, isAuthenticated, login, logout } = useAuth();
  const [mode, setMode] = useState('login');
  const [activeView, setActiveView] = useState('events');

  if (isAuthenticated) {
    return (
      <div className="min-h-screen bg-gray-50">
        <header className="border-b border-gray-200 bg-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-gray-900">
                Welcome{user?.name ? `, ${user.name}` : ''}
              </p>
              <p className="text-xs text-gray-600">{user?.email}</p>
            </div>
            <nav className="flex items-center gap-2">
              <Button
                onClick={() => setActiveView('events')}
                variant={activeView === 'events' ? 'primary' : 'secondary'}
              >
                Events
              </Button>
              <Button
                onClick={() => setActiveView('bookings')}
                variant={activeView === 'bookings' ? 'primary' : 'secondary'}
              >
                My Bookings
              </Button>
              <Button onClick={logout} variant="secondary">
                Logout
              </Button>
            </nav>
          </div>
        </header>

        <main>
          {activeView === 'bookings' ? <MyBookingsPage /> : <EventsDashboard />}
        </main>
      </div>
    );
  }

  if (mode === 'register') {
    return (
      <RegisterPage
        onRegisterSuccess={() => setMode('login')}
        onSwitchToLogin={() => setMode('login')}
      />
    );
  }

  return (
    <LoginPage
      onLoginSuccess={(response) => {
        if (response?.data) {
          login(response.data);
        }
      }}
      onSwitchToRegister={() => setMode('register')}
    />
  );
}

export default App;
