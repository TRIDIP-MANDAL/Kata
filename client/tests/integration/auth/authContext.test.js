// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

import { logoutUser } from '../../../src/api/auth.api.js';
import { AuthProvider, useAuth } from '../../../src/context/AuthContext.jsx';

vi.mock('../../../src/api/auth.api.js', () => ({
  logoutUser: vi.fn(),
}));

const sampleUser = {
  id: 1,
  name: 'Alice Smith',
  email: 'alice@example.com',
  role: 'user',
};

function TestConsumer() {
  const { user, isAuthenticated, login, logout } = useAuth();

  return createElement(
    'div',
    null,
    createElement('p', { 'data-testid': 'auth-status' }, isAuthenticated ? 'authenticated' : 'guest'),
    createElement('p', { 'data-testid': 'auth-user' }, user ? user.email : 'none'),
    createElement('button', { type: 'button', onClick: () => login(sampleUser) }, 'Login'),
    createElement('button', { type: 'button', onClick: () => logout() }, 'Logout'),
  );
}

const renderWithAuth = () =>
  render(createElement(AuthProvider, null, createElement(TestConsumer)));

describe('AuthContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('persists auth state across page refresh after login(user) is called', async () => {
    const user = userEvent.setup();
    const { unmount } = renderWithAuth();

    expect(screen.getByTestId('auth-status')).toHaveTextContent('guest');

    await user.click(screen.getByRole('button', { name: 'Login' }));

    expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated');
    expect(screen.getByTestId('auth-user')).toHaveTextContent(sampleUser.email);

    // Simulate page refresh by unmounting and remounting AuthProvider
    unmount();
    renderWithAuth();

    expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated');
    expect(screen.getByTestId('auth-user')).toHaveTextContent(sampleUser.email);
  });

  it('calls logout API and clears auth state and localStorage when logout() is called', async () => {
    const user = userEvent.setup();
    logoutUser.mockResolvedValueOnce({ success: true, message: 'Logged out ' });
    const { unmount } = renderWithAuth();

    await user.click(screen.getByRole('button', { name: 'Login' }));
    expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated');

    await user.click(screen.getByRole('button', { name: 'Logout' }));

    await waitFor(() => {
      expect(logoutUser).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('auth-status')).toHaveTextContent('guest');
    });
    expect(screen.getByTestId('auth-user')).toHaveTextContent('none');

    // Simulate page refresh to confirm user stays logged out
    unmount();
    renderWithAuth();

    expect(screen.getByTestId('auth-status')).toHaveTextContent('guest');
    expect(screen.getByTestId('auth-user')).toHaveTextContent('none');
  });
});
