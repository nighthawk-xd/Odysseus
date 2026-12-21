const router = require('express').Router();
const booking = require('../controllers/bookingController');
const { accountWrite, requireAuth, requireRole } = require('../middleware/auth');

const payments = require('../controllers/paymentController');

router.use(requireAuth, requireRole('customer'));
router.get('/wallet', payments.show);
router.get('/pay/:quoteId', payments.show);
router.post('/wallet', accountWrite(payments.start));
router.post('/pay', accountWrite(payments.start));
router.get('/verify/:id', payments.showCode);
router.post('/resend', accountWrite(payments.resend));
router.get('/quote/:cruiseId?', booking.renderQuoteForm);
router.post('/quote', accountWrite(booking.processQuote));
router.get('/checkout/:quoteId', booking.renderCheckout);
router.post('/checkout', accountWrite(payments.verify));
router.get('/confirmation/:bookingRef', booking.renderConfirmation);
router.post('/cancel/:bookingRef', accountWrite(booking.cancelBooking));

module.exports = router;
