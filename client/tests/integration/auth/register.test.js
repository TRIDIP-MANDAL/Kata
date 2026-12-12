// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

import { registerUser } from '../../../src/api/auth.api.js';
import RegisterForm from '../../../src/features/auth/RegisterForm.jsx';

vi.mock('../../../src/api/auth.api.js', () => ({
  registerUser: vi.fn(),
}));

const renderRegisterForm = (props = {}) => {
  const onSuccess = props.onSuccess ?? vi.fn();
  render(createElement(RegisterForm, { onSuccess, ...props }));
  return { onSuccess };
};

describe('RegisterForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('shows validation errors and does not call register API when submitted with all fields empty', async () => {
    const user = userEvent.setup();
    renderRegisterForm();

    await user.click(screen.getByRole('button', { name: /register|sign up|create account/i }));

    expect(screen.getByText(/name is required/i)).toBeInTheDocument();
    expect(screen.getByText(/email is required/i)).toBeInTheDocument();
    expect(screen.getByText(/password is required/i)).toBeInTheDocument();
    expect(registerUser).not.toHaveBeenCalled();
  });

  it('shows a validation error and does not call register API when password is shorter than 8 characters', async () => {
    const user = userEvent.setup();
    renderRegisterForm();

    await user.type(screen.getByLabelText(/name/i), 'Alice Smith');
    await user.type(screen.getByLabelText(/email/i), 'alice@example.com');
    await user.type(screen.getByLabelText(/^password/i), 'Short1');
    await user.type(screen.getByLabelText(/confirm password/i), 'Short1');
    await user.click(screen.getByRole('button', { name: /register|sign up|create account/i }));

    expect(screen.getByText(/at least 8 characters/i)).toBeInTheDocument();
    expect(registerUser).not.toHaveBeenCalled();
  });

  it('shows a validation error and does not call register API when confirm password does not match', async () => {
    const user = userEvent.setup();
    renderRegisterForm();

    await user.type(screen.getByLabelText(/name/i), 'Alice Smith');
    await user.type(screen.getByLabelText(/email/i), 'alice@example.com');
    await user.type(screen.getByLabelText(/^password/i), 'Secret123');
    await user.type(screen.getByLabelText(/confirm password/i), 'Different123');
    await user.click(screen.getByRole('button', { name: /register|sign up|create account/i }));

    expect(screen.getByText(/passwords do not match/i)).toBeInTheDocument();
    expect(registerUser).not.toHaveBeenCalled();
  });

  it('calls register API with valid input', async () => {
    const user = userEvent.setup();
    registerUser.mockResolvedValueOnce({
      success: true,
      message: 'User registered successfully.',
    });

    renderRegisterForm();

    await user.type(screen.getByLabelText(/name/i), '  Alice Smith  ');
    await user.type(screen.getByLabelText(/email/i), '  Alice@Example.COM  ');
    await user.type(screen.getByLabelText(/^password/i), 'Secret123');
    await user.type(screen.getByLabelText(/confirm password/i), 'Secret123');
    await user.click(screen.getByRole('button', { name: /register|sign up|create account/i }));

    await waitFor(() => {
      expect(registerUser).toHaveBeenCalledTimes(1);
    });
    expect(registerUser).toHaveBeenCalledWith({
      name: 'Alice Smith',
      email: 'alice@example.com',
      password: 'Secret123',
    });
  });

  it('calls onSuccess when registration succeeds', async () => {
    const user = userEvent.setup();
    const response = {
      success: true,
      message: 'User registered successfully.',
    };
    registerUser.mockResolvedValueOnce(response);

    const { onSuccess } = renderRegisterForm();

    await user.type(screen.getByLabelText(/name/i), 'Alice Smith');
    await user.type(screen.getByLabelText(/email/i), 'alice@example.com');
    await user.type(screen.getByLabelText(/^password/i), 'Secret123');
    await user.type(screen.getByLabelText(/confirm password/i), 'Secret123');
    await user.click(screen.getByRole('button', { name: /register|sign up|create account/i }));

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalledTimes(1);
    });
    expect(onSuccess).toHaveBeenCalledWith(response);
  });

  it('displays "Email already registered" when the server responds with 409', async () => {
    const user = userEvent.setup();
    const conflictError = Object.assign(new Error('Email already registered'), {
      status: 409,
    });
    registerUser.mockRejectedValueOnce(conflictError);

    const { onSuccess } = renderRegisterForm();

    await user.type(screen.getByLabelText(/name/i), 'Alice Smith');
    await user.type(screen.getByLabelText(/email/i), 'alice@example.com');
    await user.type(screen.getByLabelText(/^password/i), 'Secret123');
    await user.type(screen.getByLabelText(/confirm password/i), 'Secret123');
    const submitButton = screen.getByRole('button', { name: /register|sign up|create account/i });
    await user.click(submitButton);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Email already registered');
    expect(onSuccess).not.toHaveBeenCalled();
    expect(submitButton).not.toBeDisabled();
  });
});
