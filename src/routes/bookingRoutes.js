const router = require('express').Router();
const booking = require('../controllers/bookingController');
const { accountWrite, requireAuth } = require('../middleware/auth');

router.use(requireAuth);
router.get('/quote/:cruiseId?', booking.renderQuoteForm);
router.post('/quote', accountWrite(booking.processQuote));
router.get('/checkout/:quoteId', booking.renderCheckout);
router.post('/checkout', accountWrite(booking.confirmBooking));
router.get('/confirmation/:bookingRef', booking.renderConfirmation);
router.post('/cancel/:bookingRef', booking.cancelBooking);

module.exports = router;
