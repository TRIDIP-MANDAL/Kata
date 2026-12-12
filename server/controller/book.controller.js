import { AppError } from '../exception/CustomError.js';
import {
  cancelBookingFlow,
  createBookingFlow,
  getMyBookingsFlow,
} from '../service/book.service.js';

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

const getMyBookings = async (req, res) => {
  try {
    const { bookings, pagination } = await getMyBookingsFlow(req.query, req.user.id);
    return res.status(200).json({
      success: true,
      message: 'Bookings fetched successfully.',
      data: bookings,
      pagination,
    });
  } catch (error) {
    return handleError(res, error, 'Unable to fetch bookings. Please try again later.');
  }
};

const cancelBooking = async (req, res) => {
  try {
    const booking = await cancelBookingFlow(req.params.id, req.user.id);
    return res.status(200).json({
      success: true,
      message: 'Booking cancelled successfully.',
      data: booking,
    });
  } catch (error) {
    return handleError(res, error, 'Unable to cancel booking. Please try again later.');
  }
};

export { cancelBooking, createBooking, getMyBookings };
