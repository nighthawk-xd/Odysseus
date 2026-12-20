const text = (max = 120) => v => typeof v === 'string' && v.trim().length > 0 && v.length <= max && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v);
const matches = re => v => typeof v === 'string' && re.test(v);
const optional = check => v => v === undefined || v === '' || check(v);
const one = (...allowed) => v => allowed.includes(v);
const number = (min, max, integer = false) => v => (typeof v === 'string' || typeof v === 'number') && /^\d+(?:\.\d+)?$/.test(v) && +v >= min && +v <= max && (!integer || Number.isInteger(+v));
const list = v => Array.isArray(v) ? v : [v];
const many = (check, max) => v => list(v).length > 0 && list(v).length <= max && list(v).every(check);
const id = matches(/^[a-f\d]{24}$/i);
const email = v => text(254)(v) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const phone = matches(/^\+?[\d\s().-]{6,30}$/);
const code = matches(/^[\w-]{1,40}$/);
const day = v => matches(/^\d{4}-\d{2}-\d{2}$/)(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v;
const uri = v => { try { const u = new URL(v); return v.length <= 2048 && u.protocol === 'https:' && !u.username && !u.password; } catch { return false; } };
const service = one('insurance','wifi','excursion','beverage');
function validPassenger(value) {
  return value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).every(key => ['age','name','title'].includes(key))
    && number(0,120,true)(value.age)
    && optional(text())(value.name) && optional(text(20))(value.title);
}
const returnPath = optional(matches(/^\/(?:dashboard|booking|cruises|account)(?:\/[a-zA-Z0-9_-]+)*(?:\?cabin=[\w-]+)?$/));
const schemas = {
  capacity: { cruiseId: id, totalCapacity: number(0,100000,true) },
  decision: { bookingRef: matches(/^ODY-[A-Z0-9]{6}$/), decision: one('delete'), reason: text(500) },
  apiCatalog: {},
  apiQuote: { cruiseId:id, cabinTypeId:optional(code), passengers:v => Array.isArray(v) && many(validPassenger,6)(v),
    services:v => v === undefined || (Array.isArray(v) && v.length <= 4 && v.every(service) && new Set(v).size === v.length), promoCode:optional(code) },
  apiPromo: { code, amount:optional(number(0,1e8)) },
  search: { search: optional(text(100)), destination: optional(text()), cruiseLine: optional(text()), duration: optional(one('short','medium','long')), sort: optional(one('recommended','price-asc','price-desc','duration-asc','duration-desc')), minPrice: optional(number(0,1e8)), maxPrice: optional(number(0,1e8)), error: optional(text(200)), success: optional(text(200)) },
  login: { email, password: text(256), redirectUrl: returnPath },
  register: { redirectUrl: returnPath, name: text(), email, password: v => text(128)(v) && v.length >= 6 && Buffer.byteLength(v) <= 72, confirmPassword: text(128), role: optional(one('customer','owner')), phone: optional(phone), companyName: optional(text()) },
  profile: { name: text(), phone: optional(phone) },
  sessionCleanup: {},
  accountDelete: { currentPassword: text(256), confirmation: one('DELETE') },
  logout: {},
  refresh: {},
  passwordChange: {
    currentPassword: text(256),
    newPassword: v => text(128)(v) && v.length >= 8 && Buffer.byteLength(v) <= 72,
    confirmPassword: text(128)
  },
  quote: { cruiseId: id, cabinTypeId: code, passengerCount: number(1,6,true), passengerNames: many(text(),6), passengerAges: many(number(0,120,true),6), services: optional(many(service,4)), promoCode: optional(code) },
  pay: { quoteId:id, method:one('upi','card','wallet') },
  topup: { quoteId:optional(id), method:one('upi','card'), amount:v => number(1,100000)(v) && /^\d{1,6}(?:\.\d{1,2})?$/.test(v) },
  resend: { challengeId:id },
  checkout: { challengeId:id, code:matches(/^\d{6}$/) },
  create: { title:text(180), cruiseLine:text(), ship:text(), destination:one('Caribbean','Mediterranean','Alaska','Northern Europe','Bahamas','Greek Isles'), departurePort:text(), arrivalPort:optional(text()), departureDate:day, nights:number(1,365,true), basePrice:number(100,1e7), totalCapacity:number(10,100000,true), overview:optional(text(6000)), imageUrl:optional(uri), imageDescription:optional(text(200)) },
  promo: { code, discountType:one('flat','percentage'), discountValue:number(1,1e7), expirationDate:day, minSpend:optional(number(0,1e8)), maxUses:optional(number(1,1e7,true)), description:optional(text(1000)) },
  role: { userId:id, role:one('admin','owner','customer') }, cancel:{ expectedCents: optional(matches(/^\d{1,15}$/)) }, remove:{ reason: text(500) },
  readNotices: { references: many(matches(/^ODY-[A-Z0-9]{6}$/), 20) }
};
const post = {
  '/booking/pay':'pay', '/booking/wallet':'topup', '/booking/resend':'resend',
  '/account/notices/read':'readNotices',
  '/account':'profile', '/account/sessions':'sessionCleanup', '/account/delete':'accountDelete',
  '/account/password':'passwordChange','/auth/refresh':'refresh', '/dashboard/owner/capacity':'capacity', '/dashboard/owner/decision':'decision', '/api/quotes/calculate':'apiQuote','/api/promos/validate':'apiPromo', '/login':'login','/register':'register','/logout':'logout','/booking/quote':'quote','/booking/checkout':'checkout','/cruises/create':'create','/dashboard/admin/promo':'promo','/dashboard/admin/user-role':'role' };
