// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@testing-library/jest-dom/vitest';

import { AuthProvider } from '../../../src/context/AuthContext.jsx';
import AppRoutes from '../../../src/routes/AppRoutes.jsx';

vi.mock('../../../src/api/events.api.js', () => ({
  getUpcomingEvents: vi.fn(),
  searchEvents: vi.fn(),
}));

vi.mock('../../../src/api/bookings.api.js', () => ({
  getMyBookings: vi.fn(),
  cancelBooking: vi.fn(),
}));

import { getUpcomingEvents } from '../../../src/api/events.api.js';
import { getMyBookings } from '../../../src/api/bookings.api.js';

const daysFromNow = (days) =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

const sampleEvent = {
  id: '1',
  eventCode: 'EVT-101',
  name: 'Jazz Night',
  venue: 'City Hall',
  category: 'concert',
  startsAt: daysFromNow(10),
  ticketPrice: 50,
  seatsAvailable: 25,
};

const normalUser = {
  id: 'u1',
  name: 'Alice',
  email: 'alice@example.com',
  role: 'user',
};

const adminUser = {
  id: 'a1',
  name: 'Admin',
  email: 'admin@example.com',
  role: 'admin',
};

const renderAtRoute = (initialRoute, user = null) => {
  localStorage.clear();
  if (user) {
    localStorage.setItem('auth_user', JSON.stringify(user));
  }

  return render(
    createElement(
      MemoryRouter,
      { initialEntries: [initialRoute] },
      createElement(AuthProvider, null, createElement(AppRoutes)),
    ),
  );
};

describe('AppRoutes protection and role visibility', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUpcomingEvents.mockResolvedValue({
      success: true,
      data: [sampleEvent],
    });
    getMyBookings.mockResolvedValue({
      success: true,
      data: [],
    });
  });

  afterEach(() => {
    localStorage.clear();
    cleanup();
  });

  it('allows guests to view events on / without Book, My Bookings, or Admin Events options', async () => {
    renderAtRoute('/');

    const card = await screen.findByRole('article');
    expect(within(card).getByText('Jazz Night')).toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: /^book$/i })).not.toBeInTheDocument();

    const nav = screen.getByRole('navigation', { name: /main navigation/i });
    expect(within(nav).queryByRole('link', { name: /my bookings/i })).not.toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: /admin events/i })).not.toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: /login/i })).toBeInTheDocument();
  });

  it('redirects guests away from /dashboard to /login', async () => {
    renderAtRoute('/dashboard');

    expect(await screen.findByRole('heading', { name: /welcome back/i })).toBeInTheDocument();
  });

  it('redirects guests away from /bookings to /login', async () => {
    renderAtRoute('/bookings');

    expect(await screen.findByRole('heading', { name: /welcome back/i })).toBeInTheDocument();
  });

  it('redirects guests away from /admin/events to /login', async () => {
    renderAtRoute('/admin/events');

    expect(await screen.findByRole('heading', { name: /welcome back/i })).toBeInTheDocument();
  });

  it('allows logged-in users to access /dashboard with Book option and see My Bookings link', async () => {
    renderAtRoute('/dashboard', normalUser);

    const card = await screen.findByRole('article');
    expect(within(card).getByRole('button', { name: /^book$/i })).toBeInTheDocument();

    const nav = screen.getByRole('navigation', { name: /main navigation/i });
    expect(within(nav).getByRole('link', { name: /my bookings/i })).toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: /admin events/i })).not.toBeInTheDocument();
  });

  it('allows logged-in users to access /bookings', async () => {
    renderAtRoute('/bookings', normalUser);

    expect(await screen.findByRole('heading', { name: /my bookings/i })).toBeInTheDocument();
  });

  it('redirects non-admin users away from /admin/events to /events', async () => {
    renderAtRoute('/admin/events', normalUser);

    expect(await screen.findByRole('heading', { name: /upcoming events/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /add event/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /edit/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /delete/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /add seats/i })).not.toBeInTheDocument();
  });

  it('allows admin users to access /admin/events with create, edit, delete, and add seats options', async () => {
    renderAtRoute('/admin/events', adminUser);

    const nav = screen.getByRole('navigation', { name: /main navigation/i });
    expect(within(nav).getByRole('link', { name: /admin events/i })).toBeInTheDocument();

    const card = await screen.findByRole('article');
    expect(screen.getByRole('button', { name: /add event/i })).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: /edit/i })).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: /delete/i })).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: /add seats/i })).toBeInTheDocument();
  });
});
