// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

import { getUpcomingEvents } from '../../../src/api/events.api.js';
import EventsDashboard from '../../../src/features/events/EventsDashboard.jsx';

vi.mock('../../../src/api/events.api.js', () => ({
  getUpcomingEvents: vi.fn(),
}));

const daysFromNow = (days) =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

const hoursAgo = (hours) =>
  new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();

const buildEvent = (overrides = {}) => ({
  id: '1',
  eventCode: 'EVT-101',
  name: 'Summer Music Fest',
  venue: 'City Arena',
  category: 'concert',
  startsAt: daysFromNow(10),
  ticketPrice: 50,
  seatsAvailable: 40,
  ...overrides,
});

const renderDashboard = (props = {}) =>
  render(createElement(EventsDashboard, { ...props }));

describe('EventsDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('shows a loading state first, then renders upcoming event cards soonest first with all details', async () => {
    let resolveEvents;
    getUpcomingEvents.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveEvents = resolve;
        }),
    );

    const laterEvent = buildEvent({
      id: '2',
      eventCode: 'EVT-202',
      name: 'Tech Summit',
      venue: 'Convention Center',
      category: 'conference',
      startsAt: daysFromNow(20),
      ticketPrice: 120,
      seatsAvailable: 15,
    });

    const soonerEvent = buildEvent({
      id: '1',
      eventCode: 'EVT-101',
      name: 'Jazz Night',
      venue: 'Blue Note Hall',
      category: 'concert',
      startsAt: daysFromNow(5),
      ticketPrice: 45,
      seatsAvailable: 30,
    });

    const soonerYear = String(new Date(soonerEvent.startsAt).getUTCFullYear());
    const laterYear = String(new Date(laterEvent.startsAt).getUTCFullYear());

    renderDashboard();

    expect(screen.getByText(/loading/i)).toBeInTheDocument();

    resolveEvents({
      success: true,
      message: 'Events retrieved successfully.',
      data: [laterEvent, soonerEvent],
    });

    const cards = await screen.findAllByRole('article');
    expect(cards).toHaveLength(2);

    // Soonest event should appear first
    expect(within(cards[0]).getByText(soonerEvent.name)).toBeInTheDocument();
    expect(within(cards[0]).getByText(soonerEvent.venue)).toBeInTheDocument();
    expect(within(cards[0]).getByText(new RegExp(soonerEvent.category, 'i'))).toBeInTheDocument();
    expect(within(cards[0]).getByText(new RegExp(soonerYear))).toBeInTheDocument();
    expect(within(cards[0]).getByText(/45/)).toBeInTheDocument();
    expect(within(cards[0]).getByText(/30/)).toBeInTheDocument();

    expect(within(cards[1]).getByText(laterEvent.name)).toBeInTheDocument();
    expect(within(cards[1]).getByText(laterEvent.venue)).toBeInTheDocument();
    expect(within(cards[1]).getByText(new RegExp(laterEvent.category, 'i'))).toBeInTheDocument();
    expect(within(cards[1]).getByText(new RegExp(laterYear))).toBeInTheDocument();
    expect(within(cards[1]).getByText(/120/)).toBeInTheDocument();
    expect(within(cards[1]).getByText(/15/)).toBeInTheDocument();

    expect(screen.queryByText(/loading/i)).not.toBeInTheDocument();
  });

  it('shows "No upcoming events" when the API returns an empty list', async () => {
    getUpcomingEvents.mockResolvedValueOnce({
      success: true,
      message: 'Events retrieved successfully.',
      data: [],
    });

    renderDashboard();

    expect(await screen.findByText(/no upcoming events/i)).toBeInTheDocument();
  });

  it('shows an error message with a retry button when loading fails, and retries on click', async () => {
    const user = userEvent.setup();
    const upcomingEvent = buildEvent({ name: 'Rock Live' });

    getUpcomingEvents
      .mockRejectedValueOnce(new Error('Failed to load events'))
      .mockResolvedValueOnce({
        success: true,
        message: 'Events retrieved successfully.',
        data: [upcomingEvent],
      });

    renderDashboard();

    const alert = await screen.findByRole('alert');
    expect(alert).toBeInTheDocument();

    const retryButton = screen.getByRole('button', { name: /retry/i });
    await user.click(retryButton);

    await waitFor(() => {
      expect(getUpcomingEvents).toHaveBeenCalledTimes(2);
    });

    expect(await screen.findByText('Rock Live')).toBeInTheDocument();
  });

  it('shows a "Sold out" label and disables the Book button for a sold-out event', async () => {
    const soldOutEvent = buildEvent({
      id: '10',
      name: 'Championship Final',
      seatsAvailable: 0,
      startsAt: daysFromNow(7),
    });

    getUpcomingEvents.mockResolvedValueOnce({
      success: true,
      message: 'Events retrieved successfully.',
      data: [soldOutEvent],
    });

    renderDashboard();

    const card = await screen.findByRole('article');
    expect(within(card).getByText(/sold out/i)).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: /book/i })).toBeDisabled();
  });

  it('disables the Book button for an event that has already started', async () => {
    const startedEvent = buildEvent({
      id: '11',
      name: 'Morning Workshop',
      seatsAvailable: 20,
      startsAt: hoursAgo(2),
    });

    getUpcomingEvents.mockResolvedValueOnce({
      success: true,
      message: 'Events retrieved successfully.',
      data: [startedEvent],
    });

    renderDashboard();

    const card = await screen.findByRole('article');
    expect(within(card).getByRole('button', { name: /book/i })).toBeDisabled();
  });
});
