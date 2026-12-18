const express = require('express');
const router = express.Router();
const bookingController = require('../controllers/bookingController');
const { requireAuth } = require('../middleware/auth');

// Quote generation
router.get('/quote/:cruiseId', bookingController.renderQuoteForm);
router.get('/quote', bookingController.renderQuoteForm);
router.post('/quote', bookingController.processQuote);

// The development checkout simulates payments. Never accept card data in production.
router.use('/checkout', (req, res, next) => {
  if (process.env.NODE_ENV !== 'production') return next();
  res.status(503).render('checkout-paused');
});

// Payment Checkout Window
router.get('/checkout/:quoteId', bookingController.renderCheckout);
router.post('/checkout', bookingController.processPayment);

// Boarding Pass & Confirmation
router.get('/confirmation/:bookingRef', requireAuth, bookingController.renderConfirmation);

// Cancel Booking
router.post('/cancel/:bookingRef', requireAuth, bookingController.cancelBooking);

module.exports = router;
