import LoginForm from './LoginForm.jsx';

function LoginPage({ onLoginSuccess }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">
            Welcome back
          </h1>
          <p className="mt-1.5 text-sm text-gray-600">
            Sign in to browse and book upcoming events
          </p>
        </div>

        <LoginForm onSuccess={onLoginSuccess} />
      </div>
    </main>
  );
}

export default LoginPage;
