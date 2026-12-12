// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

import { getUpcomingEvents } from '../../../src/api/events.api.js';
import EventsDashboard from '../../../src/features/events/EventsDashboard.jsx';

vi.mock('../../../src/api/events.api.js', () => ({
  getUpcomingEvents: vi.fn(),
  searchEvents: vi.fn(),
}));

const mockFetch = vi.fn();

const jsonResponse = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

const daysFromNow = (days) =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

const hoursAgo = (hours) =>
  new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();

const buildEvent = (overrides = {}) => ({
  id: '1',
  eventCode: 'EVT-101',
  name: 'Jazz Night',
  venue: 'City Hall',
  category: 'concert',
  startsAt: daysFromNow(10),
  ticketPrice: 50,
  seatsAvailable: 5,
  ...overrides,
});

const renderDashboard = () => render(createElement(EventsDashboard));

describe('EventsDashboard booking flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', mockFetch);
    getUpcomingEvents.mockResolvedValue({
      success: true,
      message: 'Events retrieved successfully.',
      data: [buildEvent()],
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    cleanup();
  });

  it('enables Book for upcoming events with seats and disables it for sold-out or started events', async () => {
    getUpcomingEvents.mockResolvedValueOnce({
      success: true,
      message: 'Events retrieved successfully.',
      data: [
        buildEvent({ id: '1', name: 'Upcoming Show', seatsAvailable: 5, startsAt: daysFromNow(5) }),
        buildEvent({ id: '2', name: 'Sold Out Show', seatsAvailable: 0, startsAt: daysFromNow(6) }),
        buildEvent({ id: '3', name: 'Started Show', seatsAvailable: 10, startsAt: hoursAgo(2) }),
      ],
    });

    renderDashboard();

    const cards = await screen.findAllByRole('article');
    expect(cards).toHaveLength(3);

    const startedCard = screen.getByText('Started Show').closest('article');
    const upcomingCard = screen.getByText('Upcoming Show').closest('article');
    const soldOutCard = screen.getByText('Sold Out Show').closest('article');

    expect(within(upcomingCard).getByRole('button', { name: /book/i })).toBeEnabled();
    expect(within(soldOutCard).getByRole('button', { name: /book/i })).toBeDisabled();
    expect(within(startedCard).getByRole('button', { name: /book/i })).toBeDisabled();
  });

  it('opens a ticket picker starting at 1 with min 1 and max equal to seats available', async () => {
    const user = userEvent.setup();
    getUpcomingEvents.mockResolvedValueOnce({
      success: true,
      message: 'Events retrieved successfully.',
      data: [buildEvent({ seatsAvailable: 3 })],
    });

    renderDashboard();
    await screen.findByText('Jazz Night');

    await user.click(screen.getByRole('button', { name: /book/i }));

    const dialog = await screen.findByRole('dialog');
    const ticketInput = within(dialog).getByLabelText(/ticket/i);

    expect(ticketInput).toHaveValue(1);
    expect(ticketInput).toHaveAttribute('min', '1');
    expect(ticketInput).toHaveAttribute('max', '3');
  });

  it.each(['0', '-2', '1.5'])(
    'rejects invalid ticket count (%s) without calling the booking API',
    async (invalidValue) => {
      const user = userEvent.setup();
      renderDashboard();
      await screen.findByText('Jazz Night');

      await user.click(screen.getByRole('button', { name: /book/i }));

      const dialog = await screen.findByRole('dialog');
      const ticketInput = within(dialog).getByLabelText(/ticket/i);
      const confirmButton = within(dialog).getByRole('button', { name: /confirm|book/i });

      fireEvent.change(ticketInput, { target: { value: invalidValue } });
      await user.click(confirmButton);

      expect(await within(dialog).findByRole('alert')).toBeInTheDocument();
      expect(mockFetch).not.toHaveBeenCalled();
    },
  );

  it('books tickets, closes the modal, shows a success message, and decrements seats available', async () => {
    const user = userEvent.setup();
    mockFetch.mockResolvedValueOnce(
      jsonResponse(
        {
          success: true,
          message: 'Tickets booked successfully.',
          data: { id: '99', eventId: '1', tickets: 2 },
        },
        201,
      ),
    );

    renderDashboard();
    await screen.findByText('Jazz Night');

    await user.click(screen.getByRole('button', { name: /book/i }));

    const dialog = await screen.findByRole('dialog');
    const ticketInput = within(dialog).getByLabelText(/ticket/i);

    fireEvent.change(ticketInput, { target: { value: '2' } });
    await user.click(within(dialog).getByRole('button', { name: /confirm|book/i }));

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    const [url, options] = mockFetch.mock.calls[0];
    expect(url).toMatch(/\/api\/events\/1\/book$/);
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toEqual({ tickets: 2 });

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    expect(await screen.findByText(/booked successfully/i)).toBeInTheDocument();
    expect(screen.getByText(/3 seats available/i)).toBeInTheDocument();
  });

  it.each([
    'Only 1 seat(s) available for this event.',
    'Cannot book an event that has already started or ended.',
  ])(
    'shows the server message and keeps seats unchanged on 409 error: %s',
    async (serverMessage) => {
      const user = userEvent.setup();
      mockFetch.mockResolvedValueOnce(
        jsonResponse({ success: false, message: serverMessage }, 409),
      );

      renderDashboard();
      await screen.findByText('Jazz Night');

      await user.click(screen.getByRole('button', { name: /book/i }));

      const dialog = await screen.findByRole('dialog');
      const ticketInput = within(dialog).getByLabelText(/ticket/i);

      fireEvent.change(ticketInput, { target: { value: '2' } });
      await user.click(within(dialog).getByRole('button', { name: /confirm|book/i }));

      expect(await screen.findByText(serverMessage)).toBeInTheDocument();
      const card = screen.getByRole('article');
      expect(within(card).getByText(/5 seats available/i)).toBeInTheDocument();
    },
  );
});
