const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

export async function registerUser({ name, email, password }) {
  const response = await fetch(`${API_BASE_URL}/auth/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify({ name, email, password }),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const message =
      response.status === 409
        ? 'Email already registered'
        : data.message || 'Unable to register. Please try again.';

    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  return data;
}

export async function loginUser({ email, password }) {
  const response = await fetch(`${API_BASE_URL}/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify({ email, password }),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const message =
      response.status === 401
        ? 'Invalid email or password'
        : data.message || 'Unable to login. Please try again.';

    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  return data;
}
