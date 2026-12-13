import Button from '../ui/Button.jsx';

const formatEventDate = (isoDate) => {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return isoDate;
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

function EventCard({ event, onBook, canBook = true }) {
  const isSoldOut = Number(event.seatsAvailable) <= 0;
  const hasStarted = new Date(event.startsAt).getTime() <= Date.now();
  const isDisabled = isSoldOut || hasStarted;

  return (
    <article className="flex flex-col justify-between rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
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
          {isSoldOut ? (
            <span className="font-medium text-red-600">Sold out</span>
          ) : (
            <span className="text-gray-600">{event.seatsAvailable} seats available</span>
          )}
        </div>
      </div>

      {canBook && (
        <div className="mt-4">
          <Button
            disabled={isDisabled}
            onClick={() => onBook?.(event)}
            className="w-full"
          >
            Book
          </Button>
        </div>
      )}
    </article>
  );
}

export default EventCard;
