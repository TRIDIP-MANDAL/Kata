// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

import { AuthProvider } from '../../../src/context/AuthContext.jsx';
import AdminEventsPage from '../../../src/features/admin/AdminEventsPage.jsx';

const mockFetch = vi.fn();

const jsonResponse = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

const adminUser = {
  id: '1',
  name: 'Admin User',
  email: 'admin@example.com',
  role: 'admin',
};

const existingEvent = {
  id: '101',
  eventCode: 'EVT-101',
  name: 'Jazz Night',
  venue: 'City Hall',
  category: 'concert',
  startsAt: '2026-12-25T19:00:00.000Z',
  ticketPrice: 50,
  totalSeats: 100,
  seatsAvailable: 40,
};

const renderAdminPage = () => {
  localStorage.setItem('auth_user', JSON.stringify(adminUser));
  return render(
    createElement(
      AuthProvider,
      null,
      createElement(AdminEventsPage),
    ),
  );
};

const openDeleteModal = async (user) => {
  mockFetch.mockResolvedValueOnce(
    jsonResponse({
      success: true,
      message: 'Events fetched successfully.',
      data: [existingEvent],
    }),
  );

  renderAdminPage();
  const card = await screen.findByRole('article');
  await user.click(within(card).getByRole('button', { name: /delete/i }));
  return screen.getByRole('dialog');
};

describe('AdminEventsPage - Delete Event', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.stubGlobal('fetch', mockFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    cleanup();
  });

  it('opens a confirmation modal and closes it on cancel without calling the delete API', async () => {
    const user = userEvent.setup();
    const dialog = await openDeleteModal(user);

    expect(within(dialog).getByText(/jazz night/i)).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: /cancel/i }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Jazz Night')).toBeInTheDocument();
  });

  it('calls the delete API once on confirm and removes the event from the list', async () => {
    const user = userEvent.setup();
    const dialog = await openDeleteModal(user);

    mockFetch.mockResolvedValueOnce(
      jsonResponse({
        success: true,
        message: 'Event deleted successfully.',
      }),
    );

    await user.click(within(dialog).getByRole('button', { name: /confirm|delete/i }));

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    const [url, options] = mockFetch.mock.calls[1];
    expect(url).toMatch(/\/api\/events\/101$/);
    expect(options.method).toBe('DELETE');

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.queryByText('Jazz Night')).not.toBeInTheDocument();
  });

  it('shows the server message and keeps the event when delete is rejected with 409', async () => {
    const user = userEvent.setup();
    const dialog = await openDeleteModal(user);
    const serverMessage = 'Cannot delete event with confirmed bookings.';

    mockFetch.mockResolvedValueOnce(
      jsonResponse({ success: false, message: serverMessage }, 409),
    );

    await user.click(within(dialog).getByRole('button', { name: /confirm|delete/i }));

    expect(await screen.findByText(serverMessage)).toBeInTheDocument();
    expect(within(screen.getByRole('article')).getByText('Jazz Night')).toBeInTheDocument();
  });
});
