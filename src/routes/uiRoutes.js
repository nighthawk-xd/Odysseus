const express = require('express');
const router = express.Router();
const {
  showHome,
  listCruises,
  showBookingForm,
  getQuoteDisplay,
  confirmBooking,
} = require('../controllers/uiController');

router.get('/', showHome);
router.get('/cruises', listCruises);
router.post('/booking/form', showBookingForm);
router.post('/booking/quote', getQuoteDisplay);
router.post('/booking/confirm', confirmBooking);

module.exports = router;
