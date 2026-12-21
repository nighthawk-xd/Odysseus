const inventory = require('../services/inventory');
const { submitted } = require('../routes/receipts');
const { Cruise, Booking, Quote } = require('../models');
const { calculateQuote, AVAILABLE_SERVICES, AGE_BANDS } = require('../services/pricingService');

function generateBookingRef() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let ref = 'ODY-';
  for (let i = 0; i < 6; i++) {
    ref += chars.charAt(require('node:crypto').randomInt(chars.length));
  }
  return ref;
}

/**
 * Step 1: Render Quote Builder Form
 */
exports.renderQuoteForm = async (req, res) => {
  try {
    const cruiseId = req.query.cruiseId || req.params.cruiseId;
    if (!cruiseId) {
      return res.redirect('/cruises');
    }

    const cruise = /^[a-f\d]{24}$/i.test(cruiseId) && await Cruise.findById(cruiseId);
    if (cruise) await inventory.loadAvailability([cruise]);
    if (!cruise || cruise.status !== 'active' || cruise.seatsLeft < 1 || cruise.departureDate <= new Date()) {
      return res.status(404).render('error', {
        title: 'Cruise Not Found',
        message: 'The voyage you selected could not be found.',
        error: { status: 404 },
      });
    }

    res.render('quote', {
      title: `Build Your Voyage Quote | ${cruise.title}`,
      cruise,
      selectedCabin: cruise.cabinTypes.find(c => c.id === req.query.cabin && c.roomsLeft)?.id || cruise.cabinTypes.find(c => c.roomsLeft)?.id,
      availableServices: AVAILABLE_SERVICES,
      ageBands: AGE_BANDS,
      user: req.user,
    });
  } catch (error) {
    console.error('Quote form error:', error.name);
    res.status(500).render('error', { title: 'Error', message: 'Could not load quote builder.', error });
  }
};

/**
 * Step 2: Calculate & Display Quote Summary
 */
exports.processQuote = async (req, res) => {
  try {
    const {
      cruiseId,
      cabinTypeId = 'balcony',
      passengerCount = 1,
      passengerNames = [],
      passengerAges = [],
      services = [],
      promoCode = '',
    } = req.body;

    const cruise = /^[a-f\d]{24}$/i.test(cruiseId) && await Cruise.findById(cruiseId);
    if (cruise) await inventory.loadAvailability([cruise]);
    if (!cruise) {
      return res.status(404).render('error', { title: 'Cruise Not Found', message: 'Invalid cruise.', error: { status: 404 } });
    }

    if (cruise.status !== 'active' || !cruise.cabinTypes.some(c => c.id === cabinTypeId)) {
      return res.status(400).send('Choose an available cruise and cabin.');
    }

    // Build passenger array
    const count = Number(passengerCount);
    if (!Number.isInteger(count) || count < 1 || count > 6) {
      return res.status(400).render('error', { title: 'Invalid party size', message: 'Choose one to six passengers.' });
    }
    const names = Array.isArray(passengerNames) ? passengerNames : [passengerNames];
    const ages = Array.isArray(passengerAges) ? passengerAges : [passengerAges];
    const serviceKeys = Array.isArray(services) ? services : (services ? [services] : []);

    const passengers = [];
    for (let i = 0; i < count; i++) {
      passengers.push({
        name: names[i] || `Guest ${i + 1}`,
        age: Number(ages[i] ?? 30),
      });
    }

    if (!passengers.some(p => p.age >= 18) || !inventory.fits(cruise, cabinTypeId, count)) {
      return res.status(400).render('error', { title: 'Check your trip', message: 'Choose a future sailing with enough space and include at least one adult.' });
    }

    // Calculate quote
    const quoteResult = await calculateQuote({
      cruise,
      cabinTypeId,
      passengers,
      serviceKeys,
      promoCodeString: promoCode,
      userId: req.user._id,
    });

    if (promoCode && !quoteResult.promo) {
      return res.status(400).render('error', {
        title:'Promo code unavailable', message:quoteResult.promoMessage, retryCruise:cruiseId
      });
    }

    // Save temporary Quote doc to MongoDB
    const savedQuote = await Quote.create({
      userId: req.user._id,
      cruiseId: cruise._id,
      cabinType: quoteResult.cabin,
      passengers: quoteResult.passengers,
      optionalServices: quoteResult.optionalServices,
      promoCode: quoteResult.promo ? {
        code: quoteResult.promo.code,
        discountValue: quoteResult.promo.discountValue,
        discountType: quoteResult.promo.discountType,
      } : {},
      pricing: { ...quoteResult.pricing, baseGrossTotal: quoteResult.pricing.rawGrossTotal },
    });

    return submitted(res,'quote',String(savedQuote._id));
  } catch (error) {
    console.error('Process quote error:', error.name);
    res.status(500).render('error', { title: 'Pricing Error', message: 'Could not calculate quote.', error });
  }
};

