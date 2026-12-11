import jwt from 'jsonwebtoken';

const verifyExistingSession = (req, res, next) => {
  const token = req.signedCookies?.[process.env.COOKIE_KEY] || req.cookies?.[process.env.COOKIE_KEY];
  console.log(" token ", token);

  if (!token) return next();
  try {
    const secret = process.env.JWT_SECRET || 'any_harcoded_secretkey';
    req.user = jwt.verify(token, secret);
    return res.status(400).json({success:false, message: 'You are already logged in' });
  } catch (err) {
    return next();
  }
};

export { verifyExistingSession };
