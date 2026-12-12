import { useState } from 'react';
import LoginPage from './features/auth/LoginPage.jsx';
import RegisterPage from './features/auth/RegisterPage.jsx';

function App() {
  const [mode, setMode] = useState('login');

  if (mode === 'register') {
    return (
      <RegisterPage
        onRegisterSuccess={() => setMode('login')}
        onSwitchToLogin={() => setMode('login')}
      />
    );
  }

  return <LoginPage onSwitchToRegister={() => setMode('register')} />;
}

export default App;
