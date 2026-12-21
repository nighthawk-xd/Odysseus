const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const { origin } = require('../config/pages');

const production = process.env.NODE_ENV === 'production';
const headers = helmet({
  strictTransportSecurity: production ? {maxAge: 31536000, includeSubDomains: false} : false,
  referrerPolicy: {policy: 'strict-origin-when-cross-origin'},
  frameguard: { action: 'deny' },
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", 'https://www.googletagmanager.com'],
      scriptSrcAttr: ["'none'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
      imgSrc: ["'self'", 'https:', 'data:'],
      connectSrc: ["'self'", 'https://*.google-analytics.com', 'https://*.analytics.google.com', 'https://www.googletagmanager.com'],
      frameAncestors: ["'none'"],
      formAction: ["'self'"],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: production ? [] : null
    }
  }
});

function limiter(limit,scope = 'global') {
  const store = require('../config/hosting').hosted ? new (require('../services/rateStore'))(scope) : undefined;
  return rateLimit({
    store, limit, windowMs: 60000, standardHeaders: 'draft-8', legacyHeaders: false,
    handler(req, res) {
      const message = 'Too many requests. Please try again in a minute.';
      if (/^\/api\//i.test(req.path)) return res.status(429).json({success:false,message});
      res.status(429).type('text').send(message);
    }
  });
}

// Browser writes require same-origin evidence. No cross-origin reads are enabled.
function sameOrigin(req, res, next) {
  if (['GET','HEAD','OPTIONS'].includes(req.method)) return next();
  res.set('Cache-Control', 'private, no-store');
  const site = req.get('Sec-Fetch-Site');
  if (site && !['same-origin','none'].includes(site)) return res.sendStatus(403);
  const prod = process.env.NODE_ENV === 'production';
  let source = req.get('Origin');
  try {
    if (!source && req.get('Referer')) source = new URL(req.get('Referer')).origin;
    const expected = prod ? origin() : new URL(req.protocol + '://' + req.get('Host')).origin;
    const bearerOnly = !req.get('Cookie') && /^Bearer /i.test(req.get('Authorization') || '');
    if ((source && source !== expected) || (!source && (prod || site) && !bearerOnly)) {
      return res.sendStatus(403);
    }
  } catch { return res.sendStatus(403); }
  next();
}

module.exports = { headers, limiter, sameOrigin };
