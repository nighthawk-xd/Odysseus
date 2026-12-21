const {hosted,preview} = require('./config/hosting');
if (!hosted) require('dotenv').config();
else process.env.NODE_ENV = 'production';
delete process.env.DEBUG;
if (!['production','development','test'].includes(process.env.NODE_ENV)) throw Error('Set NODE_ENV explicitly.');
const cabinPhotos = require('./config/cabin-photos.json');
const gallery = require('./services/gallery');
const express = require('express');
const path = require('path');
const cookieParser = require('cookie-parser');
const connectDB = require('./config/db');
const { attachUser } = require('./middleware/auth');

// Routes
const uiRoutes = require('./routes/uiRoutes');
const authRoutes = require('./routes/authRoutes');
const cruiseRoutes = require('./routes/cruiseRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const apiRoutes = require('./routes');

const app = express();
const { metadata, mountDiscovery, origin } = require('./config/pages');
origin();
app.disable('x-powered-by');
app.set('query parser', 'simple');
const {headers, limiter, sameOrigin} = require('./middleware/security');
app.use(headers);
app.use(require('./middleware/securityEvents').monitor);
app.use((req, res, next) => {
  res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});
if (hosted) app.set('trust proxy',1);
else if (process.env.TRUST_PROXY) {
  const proxies = process.env.TRUST_PROXY.split(',').map(s => s.trim());
  if (proxies.some(range => /\/0+$/.test(range))) throw Error('Trust only the deployment proxy addresses.');
  app.set('trust proxy', proxies);
}
app.use((req, res, next) => {
  if (process.env.NODE_ENV === 'production') {
    if (!req.originalUrl.startsWith('/')) return res.sendStatus(400);
    if (!req.secure) return res.redirect(308, origin() + req.originalUrl);
    if (hosted && req.get('host')?.toLowerCase() !== new URL(origin()).host) {
      if (!['GET','HEAD'].includes(req.method)) return res.sendStatus(403);
      return res.redirect(307,origin()+req.originalUrl);
    }
    if (preview) res.set('X-Robots-Tag','noindex');
  }
  const id = process.env.GA4_MEASUREMENT_ID || '';
  res.locals.cabinPhoto = id => Object.hasOwn(cabinPhotos, id) ? cabinPhotos[id] : null;
  res.locals.voyagePhoto = cruise => gallery(cruise)[0].thumb;
  res.locals.analyticsId = /^G-[A-Z0-9]{4,20}$/.test(id) && id !== 'G-XXXXXXXXXX' ? id : '';
  next();
});
const PORT = Number(process.env.PORT || 3000);
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) throw Error('Invalid PORT.');
const assets = express.static(path.join(__dirname, '../public'), {dotfiles:'ignore', index:false, redirect:false});
app.use((req, res, next) => {
  if (/^\/(styles\.css|js\/[\w-]+\.js|images\/[\w/-]+\.(?:jpg|png|webp))$/i.test(req.path)) return assets(req, res, next);
  next();
});
if (hosted) app.use(require('./services/runtime').hostedDatabase(connectDB));
// Hosted readiness has already pinged Atlas before reaching this route.
app.get('/health', (req,res) => {
  const ready = !app.locals.draining && (hosted || require('mongoose').connection.readyState === 1);
  res.set('Cache-Control','no-store').status(ready ? 200 : 503).json({status:ready ? 'OK' : 'Unavailable'});
});

app.use(limiter(450));
app.use(sameOrigin);
app.use((req,res,next) => {
  if (req.method === 'POST' && req.get('Content-Type') &&
      !/^(application\/json|application\/x-www-form-urlencoded)(?:\s*;|$)/i.test(req.get('Content-Type'))) return res.sendStatus(415);
  next();
});
app.use(express.json({limit:'32kb', inflate:false}));
app.use(express.urlencoded({extended:false, limit:'32kb', parameterLimit:60, inflate:false}));
app.use(cookieParser(process.env.JWT_SECRET));
app.use(require('./middleware/forms'));
app.use((req, res, next) => {
  res.locals.production = process.env.NODE_ENV === 'production';
  next();
});

