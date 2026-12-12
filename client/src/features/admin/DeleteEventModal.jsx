import { useState } from 'react';
import { deleteEvent } from '../../api/events.api.js';
import Button from '../../components/ui/Button.jsx';

function DeleteEventModal({ event, onClose, onSuccess }) {
  const [error, setError] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  const handleConfirm = async () => {
    setError('');
    setIsDeleting(true);

    try {
      await deleteEvent(event.id);
      onSuccess?.(event.id);
    } catch (err) {
      setError(err?.message || 'Unable to delete event. Please try again.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-event-title"
        className="w-full max-w-md rounded-lg bg-white p-6 shadow-lg"
      >
        <h2 id="delete-event-title" className="text-lg font-semibold text-gray-900">
          Delete Event
        </h2>
        <p className="mt-2 text-sm text-gray-700">
          Are you sure you want to delete <span className="font-semibold">{event.name}</span>?
        </p>

        {error && (
          <p role="alert" className="mt-3 rounded bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={isDeleting}
            className="w-full sm:w-auto"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={handleConfirm}
            disabled={isDeleting}
            className="w-full border-red-300 text-red-700 hover:bg-red-50 sm:w-auto"
          >
            {isDeleting ? 'Deleting...' : 'Confirm Delete'}
          </Button>
        </div>
      </div>
    </div>
  );
}

export default DeleteEventModal;
