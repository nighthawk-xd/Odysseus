const messages = {
  register: ['Your account is ready.', 'You are signed in. Browse cruises or open your dashboard.', '/dashboard/customer', 'Open my dashboard'],
  quote: ['Your quote is ready.', 'Check the price before you book. Quotes last up to 24 hours.'],
  checkout: ['Booking confirmed', 'Your ticket is available in My trips.'],
  customerCancel: ['Booking cancelled', 'Your cabin and seats have been released.'],
  cancel: ['Your request was withdrawn.', 'You can check the status in My trips.', '/dashboard/customer','View my trips'],
  create: ['Your cruise listing was saved.', 'Review your listing in the fleet dashboard.', '/dashboard/owner','Open fleet dashboard'],
  remove: ['Sailing archived', 'The listing is closed. For future departures, affected travelers will see the cancellation reason when they visit.'],
  promo: ['Your promotion was saved.', 'Return to the dashboard to review your promotions.', '/dashboard/admin','Manage accounts and promotions'],
  role: ['Account access was updated.', 'Return to the dashboard to manage accounts.', '/dashboard/admin','Manage accounts and promotions']
};
const cookie = 'submission_receipt';
const options = () => ({ httpOnly:true, sameSite:'lax', secure:process.env.NODE_ENV === 'production', path:'/thank-you' });
function submitted(res, kind, reference = '') {
  res.cookie(cookie, {kind,reference}, {...options(),signed:true,maxAge:300000});
  return res.redirect(303,'/thank-you');
}
async function thankYou(req,res,next) {
  const receipt = req.signedCookies[cookie];
  res.set('Cache-Control','private, no-store').set('X-Robots-Tag','noindex');
  if (!receipt || !Object.hasOwn(messages,receipt.kind)) return res.redirect(303,'/');
  const allowed = {
    customer:['register','quote','checkout','customerCancel','cancel'],
    owner:['create','remove'],
    admin:['promo','role','remove']
  };
  if (!req.user || !allowed[req.user.role]?.includes(receipt.kind)) {
    res.clearCookie(cookie,options());
    return res.redirect(303,'/');
  }
  const [heading,summary,url,label] = messages[receipt.kind];
  let nextUrl = url, nextLabel = label, quote = null;
  try {
    if (receipt.kind === 'quote') {
      if (!req.user) return res.redirect('/login');
      quote = await require('../controllers/bookingController').ownedQuote(req, receipt.reference);
      if (!quote?.cruiseId) return res.redirect('/cruises');
    }
    if (receipt.kind === 'remove') { nextUrl = req.user?.role === 'admin' ? '/dashboard/admin' : '/dashboard/owner'; nextLabel = 'Open dashboard'; }
    if (['checkout','customerCancel'].includes(receipt.kind)) {
      if (!req.user) return res.redirect('/login');
      res.clearCookie(cookie,options());
      return require('../controllers/bookingController').renderTicket(req, res, receipt.reference);
    }
    res.clearCookie(cookie,options());
    return res.render('thank-you',{heading,summary,nextUrl,nextLabel,quote,cruise:quote?.cruiseId,measureReceipt:['register','quote'].includes(receipt.kind)});
  } catch (e) { next(e); }
}
module.exports = {submitted,thankYou};
