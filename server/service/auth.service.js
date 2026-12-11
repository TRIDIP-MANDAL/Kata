import bcrypt from 'bcryptjs';
import { ConflictError, ValidationError } from '../exception/CustomError.js';
import { createUser, findUser } from '../repository/auth.repository.js';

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
};

const registerFlow = async (user) => {
  validateRegistration(user);

  const data = await findUser(user.email);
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

export { registerFlow };