import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import {
  ConflictError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../exception/CustomError.js';
import { createUser, findUserByEmail } from '../repository/auth.repository.js';

const requiredFields = ['name', 'email', 'password'];

const validateRegistration = (user) => {
  if (!user || typeof user !== 'object' || Array.isArray(user)) {
    throw new ValidationError('A registration request body is required.');
  }

  for (const field of requiredFields) {
    if (typeof user[field] !== 'string' || user[field].trim() === '') {
      throw new ValidationError(`${field} is required.`);
    }
  }

  if (user.name.length > 100) {
    throw new ValidationError('Name must be 100 characters or fewer.');
  }
  if (user.email.length > 100) {
    throw new ValidationError('Email must be 100 characters or fewer.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.email)) {
    throw new ValidationError('A valid email address is required.');
  }
  if ( user.role && (user.role !== 'user')) {
    throw new ValidationError('Only the user role can be assigned during registration.');
  }
  if (user.password.length > 15) {
    throw new ValidationError('Password must be 72 characters or fewer.');
  }
};

const registerFlow = async (user) => {
  validateRegistration(user);

  const data = await findUserByEmail(user.email.trim());
  if(data.rows.length){
      throw new ConflictError("User already exists, please login!")
  }
  const parsedSaltRounds = Number.parseInt(process.env.SALT_ROUNDS, 10);
  const saltRounds = Number.isInteger(parsedSaltRounds) && parsedSaltRounds > 0
    ? parsedSaltRounds
    : 10;

  const hashedPassword = await bcrypt.hash(user.password, saltRounds);

 
  await createUser({
      name: user.name,
      email: user.email,
      password: hashedPassword,
      role: user.role,
    });
};

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not configured, Pleasae try again later');
  }
  return secret;
};

const validateLogin = (credentials) => {
  if (!credentials || typeof credentials !== 'object' || Array.isArray(credentials)) {
    throw new ValidationError('A login request body is required.');
  }

  for (const field of ['email', 'password']) {
    if (typeof credentials[field] !== 'string' || credentials[field].trim() === '') {
      throw new ValidationError(`${field} is required.`);
    }
  }

  if (credentials.email.length > 100) {
    throw new ValidationError('Email must be 100 characters or fewer.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(credentials.email)) {
    throw new ValidationError('A valid email address is required.');
  }
  if (credentials.password.length > 15) {
    throw new ValidationError('Password must be less than 16 characters or fewer.');
  }
};

const loginFlow = async (credentials) => {
  validateLogin(credentials);

  const jwtSecret = getJwtSecret();

  const result = await findUserByEmail(credentials.email.trim());
  if (!result.rows.length) {
    throw new NotFoundError('User not found. Please register first.');
  }

  const user = result.rows[0];
  const isPasswordValid = await bcrypt.compare(credentials.password, user.password);
  if (!isPasswordValid) {
    throw new UnauthorizedError('Invalid password.');
  }

  const token = jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    jwtSecret,
    { expiresIn: '10h' },
  );
   delete user.id;
   delete user.password;
  return { token, user };
};

export { loginFlow, registerFlow };