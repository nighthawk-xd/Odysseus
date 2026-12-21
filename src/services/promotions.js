const Booking = require('../models/Booking');
const PromoCode = require('../models/PromoCode');

// A confirmed sale consumes the code even if refunded later. Unpaid holds do not.
const redeemed = {
  $or: [
    {status: {$in: ['confirmed', 'completed']}},
    {paymentStatus: {$in: ['paid', 'demo_paid', 'refunded', 'demo_refunded']}}
  ]
};

// Preserve existing usage totals and repair missed writes on startup.
async function reconcile() {
  const totals = await Booking.aggregate([
    {$match: {...redeemed, 'promoCode.code': {$gt: ''}}},
    {$group: {_id: '$promoCode.code', count: {$sum: 1}, latest: {$max: '$promoCode.redemption'}}}
  ]);
  for (const row of totals) {
    await PromoCode.updateOne({code:row._id}, {$max:{usesCount:Math.max(row.count, row.latest || 0)}});
  }
}

async function checkPromo(promo, userId, amount) {
  if (!promo || promo.isActive === false) return {message:'Invalid or inactive promo code.'};
  if (promo.expirationDate <= new Date()) return {message:'This promo code has expired.'};
  if (amount != null && amount < promo.minSpend) return {message:'Minimum spend of $' + promo.minSpend + ' required.'};
  if (promo.usesCount >= promo.maxUses) return {message:'This promo code has reached its usage limit.'};
  if (!userId) return {message:'Sign in to use a promo code.'};
  const scope = {'promoCode.code':promo.code};
  // Read the last committed slot before checking the customer. Competing
  // checkouts must win the same unique slot, even on different sailings.
  const last = await Booking.findOne({...scope, 'promoCode.redemption':{$gt:0}})
    .sort({'promoCode.redemption':-1}).select('promoCode.redemption').lean();
  const used = Math.max(promo.usesCount, last?.promoCode.redemption || 0);
  if (used >= promo.maxUses) return {message:'This promo code has reached its usage limit.'};
  const personal = await Booking.countDocuments({...scope, userId, ...redeemed});
  if (personal >= promo.maxUsesPerCustomer) return {message:'You have already used this promo code.'};
  return {redemption:used + 1};
}

// The booking insert itself claims the discount. No separate reservation
// can leak if payment, cabin allocation or the insert fails.
async function createBooking(data) {
  const offer = data.promoCode;
  if (!offer?.code) return Booking.create(data);
  for (let attempt = 0; attempt < 12; attempt++) {
    const promo = await PromoCode.findOne({code:offer.code});
    const amount = data.pricingBreakdown.subtotalBeforePromo;
    const {message, redemption} = await checkPromo(promo, data.userId, amount);
    if (message) return {promoError:message};
    if (promo.discountType !== offer.discountType || promo.discountValue !== offer.discountValue ||
        (amount == null && promo.minSpend > 0)) {
      return {promoError:'The offer changed. Please get a new quote.'};
    }
    let booking;
    try {
      booking = await Booking.create({...data, promoCode:{
        code:offer.code, discountType:offer.discountType, discountValue:offer.discountValue, redemption
      }});
    } catch (error) {
      if (error.code !== 11000 || !error.keyPattern?.['promoCode.redemption']) throw error;
      continue;
    }
    await PromoCode.updateOne({_id:promo._id}, {$max:{usesCount:redemption}});
    return booking;
  }
  return {promoError:'This code is busy. Please try again.'};
}

module.exports = {checkPromo, createBooking, reconcile};
