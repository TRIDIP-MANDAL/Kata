import { useCallback, useEffect, useState } from 'react';
import { getUpcomingEvents } from '../../api/events.api.js';
import EventCard from '../../components/cards/EventCard.jsx';
import Button from '../../components/ui/Button.jsx';

const sortSoonestFirst = (list) =>
  [...list].sort(
    (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
  );

function EventsDashboard({ onBookEvent }) {
  const [events, setEvents] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const loadEvents = useCallback(async () => {
    setIsLoading(true);
    setError('');

    try {
      const response = await getUpcomingEvents();
      const rows = Array.isArray(response?.data) ? response.data : [];
      setEvents(sortSoonestFirst(rows));
    } catch (err) {
      setError(err?.message || 'Unable to load upcoming events.');
      setEvents([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  if (isLoading) {
    return (
      <section className="mx-auto max-w-6xl px-4 py-8">
        <p className="text-center text-sm text-gray-600">Loading events...</p>
      </section>
    );
  }

  if (error) {
    return (
      <section className="mx-auto max-w-6xl px-4 py-8 text-center">
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
        <Button onClick={loadEvents} variant="secondary" className="mt-4">
          Retry
        </Button>
      </section>
    );
  }

  if (events.length === 0) {
    console.log("noe events ");
    return (
      <section className="mx-auto max-w-6xl px-4 py-8 text-center">
        <p className="text-sm text-gray-600">No upcoming events</p>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-6xl px-4 py-6">
      <h1 className="mb-4 text-2xl font-semibold text-gray-900">Upcoming Events</h1>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {events.map((event) => (
          <EventCard key={event.id} event={event} onBook={onBookEvent} />
        ))}
      </div>
    </section>
  );
}

export default EventsDashboard;
