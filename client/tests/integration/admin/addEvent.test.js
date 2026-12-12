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

const openAddModal = async (user) => {
  mockFetch.mockResolvedValueOnce(
    jsonResponse({
      success: true,
      message: 'Events fetched successfully.',
      data: [existingEvent],
    }),
  );

  renderAdminPage();
  await screen.findByText('Jazz Night');
  await user.click(screen.getByRole('button', { name: /add event/i }));
  return screen.getByRole('dialog');
};

const fillValidForm = async (user, dialog) => {
  await user.type(within(dialog).getByLabelText(/code/i), 'EVT-202');
  await user.type(within(dialog).getByLabelText(/name/i), 'Tech Summit');
  await user.type(within(dialog).getByLabelText(/venue/i), 'Expo Center');
  await user.selectOptions(within(dialog).getByLabelText(/category/i), 'conference');
  await user.type(within(dialog).getByLabelText(/date.*time/i), '2026-12-30T10:30');
  await user.type(within(dialog).getByLabelText(/price/i), '120');
  await user.type(within(dialog).getByLabelText(/total seats/i), '200');
};

describe('AdminEventsPage - Add Event', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.stubGlobal('fetch', mockFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    cleanup();
  });

  it('renders all form fields and shows validation errors for each field when submitted empty', async () => {
    const user = userEvent.setup();
    const dialog = await openAddModal(user);

    expect(within(dialog).getByLabelText(/code/i)).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/name/i)).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/venue/i)).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/category/i)).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/date.*time/i)).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/price/i)).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/total seats/i)).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: /create|save|submit/i }));

    expect(within(dialog).getByText(/event code is required/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/name is required/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/venue is required/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/category is required/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/date and time is required/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/price is required/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/total seats is required/i)).toBeInTheDocument();
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('submits valid values, closes the modal, and displays the new event in the list', async () => {
    const user = userEvent.setup();
    const dialog = await openAddModal(user);

    const createdEvent = {
      id: '102',
      eventCode: 'EVT-202',
      name: 'Tech Summit',
      venue: 'Expo Center',
      category: 'conference',
      startsAt: new Date('2026-12-30T10:30').toISOString(),
      ticketPrice: 120,
      seatsAvailable: 200,
    };

    mockFetch.mockResolvedValueOnce(
      jsonResponse(
        {
          success: true,
          message: 'Event created successfully.',
          data: createdEvent,
        },
        201,
      ),
    );

    await fillValidForm(user, dialog);
    await user.click(within(dialog).getByRole('button', { name: /create|save|submit/i }));

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    const [url, options] = mockFetch.mock.calls[1];
    expect(url).toMatch(/\/api\/events$/);
    expect(options.method).toBe('POST');

    const body = JSON.parse(options.body);
    expect(body).toMatchObject({
      event_code: 'EVT-202',
      name: 'Tech Summit',
      venue: 'Expo Center',
      category: 'conference',
      ticket_price: 120,
      total_seats: 200,
      seats_available: 200,
    });
    expect(body.starts_at).toBeTruthy();

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Tech Summit')).toBeInTheDocument();
  });

  it('shows the server message on 409 duplicate event code and keeps entered values', async () => {
    const user = userEvent.setup();
    const dialog = await openAddModal(user);
    const serverMessage = 'An event with this event code already exists.';

    mockFetch.mockResolvedValueOnce(
      jsonResponse({ success: false, message: serverMessage }, 409),
    );

    await fillValidForm(user, dialog);
    await user.click(within(dialog).getByRole('button', { name: /create|save|submit/i }));

    expect(await within(dialog).findByText(serverMessage)).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/code/i)).toHaveValue('EVT-202');
    expect(within(dialog).getByLabelText(/name/i)).toHaveValue('Tech Summit');
    expect(within(dialog).getByLabelText(/venue/i)).toHaveValue('Expo Center');
    expect(within(dialog).getByLabelText(/category/i)).toHaveValue('conference');
    expect(within(dialog).getByLabelText(/date.*time/i)).toHaveValue('2026-12-30T10:30');
    expect(within(dialog).getByLabelText(/price/i)).toHaveValue(120);
    expect(within(dialog).getByLabelText(/total seats/i)).toHaveValue(200);
  });
});
