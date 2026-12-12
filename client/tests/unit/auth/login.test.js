// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

import { loginUser } from '../../../src/api/auth.api.js';
import LoginForm from '../../../src/features/auth/LoginForm.jsx';

vi.mock('../../../src/api/auth.api.js', () => ({
  loginUser: vi.fn(),
}));

const renderLoginForm = (props = {}) => {
  const onSuccess = props.onSuccess ?? vi.fn();
  render(createElement(LoginForm, { onSuccess, ...props }));
  return { onSuccess };
};

describe('LoginForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('shows validation errors and does not call login API when submitted with both fields empty', async () => {
    const user = userEvent.setup();
    renderLoginForm();

    await user.click(screen.getByRole('button', { name: /login|sign in/i }));

    expect(screen.getByText(/email is required/i)).toBeInTheDocument();
    expect(screen.getByText(/password is required/i)).toBeInTheDocument();
    expect(loginUser).not.toHaveBeenCalled();
  });

  it('trims spaces and lowercases the email before submitting valid input', async () => {
    const user = userEvent.setup();
    loginUser.mockResolvedValueOnce({
      success: true,
      message: 'User logged in successfully.',
    });

    renderLoginForm();

    await user.type(screen.getByLabelText(/email/i), '  Alice.Smith@Example.COM  ');
    await user.type(screen.getByLabelText(/password/i), 'Secret123');
    await user.click(screen.getByRole('button', { name: /login|sign in/i }));

    await waitFor(() => {
      expect(loginUser).toHaveBeenCalledTimes(1);
    });
    expect(loginUser).toHaveBeenCalledWith({
      email: 'alice.smith@example.com',
      password: 'Secret123',
    });
  });

  it('disables the submit button and prevents duplicate requests while the request is in flight', async () => {
    const user = userEvent.setup();
    let resolveLogin;
    loginUser.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveLogin = resolve;
        }),
    );

    renderLoginForm();

    await user.type(screen.getByLabelText(/email/i), 'alice@example.com');
    await user.type(screen.getByLabelText(/password/i), 'Secret123');

    const submitButton = screen.getByRole('button', { name: /login|sign in/i });
    await user.click(submitButton);

    await waitFor(() => {
      expect(submitButton).toBeDisabled();
    });
    expect(submitButton).toHaveTextContent(/signing in|logging in|loading/i);

    await user.click(submitButton);
    expect(loginUser).toHaveBeenCalledTimes(1);

    resolveLogin({ success: true, message: 'User logged in successfully.' });
    await waitFor(() => {
      expect(submitButton).not.toBeDisabled();
    });
  });

  it('calls onSuccess when login succeeds', async () => {
    const user = userEvent.setup();
    const response = {
      success: true,
      message: 'User logged in successfully.',
    };
    loginUser.mockResolvedValueOnce(response);

    const { onSuccess } = renderLoginForm();

    await user.type(screen.getByLabelText(/email/i), 'alice@example.com');
    await user.type(screen.getByLabelText(/password/i), 'Secret123');
    await user.click(screen.getByRole('button', { name: /login|sign in/i }));

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalledTimes(1);
    });
    expect(onSuccess).toHaveBeenCalledWith(response);
  });

  it('displays "Invalid email or password" when the server responds with 401', async () => {
    const user = userEvent.setup();
    const unauthorizedError = Object.assign(new Error('Invalid email or password'), {
      status: 401,
    });
    loginUser.mockRejectedValueOnce(unauthorizedError);

    const { onSuccess } = renderLoginForm();

    await user.type(screen.getByLabelText(/email/i), 'alice@example.com');
    await user.type(screen.getByLabelText(/password/i), 'WrongPass');
    const submitButton = screen.getByRole('button', { name: /login|sign in/i });
    await user.click(submitButton);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Invalid email or password');
    expect(onSuccess).not.toHaveBeenCalled();
    expect(submitButton).not.toBeDisabled();
  });
});
