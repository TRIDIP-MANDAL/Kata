import LoginForm from './LoginForm.jsx';

function LoginPage({ onLoginSuccess, onSwitchToRegister }) {
  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-gray-50 px-4 py-12">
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

        {onSwitchToRegister && (
          <p className="mt-6 text-center text-sm text-gray-600">
            Don&apos;t have an account?{' '}
            <button
              type="button"
              onClick={onSwitchToRegister}
              className="font-semibold text-indigo-600 hover:text-indigo-500"
            >
              Sign up
            </button>
          </p>
        )}
      </div>
    </div>
  );
}

export default LoginPage;
