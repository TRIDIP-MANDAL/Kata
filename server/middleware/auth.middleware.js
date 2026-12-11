import jwt from 'jsonwebtoken';

const getTokenFromRequest = (req) => {
  const cookieKey = process.env.COOKIE_KEY;
  return req.signedCookies?.[cookieKey] || req.cookies?.[cookieKey];
};

const verifyExistingSession = (req, res, next) => {
  const token = getTokenFromRequest(req);

  if (!token) return next();
  try {
    const secret = process.env.JWT_SECRET || 'any_harcoded_secretkey';
    req.user = jwt.verify(token, secret);
    return res.status(400).json({success:false, message: 'You are already logged in' });
  } catch (err) {
    return next();
  }
};

const authenticate = (req, res, next) => {
  const token = getTokenFromRequest(req);
  if (!token) {
    return res.status(401).json({ success: false, message: 'Authentication required.' });
  }

  try {
    const secret = process.env.JWT_SECRET || 'any_harcoded_secretkey';
    req.user = jwt.verify(token, secret);
    return next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Invalid or expired authentication token.' });
  }
};

const requireAdmin = (req, res, next) => {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Forbidden: admin access required.' });
  }
  return next();
};

export { authenticate, requireAdmin, verifyExistingSession };
