// Shared by the browser and Express. Keep this module free of secrets and side effects.
(function () {
'use strict';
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
const uri = v => { if (typeof v !== 'string') return false; try { const u = new URL(v); return v.length <= 2048 && u.protocol === 'https:' && !u.username && !u.password; } catch { return false; } };
const service = one('insurance','wifi','excursion','beverage');
function validPassenger(value) {
  return value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).every(key => ['age','name','title'].includes(key))
    && number(0,120,true)(value.age)
    && optional(text())(value.name) && optional(text(20))(value.title);
}
const returnPath = optional(matches(/^\/(?:dashboard|booking|cruises|account)(?:\/[a-zA-Z0-9_-]+)*(?:\?cabin=[\w-]+)?$/));
const password = v => text(72)(v) && new TextEncoder().encode(v).length <= 72;
const strongPassword = v => password(v) && v.length >= 12;
const schemas = {
  staffRecovery: { email, recoveryCode: password },
  capacity: { cruiseId: id, totalCapacity: number(0,100000,true) },
  decision: { bookingRef: matches(/^ODY-[A-Z0-9]{6}$/), decision: one('delete'), reason: text(500) },
  apiCatalog: {},
  apiQuote: { cruiseId:id, cabinTypeId:optional(code), passengers:v => Array.isArray(v) && many(validPassenger,6)(v),
    services:v => v === undefined || (Array.isArray(v) && v.length <= 4 && v.every(service) && new Set(v).size === v.length), promoCode:optional(code) },
  apiPromo: { code, amount:optional(number(0,1e8)) },
  search: { search: optional(text(100)), destination: optional(text()), cruiseLine: optional(text()), duration: optional(one('short','medium','long')), sort: optional(one('recommended','rating-desc','rating-asc','price-asc','price-desc','duration-asc','duration-desc')), minPrice: optional(number(0,1e8)), maxPrice: optional(number(0,1e8)), error: optional(text(200)), success: optional(text(200)) },
  login: { email: v=>email(v) || matches(/^[a-z][a-z0-9_-]{2,31}$/i)(v), password: password, redirectUrl: returnPath },
  register: { redirectUrl: returnPath, name: text(), email, password: strongPassword, confirmPassword: text(128), role: optional(one('customer')), phone: optional(phone) },
  profile: { name: text(), phone: optional(phone) },
  review: {cruiseId:id,kind:one('booking','voyage'),rating:number(1,5,true),comment:v=>text(1200)(v) && v.trim().length>=10},
  removeReview: {reviewId:id},
  sessionCleanup: {},
  accountDelete: { currentPassword: password, confirmation: one('DELETE') },
  logout: {},
  refresh: {},
  resetPassword: { token: matches(/^[\w-]{43}$/), newPassword:strongPassword, confirmPassword:text(72) },
  passwordChange: {
    currentPassword: password,
    newPassword: strongPassword,
    confirmPassword: text(128)
  },
  quote: { cruiseId: id, cabinTypeId: code, passengerCount: number(1,6,true), passengerNames: many(text(),6), passengerAges: many(number(0,120,true),6), services: optional(many(service,4)), promoCode: optional(code) },
  pay: { quoteId:id, method:one('upi','card','wallet') },
  topup: { quoteId:optional(id), method:one('upi','card'), amount:v => number(1,100000)(v) && /^\d{1,6}(?:\.\d{1,2})?$/.test(v) },
  resend: { challengeId:id },
  checkout: { challengeId:id, code:matches(/^\d{6}$/) },
  create: { title:text(180), cruiseLine:text(), ship:text(), destination:one('Caribbean','Mediterranean','Alaska','Northern Europe','Bahamas','Greek Isles'), departurePort:text(), arrivalPort:optional(text()), departureDate:day, nights:number(1,365,true), basePrice:number(100,1e7), totalCapacity:number(10,100000,true), overview:optional(text(6000)), imageUrl:optional(uri), imageDescription:optional(text(200)) },
  promo: { code, discountType:one('flat','percentage'), discountValue:number(1,1e7), expirationDate:day, minSpend:optional(number(0,1e8)), maxUses:optional(number(1,1e7,true)), description:optional(text(1000)) },
  role: { currentPassword:password, userId:id, role:one('admin','owner','customer') }, cancel:{ expectedCents: optional(matches(/^\d{1,15}$/)) }, remove:{ reason: text(500) },
  readNotices: { references: many(matches(/^ODY-[A-Z0-9]{6}$/), 20) }
};
const post = {
  '/forgot-password':'staffRecovery',
  '/cruises/reviews':'review', '/cruises/reviews/remove':'removeReview',
  '/booking/pay':'pay', '/booking/wallet':'topup', '/booking/resend':'resend',
  '/account/notices/read':'readNotices',
  '/account':'profile', '/account/sessions':'sessionCleanup', '/account/delete':'accountDelete',
  '/reset-password':'resetPassword', '/account/password':'passwordChange','/auth/refresh':'refresh', '/dashboard/owner/capacity':'capacity', '/dashboard/owner/decision':'decision', '/api/quotes/calculate':'apiQuote','/api/promos/validate':'apiPromo', '/login':'login','/register':'register','/logout':'logout','/booking/quote':'quote','/booking/checkout':'checkout','/cruises/create':'create','/dashboard/admin/promo':'promo','/dashboard/admin/user-role':'role' };

function formKind(method,path) {
  let kind;
  if (method === 'POST') {
    kind = Object.hasOwn(post,path) ? post[path] : undefined;
    if (path.startsWith('/booking/cancel/')) kind = 'cancel';
    if (path.startsWith('/cruises/delete/')) kind = 'remove';
  } else if (['GET','HEAD'].includes(method) && path === '/cruises') kind = 'search';
  if (['GET','HEAD'].includes(method) && /^\/api\/cruises(?:\/[^/]+)?$/.test(path)) kind = 'apiCatalog';
  return kind;
}

function invalidField(kind,fields,path) {
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) return 'submission';
  if (fields.company_website !== undefined && fields.company_website !== '') return 'submission';
  const schema = schemas[kind];
  if (Object.keys(fields).some(k => k !== 'company_website' && !Object.hasOwn(schema,k))) return 'submission';
  for (const [field, check] of Object.entries(schema)) if (!check(fields[field])) return field;
  if (kind === 'quote' && (list(fields.passengerNames).length !== +fields.passengerCount || list(fields.passengerAges).length !== +fields.passengerCount || new Set(list(fields.services)).size !== list(fields.services).length)) return 'passengers or services';
  if (['passwordChange','resetPassword'].includes(kind) && fields.newPassword !== fields.confirmPassword) return 'confirmPassword';
  if (kind === 'register' && fields.password !== fields.confirmPassword) return 'confirmPassword';
  if (kind === 'search' && fields.minPrice && fields.maxPrice && +fields.minPrice > +fields.maxPrice) return 'price range';
  if (kind === 'promo' && fields.discountType === 'percentage' && +fields.discountValue > 100) return 'discountValue';
  if (kind === 'remove' && !id(path.split('/').pop())) return 'cruise';
  if (kind === 'cancel' && !/^ODY-[A-Z0-9]{6}$/i.test(path.split('/').pop())) return 'booking';
}

