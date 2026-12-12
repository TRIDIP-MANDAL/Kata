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

const openAddSeatsModal = async (user) => {
  mockFetch.mockResolvedValueOnce(
    jsonResponse({
      success: true,
      message: 'Events fetched successfully.',
      data: [existingEvent],
    }),
  );

  renderAdminPage();
  const card = await screen.findByRole('article');
  await user.click(within(card).getByRole('button', { name: /add seats/i }));
  return screen.getByRole('dialog');
};

describe('AdminEventsPage - Add Seats', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.stubGlobal('fetch', mockFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    cleanup();
  });

  it('calls the add-seats API with { seats } and updates the event seat count in the list', async () => {
    const user = userEvent.setup();
    const dialog = await openAddSeatsModal(user);

    mockFetch.mockResolvedValueOnce(
      jsonResponse({
        success: true,
        message: 'Seats added successfully.',
        data: {
          ...existingEvent,
          totalSeats: 125,
          seatsAvailable: 65,
        },
      }),
    );

    const seatsInput = within(dialog).getByLabelText(/seats/i);
    await user.clear(seatsInput);
    await user.type(seatsInput, '25');
    await user.click(within(dialog).getByRole('button', { name: /add seats|save|submit/i }));

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    const [url, options] = mockFetch.mock.calls[1];
    expect(url).toMatch(/\/api\/events\/101\/add-seats$/);
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toEqual({ seats: 25 });

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(within(screen.getByRole('article')).getByText(/65 seats available/i)).toBeInTheDocument();
  });

  it.each(['0', '-5', '2.5', ''])(
    'shows a validation error for invalid seats value "%s" without calling the API',
    async (invalidValue) => {
      const user = userEvent.setup();
      const dialog = await openAddSeatsModal(user);

      const seatsInput = within(dialog).getByLabelText(/seats/i);
      await user.clear(seatsInput);
      if (invalidValue !== '') {
        await user.type(seatsInput, invalidValue);
      }

      await user.click(within(dialog).getByRole('button', { name: /add seats|save|submit/i }));

      expect(within(dialog).getByRole('alert')).toBeInTheDocument();
      expect(mockFetch).toHaveBeenCalledTimes(1);
    },
  );
});
