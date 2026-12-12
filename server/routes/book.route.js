import express from 'express';
import { createBooking, getMyBookings } from '../controller/book.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const bookRoute = express.Router({ mergeParams: true });
const myBookingsRoute = express.Router();

bookRoute.post('/', authenticate, createBooking);
myBookingsRoute.get('/me', authenticate, getMyBookings);

export { myBookingsRoute };
export default bookRoute;
