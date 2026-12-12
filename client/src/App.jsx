import { useState } from 'react';
import { useAuth } from './context/AuthContext.jsx';
import LoginPage from './features/auth/LoginPage.jsx';
import RegisterPage from './features/auth/RegisterPage.jsx';

function App() {
  const { user, isAuthenticated, login, logout } = useAuth();
  const [mode, setMode] = useState('login');

  if (isAuthenticated) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
        <div className="w-full max-w-md rounded-xl border border-gray-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-xl font-semibold text-gray-900">
            Welcome{user?.name ? `, ${user.name}` : ''}
          </h1>
          <p className="mt-1 text-sm text-gray-600">{user?.email}</p>
          <button
            type="button"
            onClick={logout}
            className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Logout
          </button>
        </div>
      </main>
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
