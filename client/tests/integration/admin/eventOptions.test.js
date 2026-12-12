// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

import { AuthProvider } from '../../../src/context/AuthContext.jsx';
import AdminEventsPage from '../../../src/features/admin/AdminEventsPage.jsx';

const mockFetch = vi.fn();

const jsonResponse = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

const daysFromNow = (days) =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

const adminUser = {
  id: '1',
  name: 'Admin User',
  email: 'admin@example.com',
  role: 'admin',
};

const normalUser = {
  id: '2',
  name: 'Alice Smith',
  email: 'alice@example.com',
  role: 'user',
};

const buildEvent = (overrides = {}) => ({
  id: '101',
  eventCode: 'EVT-101',
  name: 'Jazz Night',
  venue: 'City Hall',
  category: 'concert',
  startsAt: daysFromNow(10),
  ticketPrice: 50,
  seatsAvailable: 40,
  ...overrides,
});

const renderAdminPage = (user, props = {}) => {
  if (user) {
    localStorage.setItem('auth_user', JSON.stringify(user));
  }

  return render(
    createElement(
      AuthProvider,
      null,
      createElement(AdminEventsPage, props),
    ),
  );
};

describe('AdminEventsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.stubGlobal('fetch', mockFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    cleanup();
  });

  it('shows Add, Edit, Delete, and Add Seats controls for an admin', async () => {
    const onRedirect = vi.fn();
    mockFetch.mockResolvedValueOnce(
      jsonResponse({
        success: true,
        message: 'Events fetched successfully.',
        data: [buildEvent()],
      }),
    );

    renderAdminPage(adminUser, { onRedirect });

    const card = await screen.findByRole('article');

    expect(onRedirect).not.toHaveBeenCalled();
    expect(within(card).getByText('Jazz Night')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^add(\s+event)?$/i })).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: /edit/i })).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: /delete/i })).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: /add seats/i })).toBeInTheDocument();
  });

  it('redirects a normal user away and hides admin controls', async () => {
    const onRedirect = vi.fn();

    renderAdminPage(normalUser, { onRedirect });

    await waitFor(() => {
      expect(onRedirect).toHaveBeenCalledTimes(1);
    });

    expect(mockFetch).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /^add(\s+event)?$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /edit/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /delete/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /add seats/i })).not.toBeInTheDocument();
  });
});
