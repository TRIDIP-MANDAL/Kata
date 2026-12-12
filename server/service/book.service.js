import { ConflictError, NotFoundError, ValidationError } from '../exception/CustomError.js';
import { createBookingWithSeatDecrement } from '../repository/book.repository.js';

const POSITIVE_INT_ID_REGEX = /^[1-9]\d*$/;
const MAX_BIGINT = 9223372036854775807n;
const MAX_INT_32 = 2147483647;

const parseEventId = (rawId) => {
  if (typeof rawId !== 'string' || !POSITIVE_INT_ID_REGEX.test(rawId)) {
    throw new ValidationError('Event ID must be a positive integer.');
  }
  if (BigInt(rawId) > MAX_BIGINT) {
    throw new ValidationError('Event ID must be a valid positive integer.');
  }
  return rawId;
};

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

export { createBookingFlow };
