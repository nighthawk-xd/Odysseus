const sessions = require('../services/sessions');
const User = require('../models/User');
const { setTimeout: wait } = require('node:timers/promises');

async function attachUser(req, res, next) {
  req.user = res.locals.currentUser = null;
  // These handlers consume their cookies directly, including expired access sessions.
  if (req.method === 'POST' && /^\/(auth\/refresh|logout)\/?$/i.test(req.path)) return next();
  try {
    const auth = req.get('Authorization');
    const access = auth ? auth.match(/^Bearer (.+)$/i)?.[1] : req.cookies.access_token;
    let user = await sessions.authenticate(access);
    if (!user && !auth && req.cookies.refresh_token) {
      user = await sessions.rotate(req.cookies.refresh_token, res);
      if (!user) sessions.clear(res);
    }
    if (req.cookies.jwt_token) res.clearCookie('jwt_token');
    if (user?.temporaryPasswordUntil && !/^\/account\/password\/?$/i.test(req.path)) {
      if (req.method === 'GET' && !req.path.startsWith('/api/')) return res.redirect(303,'/account/password');
      return res.status(403).json({success:false,message:'Change your temporary password before continuing.'});
    }
    req.user = res.locals.currentUser = user;
    next();
  } catch (error) { next(error); }
}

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

// Serialize account removal with trip and listing creation on standalone MongoDB.
function accountWrite(handler) {
  return async (req, res, next) => {
    const scope = { _id: req.user._id };
    try {
      for (let attempt = 0; attempt < 12; attempt++) {
        const until = new Date(Date.now() + 60000);
        const result = await User.updateOne({
          ...scope, role:req.user.role,
          authVersion:req.user.authVersion || {$in:[0,null]},
          $or:[{accountBusyUntil:null},{accountBusyUntil:{$lte:new Date()}}]
        }, { $set:{accountBusyUntil:until} });
        if (result.matchedCount) {
          try {
            return await handler(req, res, next);
          } finally {
            await User.updateOne({ ...scope, accountBusyUntil:until }, { $unset:{accountBusyUntil:1} });
          }
        }
        await wait(40);
      }
      return res.status(409).send('Account busy. Please try again.');
    } catch (error) { next(error); }
  };
}

module.exports = {
  accountWrite,
  attachUser,
  requireAuth,
  requireRole,
};
