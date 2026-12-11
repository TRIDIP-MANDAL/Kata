import { AppError } from '../exception/CustomError.js';
import {
  createEventFlow,
  getAllEventsFlow,
  searchEventsFlow,
  updateEventFlow,
} from '../service/event.service.js';

const handleError = (
  res,
  error,
  fallbackMessage = 'Unable to complete request. Please try again later.',
) => {
  if (error instanceof AppError) {
    return res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });
  }

  return res.status(500).json({
    success: false,
    message: fallbackMessage,
  });
};

const createEvent = async (req, res) => {
  try {
    const event = await createEventFlow(req.body, req.user.id);
    return res.status(201).json({
      success: true,
      message: 'Event created successfully.',
      data: event,
    });
  } catch (error) {
    return handleError(res, error, 'Unable to create event. Please try again later.');
  }
};

const getAllEvents = async (req, res) => {
  try {
    const events = await getAllEventsFlow(req.query);
    return res.status(200).json({
      success: true,
      message: 'Events retrieved successfully.',
      data: events,
    });
  } catch (error) {
    return handleError(res, error, 'Unable to fetch events. Please try again later.');
  }
};

const searchEvents = async (req, res) => {
  try {
    const events = await searchEventsFlow(req.query);
    return res.status(200).json({
      success: true,
      message: 'Events retrieved successfully.',
      data: events,
    });
  } catch (error) {
    return handleError(res, error, 'Unable to search events. Please try again later.');
  }
};

const updateEvent = async (req, res) => {
  try {
    const event = await updateEventFlow(req.params.id, req.body);
    return res.status(200).json({
      success: true,
      message: 'Event updated successfully.',
      data: event,
    });
  } catch (error) {
    return handleError(res, error, 'Unable to update event. Please try again later.');
  }
};

export { createEvent, getAllEvents, searchEvents, updateEvent };
