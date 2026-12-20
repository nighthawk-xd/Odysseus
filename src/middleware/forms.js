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
const schemas = {
  search: { search: optional(text(100)), destination: optional(text()), cruiseLine: optional(text()), duration: optional(one('short','medium','long')), sort: optional(one('recommended','price-asc','price-desc','duration-asc','duration-desc')), minPrice: optional(number(0,1e8)), maxPrice: optional(number(0,1e8)), error: optional(text(200)), success: optional(text(200)) },
  login: { email, password: text(256), redirectUrl: optional(matches(/^\/(?:dashboard|booking|cruises)(?:\/[\w-]+)*$/)) },
  register: { name: text(), email, password: v => text(128)(v) && v.length >= 6 && Buffer.byteLength(v) <= 72, confirmPassword: text(128), role: optional(one('customer','owner')), phone: optional(phone), companyName: optional(text()) },
  logout: {},
  quote: { cruiseId: id, cabinTypeId: code, passengerCount: number(1,6,true), passengerNames: many(text(),6), passengerAges: many(number(0,120,true),6), services: optional(many(one('insurance','wifi','excursion','beverage'),4)), promoCode: optional(code) },
  checkout: { quoteId: id, firstName:text(), lastName:text(), email, phone, cardNumber:matches(/^4242\s?4242\s?4242\s?4242$/), cardHolder:text(), expiry:matches(/^(0[1-9]|1[0-2])\/\d{2}$/), cvv:matches(/^\d{3,4}$/), specialRequests:optional(text(1500)) },
  create: { title:text(180), cruiseLine:text(), ship:text(), destination:one('Caribbean','Mediterranean','Alaska','Northern Europe','Bahamas','Greek Isles'), departurePort:text(), arrivalPort:optional(text()), departureDate:day, nights:number(1,365,true), basePrice:number(100,1e7), totalCapacity:number(10,100000,true), overview:optional(text(6000)), imageUrl:optional(uri), imageDescription:optional(text(200)) },
  promo: { code, discountType:one('flat','percentage'), discountValue:number(1,1e7), expirationDate:day, minSpend:optional(number(0,1e8)), maxUses:optional(number(1,1e7,true)), description:optional(text(1000)) },
  role: { userId:id, role:one('admin','owner','customer') }, cancel:{}, remove:{}
};
const post = { '/login':'login','/register':'register','/logout':'logout','/booking/quote':'quote','/booking/checkout':'checkout','/cruises/create':'create','/dashboard/admin/promo':'promo','/dashboard/admin/user-role':'role' };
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
  if (!kind) return next();
  const bucket = kind === 'search' ? 'search' : ['login','register'].includes(kind) ? 'auth' : 'submit';
  const key = bucket + ':' + req.ip;
  const count = (counts.get(key) || 0) + 1;
  counts.set(key,count);
  if (count > {search:90,auth:15,submit:30}[bucket]) return res.set('Retry-After','60').status(429).send('Too many requests. Please try again in a minute.');
  if (kind === 'checkout' && process.env.NODE_ENV === 'production') return next();
  const fields = kind === 'search' ? req.query : req.body;
  const fail = field => res.status(400).type('text').send('Please check the form field: ' + field + '.');
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) return fail('submission');
  if (fields.company_website !== undefined && fields.company_website !== '') return fail('submission');
  const schema = schemas[kind];
  if (Object.keys(fields).some(k => k !== 'company_website' && !Object.hasOwn(schema,k))) return fail('submission');
  for (const [field, check] of Object.entries(schema)) if (!check(fields[field])) return fail(field);
  if (kind === 'quote' && (list(fields.passengerNames).length !== +fields.passengerCount || list(fields.passengerAges).length !== +fields.passengerCount || new Set(list(fields.services)).size !== list(fields.services).length)) return fail('passengers or services');
  if (kind === 'register' && fields.password !== fields.confirmPassword) return fail('confirmPassword');
  if (kind === 'register' && fields.role === 'owner' && (process.env.NODE_ENV === 'production' || !text()(fields.companyName))) return fail('role or companyName');
  if (kind === 'search' && fields.minPrice && fields.maxPrice && +fields.minPrice > +fields.maxPrice) return fail('price range');
  if (kind === 'promo' && fields.discountType === 'percentage' && +fields.discountValue > 100) return fail('discountValue');
  if (kind === 'remove' && !id(path.split('/').pop())) return fail('cruise');
  if (kind === 'cancel' && !/^ODY-[A-Z0-9]{6}$/i.test(path.split('/').pop())) return fail('booking');
  next();
};
