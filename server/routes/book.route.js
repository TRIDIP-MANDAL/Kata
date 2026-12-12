import express from 'express';
import { createBooking } from '../controller/book.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const bookRoute = express.Router({ mergeParams: true });

bookRoute.post('/', authenticate, createBooking);

export default bookRoute;
