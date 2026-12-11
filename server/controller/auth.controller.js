import { AppError } from '../exception/CustomError.js';
import { registerFlow } from '../service/auth.service.js';

const handleError = (res, error) => {
  if (error instanceof AppError) {
    return res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });
  }

  return res.status(500).json({
    success: false,
    message: 'Unable to complete signup. Please try again later.',
  });
};

const register = async (req, res) => {
  try {
    await registerFlow(req.body);
    return res.status(201).json({
      success: true,
      message: 'User registered successfully.',
    });
  } catch (error) {
    return handleError(res, error);
  }
};

export { register };