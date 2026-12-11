import express from 'express';
import { createEvent, getAllEvents } from '../controller/event.controller.js';
import { authenticate, requireAdmin } from '../middleware/auth.middleware.js';

const eventRoute = express.Router();

eventRoute.get('/', authenticate, getAllEvents);
eventRoute.post('/', authenticate, requireAdmin, createEvent);

export default eventRoute;
