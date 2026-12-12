// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

import MyBookingsPage from '../../../src/features/bookings/MyBookingsPage.jsx';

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

const buildBooking = (overrides = {}) => ({
  id: '1',
  user_id: '10',
  event_id: '100',
  eventName: 'Jazz Night',
  venue: 'City Hall',
  startsAt: daysFromNow(10),
  num_tickets: 2,
  price_per_ticket: '50.00',
  total_price: '100.00',
  status: 'confirmed',
  booked_at: '2026-12-01T10:30:00.000Z',
  cancelled_at: null,
  ...overrides,
});

const renderPage = () => render(createElement(MyBookingsPage));

describe('MyBookingsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', mockFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    cleanup();
  });

  it('shows a loading state first, then renders bookings with all details', async () => {
    let resolveBookings;
    mockFetch.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveBookings = resolve;
        }),
    );

    const booking = buildBooking();
    const eventYear = String(new Date(booking.startsAt).getUTCFullYear());
    const bookedYear = String(new Date(booking.booked_at).getUTCFullYear());

    renderPage();

    expect(screen.getByText(/loading/i)).toBeInTheDocument();

    resolveBookings(
      jsonResponse({
        success: true,
        message: 'Bookings fetched successfully.',
        data: [booking],
        pagination: { hasMore: false, nextCursor: null },
      }),
    );

    const card = await screen.findByRole('article');

    expect(within(card).getByText('Jazz Night')).toBeInTheDocument();
    expect(within(card).getByText('City Hall')).toBeInTheDocument();
    expect(within(card).getByText(new RegExp(`event date.*${eventYear}`, 'i'))).toBeInTheDocument();
    expect(within(card).getByText(/tickets/i)).toHaveTextContent('2');
    expect(within(card).getByText(/100\.00/)).toBeInTheDocument();
    expect(within(card).getByText(/confirmed/i)).toBeInTheDocument();
    expect(within(card).getByText(new RegExp(`booked on.*${bookedYear}`, 'i'))).toBeInTheDocument();
    expect(screen.queryByText(/loading/i)).not.toBeInTheDocument();
  });

  it('shows "No bookings yet" when the user has no bookings', async () => {
    mockFetch.mockResolvedValueOnce(
      jsonResponse({
        success: true,
        message: 'Bookings fetched successfully.',
        data: [],
        pagination: { hasMore: false, nextCursor: null },
      }),
    );

    renderPage();

    expect(await screen.findByText(/no bookings yet/i)).toBeInTheDocument();
  });

  it('shows Cancel only on confirmed bookings for events that have not started', async () => {
    mockFetch.mockResolvedValueOnce(
      jsonResponse({
        success: true,
        message: 'Bookings fetched successfully.',
        data: [
          buildBooking({
            id: '1',
            eventName: 'Upcoming Confirmed',
            status: 'confirmed',
            startsAt: daysFromNow(5),
          }),
          buildBooking({
            id: '2',
            eventName: 'Already Cancelled',
            status: 'cancelled',
            startsAt: daysFromNow(6),
            cancelled_at: '2026-12-02T12:00:00.000Z',
          }),
          buildBooking({
            id: '3',
            eventName: 'Started Event',
            status: 'confirmed',
            startsAt: hoursAgo(2),
          }),
        ],
        pagination: { hasMore: false, nextCursor: null },
      }),
    );

    renderPage();
    await screen.findByText('Upcoming Confirmed');

    const upcomingCard = screen.getByText('Upcoming Confirmed').closest('article');
    const cancelledCard = screen.getByText('Already Cancelled').closest('article');
    const startedCard = screen.getByText('Started Event').closest('article');

    expect(within(upcomingCard).getByRole('button', { name: /cancel/i })).toBeInTheDocument();
    expect(within(cancelledCard).queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();
    expect(within(startedCard).queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();
  });

  it('cancels a booking in place and removes its Cancel button', async () => {
    const user = userEvent.setup();
    const booking = buildBooking({ id: '42', status: 'confirmed' });

    mockFetch
      .mockResolvedValueOnce(
        jsonResponse({
          success: true,
          message: 'Bookings fetched successfully.',
          data: [booking],
          pagination: { hasMore: false, nextCursor: null },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          success: true,
          message: 'Booking cancelled successfully.',
          data: { ...booking, status: 'cancelled', cancelled_at: '2026-12-13T00:00:00.000Z' },
        }),
      );

    renderPage();
    const card = await screen.findByRole('article');

    await user.click(within(card).getByRole('button', { name: /cancel/i }));

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    const [cancelUrl, cancelOptions] = mockFetch.mock.calls[1];
    expect(cancelUrl).toMatch(/\/api\/bookings\/42\/cancel$/);
    expect(cancelOptions.method).toBe('POST');

    expect(await within(card).findByText(/cancelled/i)).toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();
  });

  it('shows the server message and leaves the booking unchanged when cancel is rejected', async () => {
    const user = userEvent.setup();
    const booking = buildBooking({ id: '7', status: 'confirmed' });
    const serverMessage = 'This booking has already been cancelled.';

    mockFetch
      .mockResolvedValueOnce(
        jsonResponse({
          success: true,
          message: 'Bookings fetched successfully.',
          data: [booking],
          pagination: { hasMore: false, nextCursor: null },
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ success: false, message: serverMessage }, 409));

    renderPage();
    const card = await screen.findByRole('article');

    await user.click(within(card).getByRole('button', { name: /cancel/i }));

    expect(await screen.findByText(serverMessage)).toBeInTheDocument();
    expect(within(card).getByText(/confirmed/i)).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: /cancel/i })).toBeInTheDocument();
  });
});
