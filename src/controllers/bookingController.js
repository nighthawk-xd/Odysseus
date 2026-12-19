const { Cruise, Booking, Quote, PromoCode } = require('../models');
const { calculateQuote, AVAILABLE_SERVICES, AGE_BANDS } = require('../services/pricingService');

function generateBookingRef() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let ref = 'ODY-';
  for (let i = 0; i < 6; i++) {
    ref += chars.charAt(Math.floor(Math.random() * chars.length));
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

    const cruise = await Cruise.findById(cruiseId);
    if (!cruise) {
      return res.status(404).render('error', {
        title: 'Cruise Not Found',
        message: 'The voyage you selected could not be found.',
        error: { status: 404 },
      });
    }

    res.render('quote', {
      title: `Build Your Voyage Quote | ${cruise.title}`,
      cruise,
      selectedCabin: req.query.cabin || 'balcony',
      availableServices: AVAILABLE_SERVICES,
      ageBands: AGE_BANDS,
      user: req.user,
    });
  } catch (error) {
    console.error('Quote form error:', error);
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

    const cruise = await Cruise.findById(cruiseId);
    if (!cruise) {
      return res.status(404).render('error', { title: 'Cruise Not Found', message: 'Invalid cruise.', error: { status: 404 } });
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

    // Calculate quote
    const quoteResult = await calculateQuote({
      cruise,
      cabinTypeId,
      passengers,
      serviceKeys,
      promoCodeString: promoCode,
      customerEmail: req.user ? req.user.email : '',
    });

    // Save temporary Quote doc to MongoDB
    const savedQuote = await Quote.create({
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

    res.render('quote-display', {
      title: 'Voyage Price Breakdown & Quote | Odysseus',
      cruise,
      quote: savedQuote,
      quoteResult,
      user: req.user,
    });
  } catch (error) {
    console.error('Process quote error:', error);
    res.status(500).render('error', { title: 'Pricing Error', message: 'Could not calculate quote.', error });
  }
};

/**
 * Step 3: Render Payment Gateway Checkout Window
 */
exports.renderCheckout = async (req, res) => {
  try {
    const quoteId = req.params.quoteId;
    const quote = await Quote.findById(quoteId).populate('cruiseId');

    if (!quote) {
      return res.redirect('/cruises?error=Quote+expired.+Please+recalculate.');
    }

    res.render('checkout', {
      title: 'Secure Luxury Checkout & Payment | Odysseus',
      quote,
      cruise: quote.cruiseId,
      user: req.user,
      error: req.query.error || null,
    });
  } catch (error) {
    console.error('Checkout error:', error);
    res.status(500).render('error', { title: 'Checkout Error', message: 'Could not initialize payment window.', error });
  }
};

/**
 * Step 4: Process Payment & Finalize Booking
 */
exports.processPayment = async (req, res) => {
  try {
    const {
      quoteId,
      firstName,
      lastName,
      email,
      phone,
      paymentMethod = 'Credit Card',
      cardNumber,
      cardBrand = 'Visa',
      specialRequests,
    } = req.body;

    const quote = await Quote.findById(quoteId).populate('cruiseId');
    if (!quote) {
      return res.redirect('/cruises?error=Quote+session+expired.');
    }

    const cruise = quote.cruiseId;
    const passengerCount = quote.passengers.length;

    // Check capacity
    if (cruise.capacityLeft < passengerCount) {
      return res.redirect(`/booking/checkout/${quoteId}?error=Sorry,+only+${cruise.capacityLeft}+spots+remain+on+this+ship.`);
    }

    // Decrement capacity
    cruise.capacityLeft = Math.max(0, cruise.capacityLeft - passengerCount);
    await cruise.save();

    // Increment promo usage if used
    if (quote.promoCode && quote.promoCode.code) {
      await PromoCode.findOneAndUpdate(
        { code: quote.promoCode.code },
        { $inc: { usesCount: 1 } }
      );
    }

    const cardLast4 = cardNumber ? cardNumber.replace(/\s+/g, '').slice(-4) : '4242';
    const txnId = `TXN_ODY_${Date.now().toString().slice(-8)}_${Math.floor(Math.random() * 1000)}`;
    const randomDeck = Math.floor(Math.random() * 8) + 4;
    const randomRoom = Math.floor(Math.random() * 80) + 10;
    const assignedRoom = `Deck ${randomDeck} - Suite ${randomDeck}${randomRoom}`;

    const newBooking = await Booking.create({
      bookingRef: generateBookingRef(),
      userId: req.user ? req.user._id : null,
      cruiseId: cruise._id,
      cabinType: {
        id: quote.cabinType.id,
        name: quote.cabinType.name,
        priceMultiplier: quote.cabinType.priceMultiplier,
        cabinNumber: assignedRoom,
      },
      customerDetails: {
        firstName,
        lastName,
        email,
        phone: phone || '',
      },
      passengers: quote.passengers.map(p => ({
        name: p.name,
        age: p.age,
        ageBand: p.ageBand,
        calculatedFare: p.calculatedFare,
      })),
      optionalServices: quote.optionalServices,
      promoCode: quote.promoCode,
      pricingBreakdown: {
        baseGrossTotal: quote.pricing.rawGrossTotal || quote.pricing.baseGrossTotal,
        ageDiscountSavings: quote.pricing.ageDiscountSavings || 0,
        groupDiscountPercent: quote.pricing.groupDiscountPercent || 0,
        groupDiscountSavings: quote.pricing.groupDiscountSavings || 0,
        promoDiscountSavings: quote.pricing.promoDiscountSavings || 0,
        servicesTotal: quote.pricing.servicesTotal || 0,
        taxRate: 0.12,
        taxAmount: quote.pricing.taxAmount,
        grandTotal: quote.pricing.grandTotal,
      },
      paymentStatus: 'paid',
      paymentDetails: {
        method: paymentMethod,
        transactionId: txnId,
        paidAt: new Date(),
        cardLast4: cardLast4,
        cardBrand: cardBrand,
      },
      status: 'confirmed',
      specialRequests: specialRequests || '',
    });

    res.redirect(`/booking/confirmation/${newBooking.bookingRef}`);
  } catch (error) {
    console.error('Payment processing error:', error);
    res.status(500).render('error', { title: 'Payment Processing Failed', message: error.message, error });
  }
};

/**
 * Step 5: Render Confirmation & Luxury Boarding Pass
 */
exports.renderConfirmation = async (req, res) => {
  try {
    const booking = await Booking.findOne({ bookingRef: req.params.bookingRef, ...(req.user.role === 'admin' ? {} : { userId: req.user._id }) })
      .populate('cruiseId')
      .populate('userId', 'name email');

    if (!booking) {
      return res.status(404).render('error', {
        title: 'Booking Not Found',
        message: 'No reservation was found with this booking reference.',
        error: { status: 404 },
      });
    }

    res.render('confirmation', {
      title: `Boarding Pass & Confirmation | ${booking.bookingRef}`,
      booking,
      cruise: booking.cruiseId,
      user: req.user,
    });
  } catch (error) {
    console.error('Confirmation error:', error);
    res.status(500).render('error', { title: 'Error', message: 'Could not load booking confirmation.', error });
  }
};

/**
 * Cancel Booking
 */
exports.cancelBooking = async (req, res) => {
  try {
    const booking = await Booking.findOne({ bookingRef: req.params.bookingRef }).populate('cruiseId');
    if (!booking) {
      return res.redirect('/dashboard/customer?error=Booking+not+found');
    }

    // Verify ownership
    if (req.user.role !== 'admin' && String(booking.userId) !== String(req.user._id)) {
      return res.redirect('/dashboard/customer?error=Unauthorized');
    }

    booking.status = 'cancelled';
    booking.paymentStatus = 'refunded';
    await booking.save();

    // Restore cruise capacity
    if (booking.cruiseId) {
      booking.cruiseId.capacityLeft += booking.passengers.length;
      await booking.cruiseId.save();
    }

    const redirectBack = req.user.role === 'admin' ? '/dashboard/admin' : '/dashboard/customer';
    res.redirect(`${redirectBack}?success=Reservation+${booking.bookingRef}+cancelled+and+refunded.`);
  } catch (error) {
    console.error('Cancel booking error:', error);
    res.redirect('/dashboard/customer?error=Could+not+cancel+booking');
  }
};
