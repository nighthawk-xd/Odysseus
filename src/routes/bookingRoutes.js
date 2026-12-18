const express = require('express');
const router = express.Router();
const bookingController = require('../controllers/bookingController');
const { requireAuth } = require('../middleware/auth');

// Quote generation
router.get('/quote/:cruiseId', bookingController.renderQuoteForm);
router.get('/quote', bookingController.renderQuoteForm);
router.post('/quote', bookingController.processQuote);

// Payment Checkout Window
router.get('/checkout/:quoteId', bookingController.renderCheckout);
router.post('/checkout', bookingController.processPayment);

// Boarding Pass & Confirmation
router.get('/confirmation/:bookingRef', bookingController.renderConfirmation);

// Cancel Booking
router.post('/cancel/:bookingRef', requireAuth, bookingController.cancelBooking);

module.exports = router;
