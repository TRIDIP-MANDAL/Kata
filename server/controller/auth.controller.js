import { AppError } from '../exception/CustomError.js';
import { loginFlow, registerFlow } from '../service/auth.service.js';

const handleError = (res, error, fallbackMessage = 'Unable to complete request. Please try again later.') => {
  if (error instanceof AppError) {
    return res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });
  }

  return res.status(500).json({
    success: false,
    message: fallbackMessage,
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
    return handleError(res, error, 'Unable to complete signup. Please try again later.');
  }
};

const login = async (req, res) => {
  try {
    const { token, user } = await loginFlow(req.body);
    return res.status(200).cookie(process.env.COOKIE_KEY, token, {
      signed: true,
      httpOnly: true,
      sameSite: 'strict'
    }).json({ success: true, message: 'User logged in successfully.', data: user });
  } catch (error) {
    console.log("error login ", error)
    return handleError(res, error, 'Unable to complete login. Please try again later.');
  }
};

const logout = (req, res) => {
  try {
    return res.status(200).clearCookie(process.env.COOKIE_KEY).json({ success: true, message: 'Logged out ' });
  } catch (error) {
    return res.status(500).json({ success: false, message: ' Unable to logout, try again later' });
  }
}

export { login, register, logout };