function message(kind,field) {
  const messages = {
    comment:'Write 10 to 1,200 characters. Spaces at the beginning and end do not count toward the minimum.',
    rating:'Choose a rating from 1 to 5 stars.',
    confirmPassword:'The passwords must match. Enter the same password in both fields.',
    newPassword:'Use at least 12 characters and at most 72 bytes for your new password.',
    email:'Enter a complete email address, such as name@example.com.',
    phone:'Enter a phone number with 6 to 30 characters, or leave it blank.',
    reason:'Give a reason in 1 to 500 characters.',
    confirmation:'Type DELETE to confirm account deletion.',
    passengerAges:'Enter an age from 0 to 120 for each traveler.',
    passengerNames:'Enter a name for each traveler.',
    amount:'Enter an amount from 1 to 100,000 with up to two decimal places.',
    imageUrl:'Use an image address that begins with https://.',
    'price range':'The minimum price must be less than or equal to the maximum price.',
    submission:'Check your entries and try again.'
  };
  if (field === 'email' && kind === 'login') return 'Enter your email address or owner username.';
  if (field === 'password' && kind === 'register') return messages.newPassword;
  if (field === 'code' && kind === 'checkout') return 'Enter the six-digit payment code.';
  if (field === 'discountValue') return 'Enter a positive discount. A percentage cannot exceed 100%.';
  return messages[field] || 'Check the ' + field.replace(/[A-Z]/g,c=>' '+c.toLowerCase()) + ' and try again.';
}

const rules = {formKind,invalidField,message};
if (typeof module !== 'undefined' && module.exports) module.exports = rules;
else window.formRules = rules;
})();
