import { useCallback, useEffect, useState } from 'react';
import { cancelBooking, getMyBookings } from '../../api/bookings.api.js';
import Button from '../../components/ui/Button.jsx';

const formatDateTime = (isoDate) => {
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

function MyBookingsPage() {
  const [bookings, setBookings] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [cancellingId, setCancellingId] = useState(null);

  const loadBookings = useCallback(async () => {
    setIsLoading(true);
    setLoadError('');

    try {
      const response = await getMyBookings();
      const rows = Array.isArray(response?.data) ? response.data : [];
      setBookings(rows);
    } catch (err) {
      setLoadError(err?.message || 'Unable to load bookings.');
      setBookings([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const handleCancel = async (bookingId) => {
    setActionError('');
    setCancellingId(bookingId);

    try {
      const response = await cancelBooking(bookingId);
      const updated = response?.data;
      setBookings((prev) =>
        prev.map((booking) =>
          booking.id === bookingId
            ? {
                ...booking,
                status: updated?.status || 'cancelled',
                cancelled_at: updated?.cancelled_at || booking.cancelled_at,
              }
            : booking,
        ),
      );
    } catch (err) {
      setActionError(err?.message || 'Unable to cancel booking.');
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <section className="mx-auto max-w-6xl px-4 py-6">
      <h1 className="mb-4 text-2xl font-semibold text-gray-900">My Bookings</h1>

      {actionError && (
        <p
          role="alert"
          className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700"
        >
          {actionError}
        </p>
      )}

      {isLoading ? (
        <p className="py-8 text-center text-sm text-gray-600">Loading bookings...</p>
      ) : loadError ? (
        <div className="py-8 text-center">
          <p role="alert" className="text-sm text-red-600">
            {loadError}
          </p>
          <Button onClick={loadBookings} variant="secondary" className="mt-4">
            Retry
          </Button>
        </div>
      ) : bookings.length === 0 ? (
        <p className="py-8 text-center text-sm text-gray-600">No bookings yet</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {bookings.map((booking) => {
            const isConfirmed = booking.status === 'confirmed';
            const hasStarted = booking.starts_at
              ? new Date(booking.starts_at).getTime() <= Date.now()
              : false;
            const canCancel = isConfirmed && !hasStarted;

            return (
              <article
                key={booking.id}
                className="flex flex-col justify-between rounded-lg border border-gray-200 bg-white p-4 shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-lg font-semibold text-gray-900">
                      {booking.event_name}
                    </h2>
                    <span
                      className={`rounded px-2 py-0.5 text-xs font-medium capitalize ${
                        isConfirmed
                          ? 'bg-green-100 text-green-800'
                          : 'bg-gray-100 text-gray-700'
                      }`}
                    >
                      {booking.status}
                    </span>
                  </div>

                  <p className="mt-2 text-sm text-gray-700">{booking.venue}</p>
                  <p className="mt-1 text-sm text-gray-600">
                    Event date: {formatDateTime(booking.starts_at)}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="text-gray-700">
                      Tickets: <span className="font-medium">{booking.num_tickets}</span>
                    </span>
                    <span className="font-medium text-gray-900">
                      ${formatPrice(booking.total_price)}
                    </span>
                  </div>

                  <p className="mt-2 text-xs text-gray-500">
                    Booked on: {formatDateTime(booking.booked_at)}
                  </p>
                </div>

                {canCancel && (
                  <div className="mt-4">
                    <Button
                      variant="secondary"
                      disabled={cancellingId === booking.id}
                      onClick={() => handleCancel(booking.id)}
                      className="w-full"
                    >
                      {cancellingId === booking.id ? 'Cancelling...' : 'Cancel'}
                    </Button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default MyBookingsPage;