// Express EJS Layouts
const expressLayouts = require('express-ejs-layouts');
app.use(expressLayouts);
app.use((req, res, next) => {
  const render = res.render.bind(res);
  res.render = (view, data = {}, callback) => {
    const meta = metadata(view, data, res.statusCode, req.path);
    if (!meta.index || req.user) res.set('Cache-Control', 'private, no-store');
    if (!meta.index) res.set('X-Robots-Tag', 'noindex');
    return render(view, { ...data, meta }, callback);
  };
  next();
});
app.set('layout', 'layout');

// Global Auth Context Middleware
app.use(attachUser);
app.use((req, res, next) => {
  if (req.user || /^\/api\//i.test(req.path)) res.set('Cache-Control','private, no-store');
  next();
});

// Only full, signed-in page views display private cancellation notices.
app.use(async (req, res, next) => {
  res.locals.showTravelerActions = !req.user || req.user.role === 'customer';
  res.locals.cancellations = [];
  if (req.user?.role !== 'customer' || req.method !== 'GET' || req.path.startsWith('/api/') || !req.accepts('html')) return next();
  try {
    res.locals.cancellations = await require('./models/Booking').find({
      userId:req.user._id, status:'cancelled', cancellationUnread:true
    }, 'bookingRef cancellationReason cancellationScope cancellationSource cancellationTitle',
    { sort:{ownerCancelledAt:-1}, limit:20 }).lean();
    next();
  } catch (error) { next(error); }
});

// Global flash & helper middleware
app.use((req, res, next) => {
  res.locals.currentUser = req.user || null;
  res.locals.currentPath = req.path;
  res.locals.returnTo = req.body?.redirectUrl || req.query.redirect || '';
  res.locals.formatCurrency = (num) => {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(num || 0);
  };
  res.locals.formatDate = (date) => {
    if (!date) return '';
    return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };
  next();
});

// View Engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

mountDiscovery(app);

app.get('/thank-you', require('./routes/receipts').thankYou);
app.get('/privacy', (req,res) => res.render('privacy'));
// Mount Routes
app.use('/', uiRoutes);
app.use('/', authRoutes);
app.use('/cruises', cruiseRoutes);
app.use('/booking', bookingRoutes);
app.use('/dashboard', dashboardRoutes);
app.use('/api', apiRoutes);

// 404 Handler
app.use((req, res) => {
  res.status(404).render('error', {
    title: 'Page Not Found (404)',
    message: 'This address may have changed. Return to the homepage or browse the current cruise itineraries.',
    error: { status: 404 },
  });
});

// Global Error Handler
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  console.error('[Server Error]', err.name, err.status || 500);
  if (!res.locals.formatDate) return res.sendStatus(err.status || 500);
  res.status(err.status || 500).render('error', {
    title: 'System Error',
    message: 'The request could not be completed. Please try again later.',
    error: { status: err.status || 500 },
  });
});

// Start Database & Server
async function startServer() {
  try {
    console.log('[Odysseus Engine] Initializing database connection...');
    await connectDB();
    const host = process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1';
    const {close} = await require('./services/runtime').serve(app,PORT,host);
    console.log('Odysseus listening on port',PORT);
    const shutdown = async () => {
      const deadline = setTimeout(() => process.exit(1),25000);
      deadline.unref();
      try { await close(); }
      catch { console.error('Shutdown failed.'); process.exitCode = 1; }
    };
    process.once('SIGTERM',shutdown);
    process.once('SIGINT',shutdown);
  } catch {
    console.error('Startup failed. Check MongoDB connectivity and configuration.');
    await require('mongoose').disconnect();
    process.exitCode = 1;
  }
}

if (!hosted && require.main === module) startServer();

module.exports = app;
