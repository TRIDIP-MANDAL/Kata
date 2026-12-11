import { ConflictError, ValidationError } from '../exception/CustomError.js';
import {
  createEvent,
  findEventByCode,
  findUpcomingEvents,
  searchUpcomingEvents,
} from '../repository/event.repository.js';

const VALID_CATEGORIES = new Set(['concert', 'conference', 'sports', 'theatre', 'other']);
const MAX_INT_32 = 2147483647;
const MAX_TICKET_PRICE = 100000000;
const REQUIRED_FIELDS = [
  'event_code',
  'name',
  'venue',
  'starts_at',
  'ticket_price',
  'total_seats',
  'seats_available',
];

const validateRequiredString = (value, fieldName, maxLength) => {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ValidationError(`${fieldName} is required and must be a non-empty string.`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new ValidationError(`${fieldName} must be ${maxLength} characters or fewer.`);
  }
  return trimmed;
};

const validateDate = (value, fieldName) => {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ValidationError(`${fieldName} must be a valid date string.`);
  }
  const timestamp = Date.parse(value);
  if (Number.isNaN(timestamp)) {
    throw new ValidationError(`${fieldName} must be a valid date string.`);
  }
  return new Date(timestamp);
};

const validateInteger = (value, fieldName, minValue) => {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw new ValidationError(`${fieldName} must be a whole number.`);
  }
  if (value < minValue || value > MAX_INT_32) {
    throw new ValidationError(`${fieldName} must be between ${minValue} and ${MAX_INT_32}.`);
  }
  return value;
};

const validateTicketPrice = (value) => {
  if (
    typeof value === 'boolean' ||
    typeof value === 'object' ||
    (typeof value === 'string' && value.trim() === '')
  ) {
    throw new ValidationError('ticket_price must be a valid non-negative number.');
  }
  const price = Number(value);
  if (!Number.isFinite(price) || price < 0) {
    throw new ValidationError('ticket_price must be a valid non-negative number.');
  }
  if (price >= MAX_TICKET_PRICE) {
    throw new ValidationError('ticket_price exceeds DECIMAL(10, 2) precision.');
  }
  return price;
};

const validateEventPayload = (payload) => {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ValidationError('An event request body is required.');
  }

  for (const field of REQUIRED_FIELDS) {
    if (payload[field] === undefined || payload[field] === null) {
      throw new ValidationError(`${field} is required.`);
    }
  }

  const eventCode = validateRequiredString(payload.event_code, 'event_code', 50);
  const name = validateRequiredString(payload.name, 'name', 200);
  const venue = validateRequiredString(payload.venue, 'venue', 200);

  let description = null;
  if (payload.description !== undefined && payload.description !== null) {
    if (typeof payload.description !== 'string') {
      throw new ValidationError('description must be a string.');
    }
    description = payload.description;
  }

  let category = 'other';
  if (payload.category !== undefined && payload.category !== null) {
    if (typeof payload.category !== 'string' || !VALID_CATEGORIES.has(payload.category)) {
      throw new ValidationError(
        'category must be one of: concert, conference, sports, theatre, other.',
      );
    }
    category = payload.category;
  }

  const startsAt = validateDate(payload.starts_at, 'starts_at');
  let endsAt = null;
  if (payload.ends_at !== undefined && payload.ends_at !== null) {
    endsAt = validateDate(payload.ends_at, 'ends_at');
    if (endsAt.getTime() <= startsAt.getTime()) {
      throw new ValidationError('ends_at must be later than starts_at.');
    }
  }

  const ticketPrice = validateTicketPrice(payload.ticket_price);
  const totalSeats = validateInteger(payload.total_seats, 'total_seats', 1);
  const seatsAvailable = validateInteger(payload.seats_available, 'seats_available', 0);

  if (seatsAvailable > totalSeats) {
    throw new ValidationError('seats_available cannot exceed total_seats.');
  }

  return {
    event_code: eventCode,
    name,
    description,
    category,
    venue,
    starts_at: startsAt,
    ends_at: endsAt,
    ticket_price: ticketPrice,
    total_seats: totalSeats,
    seats_available: seatsAvailable,
  };
};

