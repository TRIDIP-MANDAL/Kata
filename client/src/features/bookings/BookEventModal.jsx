import { useState } from 'react';
import { createBooking } from '../../api/bookings.api.js';
import Button from '../../components/ui/Button.jsx';

const validateTickets = (rawValue, seatsAvailable) => {
  if (rawValue === '' || rawValue === null || rawValue === undefined) {
    return 'Please enter the number of tickets.';
  }

  const parsed = Number(rawValue);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) {
    return 'Ticket count must be a whole number.';
  }

  if (parsed < 1) {
    return 'Ticket count must be at least 1.';
  }

  if (parsed > seatsAvailable) {
    return `You can book at most ${seatsAvailable} ticket(s).`;
  }

  return '';
};

function BookEventModal({ event, onClose, onSuccess }) {
  const [ticketCount, setTicketCount] = useState('1');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const seatsAvailable = Number(event.seatsAvailable);
  const ticketPrice = Number(event.ticketPrice);
  const parsedCount = Number(ticketCount);
  const totalPrice =
    Number.isFinite(parsedCount) && parsedCount > 0 && Number.isFinite(ticketPrice)
      ? (parsedCount * ticketPrice).toFixed(2)
      : '0.00';

  const handleSubmit = async (e) => {
    e.preventDefault();

    const validationError = validateTickets(ticketCount, seatsAvailable);
    if (validationError) {
      setError(validationError);
      return;
    }

    const count = Number(ticketCount);
    setError('');
    setIsSubmitting(true);

    try {
      const response = await createBooking(event.id, count);
      onSuccess?.(event.id, count, response?.message || 'Tickets booked successfully.');
    } catch (err) {
      setError(err?.message || 'Unable to book tickets. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="book-event-title"
        className="w-full max-w-md rounded-lg bg-white p-6 shadow-lg"
      >
        <h2 id="book-event-title" className="text-lg font-semibold text-gray-900">
          Book Tickets — {event.name}
        </h2>
        <p className="mt-1 text-sm text-gray-600">
          {event.venue} · {seatsAvailable} seats available
        </p>

        <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
          <label className="block text-sm font-medium text-gray-700">
            Number of tickets
            <input
              type="number"
              min="1"
              max={seatsAvailable}
              step="1"
              value={ticketCount}
              onChange={(e) => {
                setTicketCount(e.target.value);
                if (error) setError('');
              }}
              className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:outline-none"
            />
          </label>

          <p className="text-sm text-gray-700">
            Total: <span className="font-semibold text-gray-900">${totalPrice}</span>
          </p>

          {error && (
            <p role="alert" className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              disabled={isSubmitting}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="w-full sm:w-auto"
            >
              {isSubmitting ? 'Booking...' : 'Confirm Booking'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default BookEventModal;
