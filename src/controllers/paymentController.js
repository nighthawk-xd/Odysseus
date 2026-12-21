const { randomInt } = require('node:crypto');
const Payment = require('../models/DemoPayment');
const { Booking } = require('../models');
const { submitted } = require('../routes/receipts');
const { ownedQuote, confirmBooking } = require('./bookingController');

const { TAX_RATE } = require('../services/pricingService');
const cents = amount => Math.round(amount * 100);

// Honor the saved fare for the life of a quote. Check its arithmetic again
// before issuing a challenge and before the booking can debit a wallet.
function verifiedFare(quote) {
  const p = quote.pricing;
  const parts = [p.baseGrossTotal,p.ageDiscountSavings,p.groupDiscountSavings,p.servicesTotal,p.promoDiscountSavings,p.grandTotal].map(cents);
  if (parts.some(value => !Number.isSafeInteger(value) || value < 0)) return null;
  const [base,age,group,extras,discount,total] = parts;
  const subtotal = base - age - group + extras;
  if (base <= 0 || subtotal < 0 || discount > subtotal) return null;
  if (p.subtotalBeforePromo != null && cents(p.subtotalBeforePromo) !== subtotal) return null;
  const offer = quote.promoCode;
  const expected = !offer?.code ? 0 : offer.discountType === 'percentage'
    ? Math.round(subtotal * offer.discountValue / 100) : Math.min(subtotal,cents(offer.discountValue));
  if (discount !== expected || total !== subtotal - discount + Math.round((subtotal - discount) * TAX_RATE)) return null;
  return total;
}
const validId = id => typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id);
const retry = (res, message) => res.status(409).render('error', { title: 'Payment incomplete', message, paymentRetry: true });

// The booking itself is the debit. A failed allocation never changes the balance.
async function wallet(userId) {
  const [credits, fares] = await Promise.all([
    Payment.find({ userId, kind: 'topup', creditedAt: { $exists: true } }).lean(),
    Booking.find({ userId, $or: [{ 'paymentDetails.method': 'wallet' }, { customerCancelledAt: { $exists: true } }],
      paymentStatus: { $in: ['demo_paid', 'demo_refunded'] }
    }).select('bookingRef paymentDetails paymentStatus ownerCancelledAt customerCancelledAt walletRefundCents').lean()
  ]);
  const entries = credits.map(p => ({
    label: 'Added via ' + p.method.toUpperCase(), date: p.creditedAt, amount: p.amountCents
  }));
  for (const b of fares) {
    const { amountCents, paidAt } = b.paymentDetails;
    if (b.paymentDetails.method === 'wallet') {
      entries.push({ label: b.bookingRef, date: paidAt, amount: -amountCents });
    }
    if (b.paymentStatus === 'demo_refunded') {
      entries.push({ label: 'Refund ' + b.bookingRef, date: b.customerCancelledAt || b.ownerCancelledAt, amount: b.walletRefundCents ?? amountCents });
    }
  }
  return {
    balance: entries.reduce((total, entry) => total + entry.amount, 0),
    entries: entries.sort((a, b) => b.date - a.date).slice(0, 20)
  };
}

exports.show = async (req, res, next) => {
  try {
    const id = req.params.quoteId || req.query.quote;
    const quote = validId(id) ? await ownedQuote(req, id) : null;
    if (req.params.quoteId && !quote?.cruiseId) return res.sendStatus(404);
    const topup = !req.params.quoteId;
    const credit = topup && validId(req.query.credit) && await Payment.findOne({
      _id: req.query.credit, userId: req.user._id, creditedAt: { $exists: true }
    });
    res.render(topup ? 'wallet' : 'payment', {
      ...await wallet(req.user._id), quote, credit, due: quote ? cents(quote.pricing.grandTotal) : 0
    });
  } catch (error) { next(error); }
};

const otp = () => ({
  code: String(randomInt(100000, 1000000)), attempts: 0, expiresAt: new Date(Date.now() + 300000)
});

exports.start = async (req, res) => {
  const { quoteId, method, amount } = req.body;
  const topup = req.route.path === '/wallet';
  const quote = quoteId && await ownedQuote(req, quoteId);
  if ((!topup || quoteId) && !quote?.cruiseId) return res.sendStatus(404);
  const amountCents = topup ? cents(amount) : verifiedFare(quote);
  if (amountCents == null) return retry(res, 'Get a new quote to verify your fare.');
  const payment = await Payment.create({
    userId: req.user._id, quoteId: quote?.id, kind: topup ? 'topup' : 'booking',
    method, amountCents, ...otp()
  });
  res.redirect(303, '/booking/verify/' + payment.id);
};

function pending(req, id) {
  return { _id: id, userId: req.user._id, expiresAt: { $gt: new Date() }, attempts: { $lt: 5 } };
}

const expired = res => retry(res, 'This code expired or was already used. Return to your quote or wallet to start again.');

exports.showCode = async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.sendStatus(404);
    const payment = await Payment.findOne(pending(req, req.params.id));
    if (!payment) return expired(res);
    res.render('verify-payment', { payment });
  } catch (error) { next(error); }
};

exports.resend = async (req, res) => {
  const payment = await Payment.findOne(pending(req, req.body.challengeId));
  if (!payment) return expired(res);
  let replacement = otp();
  while (replacement.code === payment.code) replacement = otp();
  const changed = await Payment.updateOne({...pending(req,payment.id),code:payment.code}, { $set: replacement });
  if (!changed.matchedCount) return expired(res);
  res.redirect(303, '/booking/verify/' + payment.id);
};

// accountWrite serializes verification and spending across tabs for this user.
exports.verify = async (req, res, next) => {
  const { challengeId, code } = req.body;
  const filter = pending(req, challengeId);
  const payment = await Payment.findOne(filter);
  if (!payment) return expired(res);
  if (payment.code !== code) {
    await Payment.updateOne(filter, { $inc: { attempts: 1 } });
    if (++payment.attempts >= 5) return expired(res);
    return res.status(400).render('verify-payment', { payment });
  }
  const match = { ...pending(req, challengeId), code };
  if (payment.kind === 'topup') {
    const credit = await Payment.findOneAndUpdate(match, {
      $unset: { code: 1, expiresAt: 1 }, $set: { creditedAt: new Date() }
    });
    if (!credit) return expired(res);
    const back = credit.quoteId ? '&quote=' + credit.quoteId : '';
    return res.redirect(303, '/booking/wallet?credit=' + credit.id + back);
  }
  if (!await Payment.findOneAndDelete(match)) return expired(res);
  const existing = await Booking.findOne({ quoteId: payment.quoteId, userId: req.user._id });
  if (existing) return submitted(res, 'checkout', existing.bookingRef);
  const quote = await ownedQuote(req, payment.quoteId.toString());
  if (!quote?.cruiseId || verifiedFare(quote) !== payment.amountCents) {
    return retry(res, 'Your fare changed or expired. Get a new quote to continue.');
  }
  if (payment.method === 'wallet' && (await wallet(req.user._id)).balance < payment.amountCents) {
    return res.redirect(303, '/booking/pay/' + quote.id);
  }
  return confirmBooking(req, res, next, quote, payment);
};
