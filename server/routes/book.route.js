import express from 'express';
import {
  cancelBooking,
  createBooking,
  getMyBookings,
} from '../controller/book.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const bookRoute = express.Router({ mergeParams: true });
const myBookingsRoute = express.Router();

bookRoute.post('/', authenticate, createBooking);
myBookingsRoute.get('/me', authenticate, getMyBookings);
myBookingsRoute.post('/:id/cancel', authenticate, cancelBooking);

export { myBookingsRoute };
export default bookRoute;
