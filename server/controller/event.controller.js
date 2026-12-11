import { AppError } from '../exception/CustomError.js';
import { createEventFlow } from '../service/event.service.js';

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

export { createEvent };
