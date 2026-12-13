import { useCallback, useEffect, useRef, useState } from 'react';
import { getUpcomingEvents, searchEvents } from '../../api/events.api.js';
import EventCard from '../../components/cards/EventCard.jsx';
import Button from '../../components/ui/Button.jsx';
import EventFilters from './EventFilters.jsx';
import BookEventModal from '../bookings/BookEventModal.jsx';

const INITIAL_FILTERS = {
  name: '',
  venue: '',
  category: '',
  minPrice: '',
  maxPrice: '',
  startDate: '',
  endDate: '',
};

const sortSoonestFirst = (list) =>
  [...list].sort(
    (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
  );

const buildSearchParams = (filters) => {
  const params = {};
  Object.entries(filters).forEach(([key, value]) => {
    const trimmed = String(value).trim();
    if (trimmed !== '') {
      params[key] = trimmed;
    }
  });
  return params;
};

const validateFilters = (filters) => {
  if (filters.minPrice !== '' && filters.maxPrice !== '') {
    if (Number(filters.minPrice) > Number(filters.maxPrice)) {
      return 'Min price cannot be greater than max price.';
    }
  }

  if (filters.startDate !== '' && filters.endDate !== '') {
    if (filters.startDate > filters.endDate) {
      return 'Start date cannot be after end date.';
    }
  }

  return '';
};

function EventsDashboard({ onBookEvent, canBook = true }) {
  const [events, setEvents] = useState([]);
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [validationError, setValidationError] = useState('');
  const [isFiltering, setIsFiltering] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [bookingMessage, setBookingMessage] = useState('');
  const debounceTimerRef = useRef(null);

  const loadUpcoming = useCallback(async () => {
    setIsLoading(true);
    setError('');
    setIsFiltering(false);

    try {
      const response = await getUpcomingEvents();
      const rows = Array.isArray(response?.data) ? response.data : [];
      console.log(" all events ", rows)
      setEvents(sortSoonestFirst(rows));
    } catch (err) {
      setError(err?.message || 'Unable to load upcoming events.');
      setEvents([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const runSearch = useCallback(async (nextFilters) => {
    const params = buildSearchParams(nextFilters);
    if (Object.keys(params).length === 0) {
      await loadUpcoming();
      return;
    }

    setIsLoading(true);
    setError('');
    setIsFiltering(true);

    try {
      const response = await searchEvents(params);
      const rows = Array.isArray(response?.data) ? response.data : [];
      console.log(" all events ", rows)
      setEvents(sortSoonestFirst(rows));
    } catch (err) {
      setError(err?.message || 'Unable to search events.');
      setEvents([]);
    } finally {
      setIsLoading(false);
    }
  }, [loadUpcoming]);

  useEffect(() => {
    loadUpcoming();
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [loadUpcoming]);

  const handleFilterChange = (field, value) => {
    const nextFilters = { ...filters, [field]: value };
    setFilters(nextFilters);

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    const validationMessage = validateFilters(nextFilters);
    setValidationError(validationMessage);
    if (validationMessage) {
      return;
    }

    const shouldDebounce =
      field === 'name' || field === 'venue' || field === 'minPrice' || field === 'maxPrice';
    if (shouldDebounce) {
      debounceTimerRef.current = setTimeout(() => {
        runSearch(nextFilters);
      }, 300);
    } else {
      runSearch(nextFilters);
    }
  };

  const handleReset = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    setFilters(INITIAL_FILTERS);
    setValidationError('');
    loadUpcoming();
  };

  const handleBookClick = (event) => {
    setBookingMessage('');
    setSelectedEvent(event);
    onBookEvent?.(event);
  };

  const handleBookingSuccess = (eventId, ticketsBooked, message) => {
    setEvents((prev) =>
      prev.map((ev) =>
        ev.id === eventId
          ? { ...ev, seatsAvailable: Math.max(0, Number(ev.seatsAvailable) - ticketsBooked) }
          : ev,
      ),
    );
    setSelectedEvent(null);
    setBookingMessage(message);
  };

  return (
    <section className="mx-auto max-w-6xl px-4 py-6">
      <h1 className="mb-4 text-2xl font-semibold text-gray-900">Upcoming Events</h1>

      {bookingMessage && (
        <p
          role="status"
          className="mb-4 rounded-md border border-green-200 bg-green-50 px-4 py-2 text-sm text-green-800"
        >
          {bookingMessage}
        </p>
      )}

      <EventFilters
        filters={filters}
        onChange={handleFilterChange}
        onReset={handleReset}
        validationError={validationError}
      />

      {isLoading ? (
        <p className="py-8 text-center text-sm text-gray-600">Loading events...</p>
      ) : error ? (
        <div className="py-8 text-center">
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
          <Button
            onClick={() => (isFiltering ? runSearch(filters) : loadUpcoming())}
            variant="secondary"
            className="mt-4"
          >
            Retry
          </Button>
        </div>
      ) : events.length === 0 ? (
        <p className="py-8 text-center text-sm text-gray-600">
          {isFiltering ? 'No matching events found' : 'No upcoming events'}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((event) => (
            <EventCard
              key={event.id}
              event={event}
              canBook={canBook}
              onBook={handleBookClick}
            />
          ))}
        </div>
      )}

      {selectedEvent && (
        <BookEventModal
          event={selectedEvent}
          onClose={() => setSelectedEvent(null)}
          onSuccess={handleBookingSuccess}
        />
      )}
    </section>
  );
}

export default EventsDashboard;
