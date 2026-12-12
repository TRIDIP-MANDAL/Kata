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

const toDateTimeLocal = (isoDate) => {
  const date = new Date(isoDate);
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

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

const openEditModal = async (user) => {
  mockFetch.mockResolvedValueOnce(
    jsonResponse({
      success: true,
      message: 'Events fetched successfully.',
      data: [existingEvent],
    }),
  );

  renderAdminPage();
  const card = await screen.findByRole('article');
  await user.click(within(card).getByRole('button', { name: /edit/i }));
  return screen.getByRole('dialog');
};

describe('AdminEventsPage - Update Event', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.stubGlobal('fetch', mockFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    cleanup();
  });

  it('opens the form pre-filled with the event current values when clicking Edit', async () => {
    const user = userEvent.setup();
    const dialog = await openEditModal(user);

    expect(within(dialog).getByLabelText(/code/i)).toHaveValue('EVT-101');
    expect(within(dialog).getByLabelText(/name/i)).toHaveValue('Jazz Night');
    expect(within(dialog).getByLabelText(/venue/i)).toHaveValue('City Hall');
    expect(within(dialog).getByLabelText(/category/i)).toHaveValue('concert');
    expect(within(dialog).getByLabelText(/date.*time/i)).toHaveValue(
      toDateTimeLocal(existingEvent.startsAt),
    );
    expect(within(dialog).getByLabelText(/price/i)).toHaveValue(50);
    expect(within(dialog).getByLabelText(/total seats/i)).toHaveValue(100);
  });

  it('calls the update API with the event id and new values and updates the list', async () => {
    const user = userEvent.setup();
    const dialog = await openEditModal(user);

    const updatedEvent = {
      ...existingEvent,
      name: 'Jazz Gala',
      venue: 'Grand Arena',
      ticketPrice: 75,
    };

    mockFetch.mockResolvedValueOnce(
      jsonResponse({
        success: true,
        message: 'Event updated successfully.',
        data: updatedEvent,
      }),
    );

    const nameInput = within(dialog).getByLabelText(/name/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Jazz Gala');

    const venueInput = within(dialog).getByLabelText(/venue/i);
    await user.clear(venueInput);
    await user.type(venueInput, 'Grand Arena');

    const priceInput = within(dialog).getByLabelText(/price/i);
    await user.clear(priceInput);
    await user.type(priceInput, '75');

    await user.click(within(dialog).getByRole('button', { name: /save|update/i }));

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    const [url, options] = mockFetch.mock.calls[1];
    expect(url).toMatch(/\/api\/events\/101$/);
    expect(options.method).toBe('PUT');

    const body = JSON.parse(options.body);
    expect(body).toMatchObject({
      event_code: 'EVT-101',
      name: 'Jazz Gala',
      venue: 'Grand Arena',
      category: 'concert',
      ticket_price: 75,
      total_seats: 100,
    });

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Jazz Gala')).toBeInTheDocument();
    expect(screen.getByText('Grand Arena')).toBeInTheDocument();
  });

  it('shows the server message and leaves the list unchanged when update is rejected', async () => {
    const user = userEvent.setup();
    const dialog = await openEditModal(user);
    const serverMessage = 'total_seats cannot be less than the 60 already booked seats.';

    mockFetch.mockResolvedValueOnce(
      jsonResponse({ success: false, message: serverMessage }, 409),
    );

    const nameInput = within(dialog).getByLabelText(/name/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Jazz Gala');

    const totalSeatsInput = within(dialog).getByLabelText(/total seats/i);
    await user.clear(totalSeatsInput);
    await user.type(totalSeatsInput, '20');

    await user.click(within(dialog).getByRole('button', { name: /save|update/i }));

    expect(await within(dialog).findByText(serverMessage)).toBeInTheDocument();
    expect(screen.getByText('Jazz Night')).toBeInTheDocument();
    expect(screen.queryByText('Jazz Gala')).not.toBeInTheDocument();
  });
});
