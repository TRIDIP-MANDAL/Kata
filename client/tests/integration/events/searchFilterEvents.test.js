// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';

import { getUpcomingEvents, searchEvents } from '../../../src/api/events.api.js';
import EventsDashboard from '../../../src/features/events/EventsDashboard.jsx';

vi.mock('../../../src/api/events.api.js', () => ({
  getUpcomingEvents: vi.fn(),
  searchEvents: vi.fn(),
}));

const daysFromNow = (days) =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

const buildEvent = (overrides = {}) => ({
  id: '1',
  eventCode: 'EVT-101',
  name: 'Jazz Night',
  venue: 'City Hall',
  category: 'concert',
  startsAt: daysFromNow(10),
  ticketPrice: 50,
  seatsAvailable: 40,
  ...overrides,
});

const renderDashboard = () => render(createElement(EventsDashboard));

describe('EventsDashboard search and filters', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUpcomingEvents.mockResolvedValue({
      success: true,
      message: 'Events retrieved successfully.',
      data: [buildEvent()],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
  });

  it('renders filter controls and applies a category filter', async () => {
    const user = userEvent.setup();
    const conferenceEvent = buildEvent({
      id: '2',
      name: 'Tech Summit',
      category: 'conference',
    });

    searchEvents.mockResolvedValueOnce({
      success: true,
      message: 'Events retrieved successfully.',
      data: [conferenceEvent],
    });

    renderDashboard();
    await screen.findByText('Jazz Night');

    expect(screen.getByLabelText(/search|name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/venue/i)).toBeInTheDocument();
    const categorySelect = screen.getByLabelText(/category/i);
    expect(screen.getByLabelText(/min price/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/max price/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/start date/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/end date/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /reset/i })).toBeInTheDocument();

    await user.selectOptions(categorySelect, 'conference');

    await waitFor(() => {
      expect(searchEvents).toHaveBeenCalledWith(
        expect.objectContaining({ category: 'conference' }),
      );
    });
    expect(await screen.findByText('Tech Summit')).toBeInTheDocument();
  });

  it('debounces text search so rapid typing triggers a single API call', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    searchEvents.mockResolvedValue({
      success: true,
      message: 'Events retrieved successfully.',
      data: [buildEvent({ name: 'Rock Fest' })],
    });

    renderDashboard();
    await screen.findByText('Jazz Night');

    const searchInput = screen.getByLabelText(/search|name/i);
    fireEvent.change(searchInput, { target: { value: 'R' } });
    fireEvent.change(searchInput, { target: { value: 'Ro' } });
    fireEvent.change(searchInput, { target: { value: 'Rock' } });

    expect(searchEvents).not.toHaveBeenCalled();

    vi.advanceTimersByTime(500);

    await waitFor(() => {
      expect(searchEvents).toHaveBeenCalledTimes(1);
    });
    expect(searchEvents).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Rock' }),
    );
  });

  it('shows a validation error and skips the API call when min price exceeds max price', async () => {
    const user = userEvent.setup();
    renderDashboard();
    await screen.findByText('Jazz Night');

    await user.type(screen.getByLabelText(/min price/i), '200');
    searchEvents.mockClear();
    await user.type(screen.getByLabelText(/max price/i), '50');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/min price|minimum price/i);
    expect(searchEvents).not.toHaveBeenCalled();
  });

  it('shows a validation error and skips the API call when start date is after end date', async () => {
    renderDashboard();
    await screen.findByText('Jazz Night');

    fireEvent.change(screen.getByLabelText(/start date/i), {
      target: { value: '2027-05-20' },
    });
    searchEvents.mockClear();
    fireEvent.change(screen.getByLabelText(/end date/i), {
      target: { value: '2027-05-10' },
    });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/start date/i);
    expect(searchEvents).not.toHaveBeenCalled();
  });

  it('shows a no results message when search returns an empty list', async () => {
    const user = userEvent.setup();
    searchEvents.mockResolvedValueOnce({
      success: true,
      message: 'Events retrieved successfully.',
      data: [],
    });

    renderDashboard();
    await screen.findByText('Jazz Night');

    await user.selectOptions(screen.getByLabelText(/category/i), 'theatre');

    expect(
      await screen.findByText(/no (matching |upcoming )?events( found)?/i),
    ).toBeInTheDocument();
  });

  it('resets filters and reloads upcoming events when Reset is clicked', async () => {
    const user = userEvent.setup();
    searchEvents.mockResolvedValueOnce({
      success: true,
      message: 'Events retrieved successfully.',
      data: [buildEvent({ id: '2', name: 'Sports Cup', category: 'sports' })],
    });

    renderDashboard();
    await screen.findByText('Jazz Night');

    const categorySelect = screen.getByLabelText(/category/i);
    await user.selectOptions(categorySelect, 'sports');
    expect(await screen.findByText('Sports Cup')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /reset/i }));

    expect(categorySelect).toHaveValue('');
    await waitFor(() => {
      expect(getUpcomingEvents).toHaveBeenCalledTimes(2);
    });
    expect(await screen.findByText('Jazz Night')).toBeInTheDocument();
  });
});