const counts = new Map();
const period = 60000;
const timer = setInterval(() => counts.clear(), period);
timer.unref();

module.exports = function guardForm(req, res, next) {
  const path = req.path.toLowerCase().replace(/\/$/, '');
  let kind;
  if (req.method === 'POST') {
    kind = Object.hasOwn(post,path) ? post[path] : undefined;
    if (path.startsWith('/booking/cancel/')) kind = 'cancel';
    if (path.startsWith('/cruises/delete/')) kind = 'remove';
  } else if (req.method === 'GET' && path === '/cruises') kind = 'search';
  if (['GET','HEAD'].includes(req.method) && /^\/api\/cruises(?:\/[^/]+)?$/.test(path)) kind = 'apiCatalog';
  if (!kind) return next();
  const api = kind.startsWith('api');
  const reject = (status,message) => api ? res.status(status).json({success:false,message}) : res.status(status).type('text').send(message);
  const bucket = ['pay','topup','checkout','resend'].includes(kind) ? 'payments' : (kind === 'search' || kind === 'apiCatalog') ? 'search' : ['login','register','passwordChange','accountDelete'].includes(kind) ? 'auth' : kind === 'refresh' ? 'refresh' : 'submit';
  const key = bucket + ':' + req.ip;
  const count = (counts.get(key) || 0) + 1;
  counts.set(key,count);
  if (count > {payments:60,search:90,auth:15,refresh:30,submit:30}[bucket]) {
    res.set('Retry-After','60');
    return reject(429,'Too many requests. Please try again in a minute.');
  }
  const fields = bucket === 'search' ? req.query : (req.body ?? (kind === 'refresh' || kind === 'logout' ? {} : null));
  const fail = field => reject(400,'Please check the field: ' + field + '.');
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) return fail('submission');
  if (fields.company_website !== undefined && fields.company_website !== '') return fail('submission');
  const schema = schemas[kind];
  if (Object.keys(fields).some(k => k !== 'company_website' && !Object.hasOwn(schema,k))) return fail('submission');
  for (const [field, check] of Object.entries(schema)) if (!check(fields[field])) return fail(field);
  if (kind === 'quote' && (list(fields.passengerNames).length !== +fields.passengerCount || list(fields.passengerAges).length !== +fields.passengerCount || new Set(list(fields.services)).size !== list(fields.services).length)) return fail('passengers or services');
  if (kind === 'passwordChange' && fields.newPassword !== fields.confirmPassword) return fail('confirmPassword');
  if (kind === 'register' && fields.password !== fields.confirmPassword) return fail('confirmPassword');
  if (kind === 'register' && fields.role === 'owner' && (process.env.NODE_ENV === 'production' || !text()(fields.companyName))) return fail('role or companyName');
  if (kind === 'search' && fields.minPrice && fields.maxPrice && +fields.minPrice > +fields.maxPrice) return fail('price range');
  if (kind === 'promo' && fields.discountType === 'percentage' && +fields.discountValue > 100) return fail('discountValue');
  if (kind === 'remove' && !id(path.split('/').pop())) return fail('cruise');
  if (kind === 'cancel' && !/^ODY-[A-Z0-9]{6}$/i.test(path.split('/').pop())) return fail('booking');
  next();
};
