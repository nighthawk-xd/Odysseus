const express = require('express');
const path = require('path');
require('dotenv').config();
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
if (process.env.TRUST_PROXY) app.set('trust proxy', process.env.TRUST_PROXY.split(',').map(s => s.trim()));
app.use((req, res, next) => {
  if (process.env.NODE_ENV === 'production') {
    if (!req.secure) return res.redirect(308, origin() + req.originalUrl);
    res.set('Strict-Transport-Security','max-age=31536000');
  }
  const id = process.env.GA4_MEASUREMENT_ID || '';
  res.locals.imageSource = value => {
    try {
      const url = new URL(value);
      if (url.protocol === 'http:') url.protocol = 'https:';
      if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
    } catch {}
    return '/images/odysseus-share.png';
  };
  res.locals.voyagePhoto = cruise => {
    const local = { Caribbean:'islands', Mediterranean:'med', Alaska:'mountain', 'Northern Europe':'glacier', Bahamas:'sea', 'Greek Isles':'med' };
    const image = cruise.images?.[0];
    if ((!image || image.startsWith('https://images.unsplash.com/')) && !cruise.imageDescriptions?.[0] && local[cruise.destination]) {
      return '/images/' + local[cruise.destination] + '.jpg';
    }
    return image ? res.locals.imageSource(image) : '/images/sea.jpg';
  };
  res.locals.analyticsId = /^G-[A-Z0-9]{4,20}$/.test(id) && id !== 'G-XXXXXXXXXX' ? id : '';
  next();
});
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.set('Content-Security-Policy', (process.env.NODE_ENV === 'production' ? 'upgrade-insecure-requests; ' : '') + " frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
  next();
});

const PORT = process.env.PORT || 3000;

// Body Parsers & Cookie Parser
app.use(express.json());
app.use(express.urlencoded({ extended: false, limit: '32kb' }));
app.use(cookieParser(process.env.JWT_SECRET));
app.use(require('./middleware/forms'));
app.use((req, res, next) => {
  if (req.method === 'POST' && (req.get('Sec-Fetch-Site') === 'cross-site' ||
      (process.env.NODE_ENV === 'production' && req.get('Origin') && req.get('Origin') !== origin()))) {
    return res.sendStatus(403);
  }
  res.locals.production = process.env.NODE_ENV === 'production';
  next();
});

// Static Assets
app.use(express.static(path.join(__dirname, '../public')));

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

// Only full, signed-in page views display private cancellation notices.
app.use(async (req, res, next) => {
  res.locals.cancellations = [];
  if (!req.user || req.method !== 'GET' || req.path.startsWith('/api/') || !req.accepts('html')) return next();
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

// Health Check
app.get('/health', (req, res) => {
  res.json({
    status: 'OK',
    service: 'Odysseus Luxury Cruise System',
    timestamp: new Date(),
  });
});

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
    error: process.env.NODE_ENV === 'development' ? err : {},
  });
});

// Start Database & Server
async function startServer() {
  try {
    console.log('[Odysseus Engine] Initializing database connection...');
    await connectDB();
    await require('./models/Booking').createIndexes();
    await require('./models/Session').createIndexes();
    const { expireHolds, retryCancellations } = require('./services/inventory');
    const cleanup = async () => {
      await retryCancellations();
      await expireHolds();
    };
    await cleanup();
    setInterval(() => cleanup().catch(err => console.error('Inventory cleanup failed', err.name)), 60000).unref();

    app.listen(PORT, () => console.log('Odysseus listening on port', PORT));
  } catch {
    console.error('Startup failed. Check MongoDB connectivity and configuration.');
    process.exitCode = 1;
  }
}

if (require.main === module) startServer();

module.exports = app;
