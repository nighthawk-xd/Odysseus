const { createHmac, randomBytes } = require('node:crypto');

// Correlate events within this process without recording addresses, URLs,
// credentials, request bodies or third-party headers.
const salt = randomBytes(32);
const counters = new Map();
const interval = 60000;
let windowStart = Date.now();

function record(event, req, status, urgent = false) {
  const time = Date.now();
  if (time - windowStart >= interval) {
    counters.clear();
    windowStart = time;
  }
  const source = createHmac('sha256', salt).update(req.ip || 'unknown').digest('hex').slice(0,16);
  const key = source + ':' + event;
  const count = (counters.get(key) || 0) + 1;
  if (counters.size < 10000 || counters.has(key)) counters.set(key, count);
  // Bound repeat noise while reporting the first burst and periodic totals.
  if (!urgent && count > 5 && count % 50 !== 0) return;
  const severity = urgent || count >= 5 ? 'alert' : 'notice';
  console.warn(JSON.stringify({time:new Date(time).toISOString(), category:'security', severity, event, source, status, count}));
}

function monitor(req, res, next) {
  const path = req.path.toLowerCase().replace(/\/$/, '');
  res.once('finish', () => {
    const status = res.statusCode;
    const admin = path === '/dashboard/admin' || path.startsWith('/dashboard/admin/');
    if (admin && status === 303) return record('admin_write',req,status);
    if (admin && [302,401,403].includes(status)) return record('admin_denied',req,status,true);
    if (path === '/login' && req.method === 'POST' && status === 200) return record('login_failed',req,status);
    if (path === '/booking/checkout' && [400,409].includes(status)) return record('checkout_denied',req,status);
    if (path === '/reset-password' && req.method === 'POST' && status === 303) return record('password_reset',req,status);
    const event = {400:'invalid_request',401:'unauthenticated',403:'forbidden',413:'oversized_request',
      415:'unsupported_content',429:'rate_limited'}[status];
    if (event) record(event,req,status);
  });
  next();
}

module.exports = {monitor,record};
