const express = require('express');
const router = express.Router();
const { getQuote, createBooking, getBooking } = require('../controllers/bookingController');

router.post('/quote', getQuote);
router.post('/', createBooking);
router.get('/:id', getBooking);

module.exports = router;
