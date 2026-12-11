import express from 'express';
import {
  createEvent,
  deleteEvent,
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
eventRoute.delete('/:id', authenticate, requireAdmin, deleteEvent);

export default eventRoute;
