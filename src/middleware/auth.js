const jwt = require('jsonwebtoken');
const User = require('../models/User');

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) throw new Error('Set JWT_SECRET before starting the application.');

/**
 * Middleware to extract token from Cookie or Authorization header and attach user to req and res.locals
 */
const attachUser = async (req, res, next) => {
  try {
    let token = null;

    if (req.cookies && req.cookies.jwt_token) {
      token = req.cookies.jwt_token;
    } else if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
      req.user = null;
      res.locals.currentUser = null;
      return next();
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    const user = await User.findById(decoded.id).select('-password');

    if (!user) {
      req.user = null;
      res.locals.currentUser = null;
    } else {
      req.user = user;
      res.locals.currentUser = user;
    }
    next();
  } catch (error) {
    req.user = null;
    res.locals.currentUser = null;
    next();
  }
};

/**
 * Guard to require logged-in user
 */
const requireAuth = (req, res, next) => {
  if (!req.user) {
    if (req.method !== 'GET' || req.xhr || req.headers.accept?.includes('application/json')) {
      return res.status(401).json({ success: false, message: 'Authentication required. Please log in.' });
    }
    const path = req.originalUrl.split('?')[0];
    const cabin = typeof req.query.cabin === 'string' && /^[\w-]+$/.test(req.query.cabin);
    const destination = cabin ? path + '?cabin=' + req.query.cabin : path;
    return res.redirect('/login?redirect=' + encodeURIComponent(destination));
  }
  next();
};

/**
 * Guard to restrict access by role: ['admin'], ['owner'], etc.
 */
const requireRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      if (req.xhr || req.headers.accept?.includes('application/json')) {
        return res.status(401).json({ success: false, message: 'Authentication required.' });
      }
      return res.redirect(`/login?redirect=${encodeURIComponent(req.originalUrl)}`);
    }

    if (!roles.includes(req.user.role)) {
      if (req.xhr || req.headers.accept?.includes('application/json')) {
        return res.status(403).json({ success: false, message: 'Access forbidden: Insufficient role permissions.' });
      }
      return res.status(403).render('error', {
        title: 'Access Denied (403)',
        message: `Your account role (${req.user.role}) is not authorized to access this restricted area.`,
        error: { status: 403 },
      });
    }

    next();
  };
};

module.exports = {
  attachUser,
  requireAuth,
  requireRole,
  JWT_SECRET,
};
