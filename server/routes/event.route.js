import express from 'express';
import { createEvent } from '../controller/event.controller.js';
import { authenticate, requireAdmin } from '../middleware/auth.middleware.js';

const eventRoute = express.Router();

eventRoute.post('/', authenticate, requireAdmin, createEvent);

export default eventRoute;
