import { useState } from 'react';
import { createEvent } from '../../api/events.api.js';
import Button from '../../components/ui/Button.jsx';

const CATEGORIES = ['concert', 'conference', 'sports', 'theatre', 'other'];

const INITIAL_VALUES = {
  eventCode: '',
  name: '',
  venue: '',
  category: '',
  startsAt: '',
  ticketPrice: '',
  totalSeats: '',
};

const INPUT_CLASS =
  'mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:outline-none';

const validateForm = (values) => {
  const errors = {};

  if (!values.eventCode.trim()) {
    errors.eventCode = 'Event code is required.';
  }
  if (!values.name.trim()) {
    errors.name = 'Name is required.';
  }
  if (!values.venue.trim()) {
    errors.venue = 'Venue is required.';
  }
  if (!values.category.trim()) {
    errors.category = 'Category is required.';
  }
  if (!values.startsAt.trim()) {
    errors.startsAt = 'Date and time is required.';
  }
  if (values.ticketPrice.trim() === '') {
    errors.ticketPrice = 'Price is required.';
  } else {
    const price = Number(values.ticketPrice);
    if (!Number.isFinite(price) || price < 0) {
      errors.ticketPrice = 'Price must be a valid non-negative number.';
    }
  }
  if (values.totalSeats.trim() === '') {
    errors.totalSeats = 'Total seats is required.';
  } else {
    const seats = Number(values.totalSeats);
    if (!Number.isInteger(seats) || seats < 1) {
      errors.totalSeats = 'Total seats must be a whole number of at least 1.';
    }
  }

  return errors;
};

function AddEventModal({ onClose, onSuccess }) {
  const [values, setValues] = useState(INITIAL_VALUES);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = (field, value) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: '' }));
    }
    if (serverError) {
      setServerError('');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerError('');

    const errors = validateForm(values);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    const totalSeats = Number(values.totalSeats);
    const payload = {
      event_code: values.eventCode.trim(),
      name: values.name.trim(),
      venue: values.venue.trim(),
      category: values.category,
      starts_at: new Date(values.startsAt).toISOString(),
      ticket_price: Number(values.ticketPrice),
      total_seats: totalSeats,
      seats_available: totalSeats,
    };

    setIsSubmitting(true);
    try {
      const response = await createEvent(payload);
      onSuccess?.(response?.data);
    } catch (err) {
      setServerError(err?.message || 'Unable to create event. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-event-title"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg bg-white p-6 shadow-lg"
      >
        <h2 id="add-event-title" className="text-lg font-semibold text-gray-900">
          Add Event
        </h2>

        <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-3">
          {serverError && (
            <p role="alert" className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">
              {serverError}
            </p>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-sm font-medium text-gray-700">
              Event Code
              <input
                type="text"
                value={values.eventCode}
                onChange={(e) => handleChange('eventCode', e.target.value)}
                className={INPUT_CLASS}
              />
              {fieldErrors.eventCode && (
                <span className="mt-1 block text-xs text-red-600">{fieldErrors.eventCode}</span>
              )}
            </label>

            <label className="block text-sm font-medium text-gray-700">
              Category
              <select
                value={values.category}
                onChange={(e) => handleChange('category', e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Select category</option>
                {CATEGORIES.map((category) => (
                  <option key={category} value={category} className="capitalize">
                    {category.charAt(0).toUpperCase() + category.slice(1)}
                  </option>
                ))}
              </select>
              {fieldErrors.category && (
                <span className="mt-1 block text-xs text-red-600">{fieldErrors.category}</span>
              )}
            </label>
          </div>

          <label className="block text-sm font-medium text-gray-700">
            Name
            <input
              type="text"
              value={values.name}
              onChange={(e) => handleChange('name', e.target.value)}
              className={INPUT_CLASS}
            />
            {fieldErrors.name && (
              <span className="mt-1 block text-xs text-red-600">{fieldErrors.name}</span>
            )}
          </label>

          <label className="block text-sm font-medium text-gray-700">
            Venue
            <input
              type="text"
              value={values.venue}
              onChange={(e) => handleChange('venue', e.target.value)}
              className={INPUT_CLASS}
            />
            {fieldErrors.venue && (
              <span className="mt-1 block text-xs text-red-600">{fieldErrors.venue}</span>
            )}
          </label>

          <label className="block text-sm font-medium text-gray-700">
            Date and Time
            <input
              type="datetime-local"
              value={values.startsAt}
              onChange={(e) => handleChange('startsAt', e.target.value)}
              className={INPUT_CLASS}
            />
            {fieldErrors.startsAt && (
              <span className="mt-1 block text-xs text-red-600">{fieldErrors.startsAt}</span>
            )}
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-sm font-medium text-gray-700">
              Price
              <input
                type="number"
                min="0"
                step="0.01"
                value={values.ticketPrice}
                onChange={(e) => handleChange('ticketPrice', e.target.value)}
                className={INPUT_CLASS}
              />
              {fieldErrors.ticketPrice && (
                <span className="mt-1 block text-xs text-red-600">{fieldErrors.ticketPrice}</span>
              )}
            </label>

            <label className="block text-sm font-medium text-gray-700">
              Total Seats
              <input
                type="number"
                min="1"
                step="1"
                value={values.totalSeats}
                onChange={(e) => handleChange('totalSeats', e.target.value)}
                className={INPUT_CLASS}
              />
              {fieldErrors.totalSeats && (
                <span className="mt-1 block text-xs text-red-600">{fieldErrors.totalSeats}</span>
              )}
            </label>
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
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
              {isSubmitting ? 'Creating...' : 'Create Event'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default AddEventModal;
