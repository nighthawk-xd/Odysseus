const { Cruise } = require('../models');
const { calculatePrice, validateBookingLimits } = require('../services/pricingService');
const { validatePromoCode } = require('../services/promoService');

/**
 * Renders the cruise listing page (Req 1)
 */
async function listCruises(req, res) {
  try {
    const cruises = await Cruise.findAll();
    return res.render('cruises', { cruises });
  } catch (error) {
    console.error('Error fetching cruises:', error);
    return res.status(500).render('cruises', { cruises: [], error: 'Failed to load cruises' });
  }
}

/**
 * Renders the booking form (passengers + services) for a selected cruise
 */
async function showBookingForm(req, res) {
  try {
    const { cruiseId } = req.body;
    
    const cruise = await Cruise.findByPk(cruiseId);
    if (!cruise) {
      return res.status(404).render('error', { error: 'Cruise not found' });
    }

    return res.render('quote', { cruise });
  } catch (error) {
    console.error('Error loading booking form:', error);
    return res.status(500).render('error', { error: error.message });
  }
}

/**
 * Calculates and displays the price quote (Req 3: itemized breakdown)
 * Handles both initial quote and promo code application
 */
async function getQuoteDisplay(req, res) {
  try {
    const { cruiseId, adultsCount, children, services, promoCode } = req.body;

    // Parse JSON fields
    const parsedChildren = children ? JSON.parse(children) : [];
    const parsedServices = services ? JSON.parse(services) : {};

    // Validate cruise
    const cruise = await Cruise.findByPk(cruiseId);
    if (!cruise) {
      return res.status(404).render('error', { error: 'Cruise not found' });
    }

    // Validate booking limits
    const limits = validateBookingLimits(adultsCount, parsedChildren);
    if (!limits.valid) {
      return res.status(400).render('quote', { cruise, error: limits.error });
    }

    // Calculate price
    let breakdown = await calculatePrice({
      cruiseId,
      adultsCount,
      children: parsedChildren,
      optionalServices: parsedServices,
    });

    // If promo code provided, validate and recalculate
    if (promoCode) {
      const promoValidation = await validatePromoCode(
        promoCode,
        1, // hardcoded customer for demo
        breakdown.breakdown.preTaxSubtotal
      );

      if (!promoValidation.valid) {
        return res.status(400).render('quote-display', {
          cruise,
          breakdown,
          error: promoValidation.error
        });
      }

      // Recalculate with promo
      breakdown = await calculatePrice({
        cruiseId,
        adultsCount,
        children: parsedChildren,
        optionalServices: parsedServices,
        promoCode: promoValidation.promoCode
      });
    }

    return res.render('quote-display', { cruise, breakdown, error: null });
  } catch (error) {
    console.error('Error calculating quote:', error);
    return res.status(500).render('error', { error: error.message });
  }
}

/**
 * Confirms the booking and displays confirmation page (Req 5, 6, 7, 8, 9)
 */
async function confirmBooking(req, res) {
  try {
    const { cruiseId, adultsCount, children, services, promoCode } = req.body;

    // Parse JSON fields
    const parsedChildren = children ? JSON.parse(children) : [];
    const parsedServices = services ? JSON.parse(services) : {};

    // Call the actual booking API endpoint
    const bookingResponse = await makeBookingRequest({
      customerId: 1, // hardcoded for demo
      cruiseId,
      adultsCount,
      children: parsedChildren,
      optionalServices: parsedServices,
      promoCode,
      bookingDate: new Date().toISOString().split('T')[0]
    });

    if (!bookingResponse.ok) {
      const errorData = await bookingResponse.json();
      return res.status(400).render('error', { error: errorData.error || 'Booking failed' });
    }

    const bookingData = await bookingResponse.json();
    const order = bookingData.order;
    order.frozenPriceBreakdown = bookingData.priceBreakdown;

    // Fetch full cruise and customer data for display
    const cruise = await Cruise.findByPk(cruiseId);
    order.cruise = cruise;

    return res.render('confirmation', { order });
  } catch (error) {
    console.error('Error confirming booking:', error);
    return res.status(500).render('error', { error: error.message });
  }
}

/**
 * Helper to make booking API request
 */
async function makeBookingRequest(payload) {
  const response = await fetch('http://localhost:3000/api/bookings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  return response;
}

module.exports = {
  listCruises,
  showBookingForm,
  getQuoteDisplay,
  confirmBooking
};