const createEventFlow = async (payload, userId) => {
  const validatedEvent = validateEventPayload(payload);

  const existing = await findEventByCode(validatedEvent.event_code);
  if (existing.rows.length > 0) {
    throw new ConflictError('An event with this event code already exists.');
  }

  try {
    const result = await createEvent({
      ...validatedEvent,
      created_by: userId,
    });
    return result.rows[0];
  } catch (error) {
    if (error.code === '23505') {
      throw new ConflictError('An event with this event code already exists.');
    }
    throw error;
  }
};

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

const parsePositiveIntParam = (value, fieldName, defaultValue) => {
  if (value === undefined) {
    return defaultValue;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new ValidationError(`${fieldName} must be a positive integer.`);
  }
  return parsed;
};

const getAllEventsFlow = async (query = {}) => {
  const page = parsePositiveIntParam(query.page, 'page', DEFAULT_PAGE);
  const rawLimit = parsePositiveIntParam(query.limit, 'limit', DEFAULT_LIMIT);
  const limit = Math.min(rawLimit, MAX_LIMIT);
  const offset = (page - 1) * limit;

  const result = await findUpcomingEvents({ limit, offset });
  return result.rows;
};

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const parseOptionalTextFilter = (value, fieldName) => {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new ValidationError(`${fieldName} must be a string.`);
  }
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
};

const parseOptionalPriceFilter = (value, fieldName) => {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ValidationError(`${fieldName} must be a valid non-negative number.`);
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed >= MAX_TICKET_PRICE) {
    throw new ValidationError(`${fieldName} must be a valid non-negative number.`);
  }
  return parsed;
};

const parseOptionalDateFilter = (value, fieldName, { endOfDay = false } = {}) => {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ValidationError(`${fieldName} must be a valid date.`);
  }
  const trimmed = value.trim();

  if (DATE_ONLY_REGEX.test(trimmed)) {
    const [year, month, day] = trimmed.split('-').map(Number);
    const date = endOfDay
      ? new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999))
      : new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));

    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      throw new ValidationError(`${fieldName} must be a valid date.`);
    }
    return date;
  }

  const timestamp = Date.parse(trimmed);
  if (Number.isNaN(timestamp)) {
    throw new ValidationError(`${fieldName} must be a valid date.`);
  }
  return new Date(timestamp);
};

const searchEventsFlow = async (query = {}) => {
  const name = parseOptionalTextFilter(query.name, 'name');
  const venue = parseOptionalTextFilter(query.venue, 'venue');

  let category;
  if (query.category !== undefined) {
    if (typeof query.category !== 'string' || !VALID_CATEGORIES.has(query.category)) {
      throw new ValidationError(
        'category must be one of: concert, conference, sports, theatre, other.',
      );
    }
    category = query.category;
  }

  const minPrice = parseOptionalPriceFilter(query.minPrice, 'minPrice');
  const maxPrice = parseOptionalPriceFilter(query.maxPrice, 'maxPrice');
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    throw new ValidationError('minPrice cannot be greater than maxPrice.');
  }

  const startDate = parseOptionalDateFilter(query.startDate, 'startDate', { endOfDay: false });
  const endDate = parseOptionalDateFilter(query.endDate, 'endDate', { endOfDay: true });
  if (startDate !== undefined && endDate !== undefined && startDate.getTime() > endDate.getTime()) {
    throw new ValidationError('startDate cannot be greater than endDate.');
  }

  const page = parsePositiveIntParam(query.page, 'page', DEFAULT_PAGE);
  const rawLimit = parsePositiveIntParam(query.limit, 'limit', DEFAULT_LIMIT);
  const limit = Math.min(rawLimit, MAX_LIMIT);
  const offset = (page - 1) * limit;

  const result = await searchUpcomingEvents({
    name,
    venue,
    category,
    minPrice,
    maxPrice,
    startDate,
    endDate,
    limit,
    offset,
  });
  return result.rows;
};

export { createEventFlow, getAllEventsFlow, searchEventsFlow };
