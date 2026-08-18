const { Cruise } = require('../models');
const { Op } = require('sequelize');
const renderWithLayout = require('../utils/renderWithLayout');

/**
 * Renders the homepage landing page
 */
async function showHome(req, res) {
  try {
    const availableCount = await Cruise.count({ where: { capacityLeft: { [Op.gt]: 0 } } });
    return renderWithLayout(res, 'home', {
      pageTitle: 'Home',
      activeNav: 'home',
      availableCount,
    });
  } catch (error) {
    console.error('Error loading homepage:', error);
    return renderWithLayout(res, 'home', {
      pageTitle: 'Home',
      activeNav: 'home',
      availableCount: 0,
    }, 500);
  }
}

/**
 * Renders the cruise listing page (Req 1) — only bookable cruises
 */
async function listCruises(req, res) {
  try {
    const cruises = await Cruise.findAll({
      where: { capacityLeft: { [Op.gt]: 0 } },
      order: [['departureDate', 'ASC']],
    });
    return renderWithLayout(res, 'cruises', {
      pageTitle: 'Available Cruises',
      activeNav: 'cruises',
      cruises,
    });
  } catch (error) {
    console.error('Error fetching cruises:', error);
    return renderWithLayout(res, 'cruises', {
      pageTitle: 'Available Cruises',
      activeNav: 'cruises',
      cruises: [],
      error: 'Failed to load cruises',
    }, 500);
  }
}

/**
 * Renders the booking form (passengers + services) for a selected cruise
 */
async function showBookingForm(req, res) {
  try {
    const { cruiseId } = req.body;

    const cruise = await Cruise.findOne({
      where: { id: cruiseId, capacityLeft: { [Op.gt]: 0 } },
    });
    if (!cruise) {
      return renderWithLayout(res, 'error', {
        pageTitle: 'Error',
        error: 'Cruise not found or no longer available.',
      }, 404);
    }

    return renderWithLayout(res, 'quote', {
      pageTitle: 'Book Cruise',
      activeNav: 'cruises',
      cruise,
    });
  } catch (error) {
    console.error('Error loading booking form:', error);
    return renderWithLayout(res, 'error', {
      pageTitle: 'Error',
      error: error.message,
    }, 500);
  }
}

/**
 * Creates a persisted quote via API and displays price breakdown (Req 3, Req 9)
 */
async function getQuoteDisplay(req, res) {
  try {
    const { cruiseId, adultsCount, children, services, promoCode } = req.body;

    const parsedChildren = children ? JSON.parse(children) : [];
    const parsedServices = services ? JSON.parse(services) : {};

    const cruise = await Cruise.findByPk(cruiseId);
    if (!cruise) {
      return renderWithLayout(res, 'error', {
        pageTitle: 'Error',
        error: 'Cruise not found.',
      }, 404);
    }

    const quoteResponse = await makeQuoteRequest({
      customerId: 1,
      cruiseId: parseInt(cruiseId, 10),
      adultsCount: parseInt(adultsCount, 10),
      children: parsedChildren,
      optionalServices: parsedServices,
      promoCode: promoCode || undefined,
      bookingDate: new Date().toISOString().split('T')[0],
    });

    const quoteData = await quoteResponse.json();

    if (!quoteResponse.ok) {
      // Promo or validation failed — show form again with error, or quote page with partial data
      if (promoCode && quoteResponse.status === 400) {
        const breakdown = await recalculateForDisplay(cruiseId, adultsCount, parsedChildren, parsedServices);
        return renderWithLayout(res, 'quote-display', {
          pageTitle: 'Price Quote',
          activeNav: 'cruises',
          cruise,
          breakdown,
          error: quoteData.error,
          quoteId: null,
          expiresAt: null,
        }, 400);
      }
      return renderWithLayout(res, 'quote', {
        pageTitle: 'Book Cruise',
        activeNav: 'cruises',
        cruise,
        error: quoteData.error,
      }, 400);
    }

    return renderWithLayout(res, 'quote-display', {
      pageTitle: 'Price Quote',
      activeNav: 'cruises',
      cruise,
      breakdown: quoteData.quote,
      quoteId: quoteData.quoteId,
      expiresAt: quoteData.expiresAt,
      error: null,
    });
  } catch (error) {
    console.error('Error calculating quote:', error);
    return renderWithLayout(res, 'error', {
      pageTitle: 'Error',
      error: error.message,
    }, 500);
  }
}

/**
 * Confirms booking using quoteId for price-locked checkout (Req 9)
 */
async function confirmBooking(req, res) {
  try {
    const { quoteId } = req.body;

    if (!quoteId) {
      return renderWithLayout(res, 'error', {
        pageTitle: 'Error',
        error: 'No quote reference found. Please request a new price quote.',
      }, 400);
    }

    const bookingResponse = await makeBookingRequest({ quoteId: parseInt(quoteId, 10) });

    if (!bookingResponse.ok) {
      const errorData = await bookingResponse.json();
      return renderWithLayout(res, 'error', {
        pageTitle: 'Error',
        error: errorData.error || 'Booking failed',
      }, 400);
    }

    const bookingData = await bookingResponse.json();
    const order = bookingData.order;
    order.frozenPriceBreakdown = bookingData.priceBreakdown;

    const cruise = await Cruise.findByPk(order.cruiseId);
    order.cruise = cruise;

    return renderWithLayout(res, 'confirmation', {
      pageTitle: 'Booking Confirmed',
      activeNav: 'cruises',
      order,
    });
  } catch (error) {
    console.error('Error confirming booking:', error);
    return renderWithLayout(res, 'error', {
      pageTitle: 'Error',
      error: error.message,
    }, 500);
  }
}

async function recalculateForDisplay(cruiseId, adultsCount, children, optionalServices) {
  const { calculatePrice } = require('../services/pricingService');
  return calculatePrice({
    cruiseId,
    adultsCount: parseInt(adultsCount, 10),
    children,
    optionalServices,
  });
}

function getBaseUrl() {
  const port = process.env.PORT || 3000;
  return `http://localhost:${port}`;
}

async function makeQuoteRequest(payload) {
  return fetch(`${getBaseUrl()}/api/bookings/quote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

async function makeBookingRequest(payload) {
  return fetch(`${getBaseUrl()}/api/bookings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

module.exports = {
  showHome,
  listCruises,
  showBookingForm,
  getQuoteDisplay,
  confirmBooking,
};
