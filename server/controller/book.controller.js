import { AppError } from '../exception/CustomError.js';
import { createBookingFlow } from '../service/book.service.js';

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

const createBooking = async (req, res) => {
  try {
    const booking = await createBookingFlow(req.params.id, req.body, req.user.id);
    return res.status(201).json({
      success: true,
      message: 'Tickets booked successfully.',
      data: booking,
    });
  } catch (error) {
    return handleError(res, error, 'Unable to book tickets. Please try again later.');
  }
};

export { createBooking };
