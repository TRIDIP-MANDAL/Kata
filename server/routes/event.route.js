import express from 'express';
import {
  createEvent,
  getAllEvents,
  searchEvents,
  updateEvent,
} from '../controller/event.controller.js';
import { authenticate, requireAdmin } from '../middleware/auth.middleware.js';

const eventRoute = express.Router();

eventRoute.get('/', authenticate, getAllEvents);
eventRoute.get('/search', authenticate, searchEvents);
eventRoute.post('/', authenticate, requireAdmin, createEvent);
eventRoute.put('/:id', authenticate, requireAdmin, updateEvent);

export default eventRoute;
