import { useState } from 'react';
import { addSeats } from '../../api/events.api.js';
import Button from '../../components/ui/Button.jsx';

const validateSeats = (rawValue) => {
  if (rawValue === '' || rawValue === null || rawValue === undefined || String(rawValue).trim() === '') {
    return 'Please enter the number of seats to add.';
  }

  const parsed = Number(rawValue);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) {
    return 'Seats must be a whole number.';
  }

  if (parsed < 1) {
    return 'Seats must be at least 1.';
  }

  return '';
};

function AddSeatsModal({ event, onClose, onSuccess }) {
  const [seats, setSeats] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();

    const validationError = validateSeats(seats);
    if (validationError) {
      setError(validationError);
      return;
    }

    setError('');
    setIsSubmitting(true);

    try {
      const response = await addSeats(event.id, Number(seats));
      onSuccess?.(response?.data);
    } catch (err) {
      setError(err?.message || 'Unable to add seats. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-seats-title"
        className="w-full max-w-md rounded-lg bg-white p-6 shadow-lg"
      >
        <h2 id="add-seats-title" className="text-lg font-semibold text-gray-900">
          Add Seats — {event.name}
        </h2>
        <p className="mt-1 text-sm text-gray-600">
          Currently {event.seatsAvailable} seats available
        </p>

        <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
          <label className="block text-sm font-medium text-gray-700">
            Seats to add
            <input
              type="number"
              min="1"
              step="1"
              value={seats}
              onChange={(e) => {
                setSeats(e.target.value);
                if (error) setError('');
              }}
              className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:outline-none"
            />
          </label>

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
            <Button type="submit" disabled={isSubmitting} className="w-full sm:w-auto">
              {isSubmitting ? 'Adding...' : 'Add Seats'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default AddSeatsModal;
