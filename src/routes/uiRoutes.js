const express = require('express');
const router = express.Router();
const { listCruises, showBookingForm, getQuoteDisplay, confirmBooking } = require('../controllers/uiController');

// Booking flow routes
router.get('/', listCruises);
router.post('/booking/form', showBookingForm);
router.post('/booking/quote', getQuoteDisplay);
router.post('/booking/confirm', confirmBooking);

module.exports = router;
