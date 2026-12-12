import { useCallback, useEffect, useState } from 'react';
import { getUpcomingEvents } from '../../api/events.api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import Button from '../../components/ui/Button.jsx';
import AddEventModal from './AddEventModal.jsx';
import DeleteEventModal from './DeleteEventModal.jsx';
import AddSeatsModal from './AddSeatsModal.jsx';

const formatEventDate = (isoDate) => {
  if (!isoDate) return '';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return String(isoDate);
  }

  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
};

const formatPrice = (price) => {
  const num = Number(price);
  if (!Number.isFinite(num)) {
    return String(price);
  }
  return num.toFixed(2);
};

const normalizeEvent = (event) => ({
  ...event,
  eventCode: event.eventCode ?? event.event_code,
  startsAt: event.startsAt ?? event.starts_at,
  ticketPrice: event.ticketPrice ?? event.ticket_price,
  totalSeats: event.totalSeats ?? event.total_seats,
  seatsAvailable: event.seatsAvailable ?? event.seats_available,
});

function AdminEventsPage({ onRedirect, onAddEvent, onEditEvent, onDeleteEvent, onAddSeats }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [events, setEvents] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [deletingEvent, setDeletingEvent] = useState(null);
  const [addingSeatsEvent, setAddingSeatsEvent] = useState(null);

  const loadEvents = useCallback(async () => {
    setIsLoading(true);
    setError('');

    try {
      const response = await getUpcomingEvents();
      const rows = Array.isArray(response?.data) ? response.data : [];
      setEvents(rows);
    } catch (err) {
      setError(err?.message || 'Unable to load events.');
      setEvents([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) {
      onRedirect?.();
      return;
    }

    loadEvents();
  }, [isAdmin, onRedirect, loadEvents]);

  if (!isAdmin) {
    return null;
  }

  const handleAddClick = () => {
    setIsAddOpen(true);
    onAddEvent?.();
  };

  const handleAddSuccess = (createdEvent) => {
    if (createdEvent) {
      setEvents((prev) => [...prev, normalizeEvent(createdEvent)]);
    }
    setIsAddOpen(false);
  };

  const handleEditClick = (event) => {
    setEditingEvent(event);
    onEditEvent?.(event);
  };

  const handleEditSuccess = (updatedEvent) => {
    if (updatedEvent) {
      const normalized = normalizeEvent(updatedEvent);
      setEvents((prev) =>
        prev.map((ev) => (ev.id === normalized.id ? normalized : ev)),
      );
    }
    setEditingEvent(null);
  };

  const handleDeleteClick = (event) => {
    setDeletingEvent(event);
    onDeleteEvent?.(event);
  };

  const handleDeleteSuccess = (deletedId) => {
    setEvents((prev) => prev.filter((ev) => ev.id !== deletedId));
    setDeletingEvent(null);
  };

  const handleAddSeatsClick = (event) => {
    setAddingSeatsEvent(event);
    onAddSeats?.(event);
  };

  const handleAddSeatsSuccess = (updatedEvent) => {
    if (updatedEvent) {
      const normalized = normalizeEvent(updatedEvent);
      setEvents((prev) =>
        prev.map((ev) => (ev.id === normalized.id ? normalized : ev)),
      );
    }
    setAddingSeatsEvent(null);
  };

  return (
    <section className="mx-auto max-w-6xl px-4 py-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold text-gray-900">Manage Events</h1>
        <Button onClick={handleAddClick}>Add Event</Button>
      </div>

      {isLoading ? (
        <p className="py-8 text-center text-sm text-gray-600">Loading events...</p>
      ) : error ? (
        <div className="py-8 text-center">
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
          <Button onClick={loadEvents} variant="secondary" className="mt-4">
            Retry
          </Button>
        </div>
      ) : events.length === 0 ? (
        <p className="py-8 text-center text-sm text-gray-600">No events found</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((event) => (
            <article
              key={event.id}
              className="flex flex-col justify-between rounded-lg border border-gray-200 bg-white p-4 shadow-sm"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-lg font-semibold text-gray-900">{event.name}</h2>
                  <span className="rounded bg-gray-100 px-2 py-0.5 text-xs capitalize text-gray-700">
                    {event.category}
                  </span>
                </div>

                <p className="mt-2 text-sm text-gray-700">{event.venue}</p>
                <p className="mt-1 text-sm text-gray-600">{formatEventDate(event.startsAt)}</p>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="font-medium text-gray-900">${formatPrice(event.ticketPrice)}</span>
                  <span className="text-gray-600">{event.seatsAvailable} seats available</span>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => handleEditClick(event)} className="flex-1">
                  Edit
                </Button>
                <Button variant="secondary" onClick={() => handleAddSeatsClick(event)} className="flex-1">
                  Add Seats
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => handleDeleteClick(event)}
                  className="flex-1 border-red-300 text-red-700 hover:bg-red-50"
                >
                  Delete
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}

      {isAddOpen && (
        <AddEventModal
          onClose={() => setIsAddOpen(false)}
          onSuccess={handleAddSuccess}
        />
      )}

      {editingEvent && (
        <AddEventModal
          event={editingEvent}
          onClose={() => setEditingEvent(null)}
          onSuccess={handleEditSuccess}
        />
      )}

      {deletingEvent && (
        <DeleteEventModal
          event={deletingEvent}
          onClose={() => setDeletingEvent(null)}
          onSuccess={handleDeleteSuccess}
        />
      )}

      {addingSeatsEvent && (
        <AddSeatsModal
          event={addingSeatsEvent}
          onClose={() => setAddingSeatsEvent(null)}
          onSuccess={handleAddSeatsSuccess}
        />
      )}
    </section>
  );
}

export default AdminEventsPage;