function ownedQuote(req, id) {
  if (!/^[a-f0-9]{24}$/i.test(id)) return null;
  return Quote.findOne({
    _id: id, userId: req.user._id, createdAt: { $gt: new Date(Date.now() - 86400000) }
  }).populate('cruiseId');
}

exports.ownedQuote = ownedQuote;

exports.renderCheckout = async (req, res, next) => {
  try {
    const quote = await ownedQuote(req, req.params.quoteId);
    if (!quote?.cruiseId) return res.sendStatus(404);
    res.render('quote-display', { quote, cruise: quote.cruiseId });
  } catch (error) { next(error); }
};

exports.confirmBooking = async (req, res, next, quote, payment) => {
  const quoteId = quote.id;
  const userId = req.user._id;
  try {
    const cruise = quote.cruiseId;
    const [firstName, ...rest] = req.user.name.trim().split(/\s+/);
    const booking = await inventory.reserve({
      quoteId, userId, bookingRef:generateBookingRef(), cruiseId:cruise._id, cabinType:quote.cabinType,
      customerDetails:{ firstName, lastName:rest.join(' '), email:req.user.email, phone:req.user.phone },
      passengers:quote.passengers, optionalServices:quote.optionalServices,
      promoCode:quote.promoCode, pricingBreakdown:quote.pricing,
      paymentStatus:'demo_paid', paymentDetails:{
        method:payment.method, paidAt:new Date(), amountCents:payment.amountCents,
        transactionId:'DEMO-' + payment.id
      }
    });
    if (booking.promoError) {
      return res.status(409).render('error', {
        title:'Promo code unavailable', message:booking.promoError + ' No payment was taken.', retryCruise:cruise._id
      });
    }
    if (typeof booking === 'number') {
      return res.status(booking).render('error', {
        title:'Could not reserve this cabin',
        message:'Availability may have changed. Refresh the sailing to check the remaining seats or choose another cruise.',
        retryCruise:cruise._id
      });
    }
    return submitted(res, 'checkout', booking.bookingRef);
  } catch (error) { next(error); }
};

exports.renderConfirmation = async (req, res) => renderTicket(req, res, req.params.bookingRef);

async function renderTicket(req, res, bookingRef) {
  try {
    const booking = await Booking.findOne({ bookingRef, userId: req.user._id })
      .populate('cruiseId');

    if (!booking) {
      return res.status(404).render('error', {
        title: 'Booking Not Found',
        message: 'No reservation was found with this booking reference.',
        error: { status: 404 },
      });
    }

    res.render('confirmation', {
      booking,
      cruise: booking.cruiseId,
      refund: String(booking.userId) === String(req.user._id) ? inventory.customerRefund(booking, booking.cruiseId) : null,
      user: req.user,
    });
  } catch (error) {
    console.error('Confirmation error:', error.name);
    res.status(500).render('error', { title: 'Error', message: 'Could not load booking confirmation.', error });
  }
}

exports.renderTicket = renderTicket;

/**
 * Cancel Booking
 */
exports.cancelBooking = async (req, res, next) => {
  try {
    if (req.body.expectedCents !== undefined) {
      const result = await inventory.cancelByCustomer(req.params.bookingRef, req.user._id, Number(req.body.expectedCents));
      if (result !== 303) return res.status(409).render('error', {
        title: 'Check your booking', message: 'The booking or refund amount may have changed. Open My trips to review the latest details.',
        tripRetry: true
      });
      return submitted(res, 'customerCancel', req.params.bookingRef);
    }
    const result = await inventory.withdraw(req.params.bookingRef, req.user._id);
    if (result !== 303) return res.status(409).render('error', {
      title: 'Cannot withdraw request', message: 'Only pending requests can be withdrawn here.'
    });
    return submitted(res, 'cancel');
  } catch (error) { next(error); }
};
