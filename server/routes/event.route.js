import express from 'express';
import {
  addSeats,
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
eventRoute.post('/:id/add-seats', authenticate, requireAdmin, addSeats);
eventRoute.put('/:id', authenticate, requireAdmin, updateEvent);
eventRoute.delete('/:id', authenticate, requireAdmin, deleteEvent);

export default eventRoute;
