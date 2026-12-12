import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../exception/CustomError.js';
import {
  cancelBookingWithSeatIncrement,
  createBookingWithSeatDecrement,
  findBookingsByUser,
} from '../repository/book.repository.js';

const POSITIVE_INT_ID_REGEX = /^[1-9]\d*$/;
const MAX_BIGINT = 9223372036854775807n;
const MAX_INT_32 = 2147483647;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;
const BASE64URL_REGEX = /^[A-Za-z0-9_-]+$/;

const parsePositiveBigIntId = (rawId, label) => {
  if (typeof rawId !== 'string' || !POSITIVE_INT_ID_REGEX.test(rawId)) {
    throw new ValidationError(`${label} must be a positive integer.`);
  }
  if (BigInt(rawId) > MAX_BIGINT) {
    throw new ValidationError(`${label} must be a valid positive integer.`);
  }
  return rawId;
};

const parseEventId = (rawId) => parsePositiveBigIntId(rawId, 'Event ID');

const parseBookingId = (rawId) => parsePositiveBigIntId(rawId, 'Booking ID');

const parseTicketsPayload = (payload) => {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ValidationError('A booking request body is required.');
  }

  const { tickets } = payload;

  if (tickets === undefined || tickets === null) {
    throw new ValidationError('tickets is required.');
  }

  if (typeof tickets !== 'number' || !Number.isInteger(tickets)) {
    throw new ValidationError('tickets must be a whole number.');
  }

  if (tickets < 1 || tickets > MAX_INT_32) {
    throw new ValidationError(`tickets must be between 1 and ${MAX_INT_32}.`);
  }

  return tickets;
};

const createBookingFlow = async (rawEventId, payload, userId) => {
  const eventId = parseEventId(rawEventId);
  const numTickets = parseTicketsPayload(payload);

  const result = await createBookingWithSeatDecrement({
    eventId,
    userId,
    numTickets,
  });

  if (!result.created) {
    if (result.reason === 'not_found') {
      throw new NotFoundError('Event not found.');
    }
    if (result.reason === 'event_started') {
      throw new ConflictError('Cannot book an event that has already started or ended.');
    }
    if (result.reason === 'sold_out') {
      throw new ConflictError('This event is sold out.');
    }
    if (result.reason === 'insufficient_seats') {
      throw new ConflictError(
        `Only ${result.seatsAvailable} seat(s) available for this event.`,
      );
    }
  }

  return result.booking;
};

const parseLimit = (rawLimit) => {
  if (rawLimit === undefined) {
    return DEFAULT_LIMIT;
  }

  if (typeof rawLimit !== 'string' || !POSITIVE_INT_ID_REGEX.test(rawLimit)) {
    throw new ValidationError('limit must be a positive integer.');
  }

  const parsedBigInt = BigInt(rawLimit);
  if (parsedBigInt > BigInt(MAX_LIMIT)) {
    return MAX_LIMIT;
  }

  return Number(parsedBigInt);
};

const encodeCursor = (row) => {
  const payload = JSON.stringify({
    bookedAt: row.booked_at_cursor,
    id: row.id,
  });
  return Buffer.from(payload, 'utf8').toString('base64url');
};

const decodeCursor = (rawCursor) => {
  if (rawCursor === undefined) {
    return null;
  }

  if (
    typeof rawCursor !== 'string' ||
    rawCursor.length === 0 ||
    !BASE64URL_REGEX.test(rawCursor)
  ) {
    throw new ValidationError('Invalid pagination cursor.');
  }

  let parsed;
  try {
    const decoded = Buffer.from(rawCursor, 'base64url').toString('utf8');
    parsed = JSON.parse(decoded);
  } catch {
    throw new ValidationError('Invalid pagination cursor.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ValidationError('Invalid pagination cursor.');
  }

  const { bookedAt, id } = parsed;

  if (
    typeof bookedAt !== 'string' ||
    bookedAt.trim() === '' ||
    Number.isNaN(Date.parse(bookedAt))
  ) {
    throw new ValidationError('Invalid pagination cursor.');
  }

  if (
    typeof id !== 'string' ||
    !POSITIVE_INT_ID_REGEX.test(id) ||
    BigInt(id) > MAX_BIGINT
  ) {
    throw new ValidationError('Invalid pagination cursor.');
  }

  return { bookedAt, id };
};

const formatBooking = ({ booked_at_cursor: _cursor, ...booking }) => booking;

const getMyBookingsFlow = async (query = {}, userId) => {
  const limit = parseLimit(query.limit);
  const cursor = decodeCursor(query.cursor);

  const rows = await findBookingsByUser({ userId, limit, cursor });
  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? encodeCursor(pageRows[pageRows.length - 1]) : null;

  return {
    bookings: pageRows.map(formatBooking),
    pagination: {
      hasMore,
      nextCursor,
    },
  };
};

const cancelBookingFlow = async (rawBookingId, userId) => {
  const bookingId = parseBookingId(rawBookingId);

  const result = await cancelBookingWithSeatIncrement({
    bookingId,
    userId,
  });

  if (!result.cancelled) {
    if (result.reason === 'not_found') {
      throw new NotFoundError('Booking not found.');
    }
    if (result.reason === 'forbidden') {
      throw new ForbiddenError('You are not allowed to cancel this booking.');
    }
    if (result.reason === 'already_cancelled') {
      throw new ConflictError('This booking has already been cancelled.');
    }
    if (result.reason === 'event_not_found') {
      throw new NotFoundError('Associated event not found.');
    }
    if (result.reason === 'event_started') {
      throw new ConflictError(
        'Cannot cancel a booking for an event that has already started or ended.',
      );
    }
  }

  return result.booking;
};

export { cancelBookingFlow, createBookingFlow, getMyBookingsFlow };
