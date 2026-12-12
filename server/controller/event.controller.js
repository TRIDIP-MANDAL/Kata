import { AppError } from '../exception/CustomError.js';
import {
  addSeatsFlow,
  createEventFlow,
  deleteEventFlow,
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

const deleteEvent = async (req, res) => {
  try {
    await deleteEventFlow(req.params.id);
    return res.status(200).json({
      success: true,
      message: 'Event deleted successfully.',
    });
  } catch (error) {
    return handleError(res, error, 'Unable to delete event. Please try again later.');
  }
};

const addSeats = async (req, res) => {
  try {
    const event = await addSeatsFlow(req.params.id, req.body);
    return res.status(200).json({
      success: true,
      message: 'Seats added successfully.',
      data: event,
    });
  } catch (error) {
    return handleError(res, error, 'Unable to add seats. Please try again later.');
  }
};

export { addSeats, createEvent, deleteEvent, getAllEvents, searchEvents, updateEvent };
