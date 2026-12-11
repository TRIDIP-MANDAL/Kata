import express from 'express';

import { login, register, logout} from '../controller/auth.controller.js';
import { verifyExistingSession } from '../middleware/auth.middleware.js';

const authRoute = express.Router();
authRoute.post('/register', verifyExistingSession, register);
authRoute.post('/login', verifyExistingSession, login);

authRoute.get('/logout', logout);

export default authRoute;