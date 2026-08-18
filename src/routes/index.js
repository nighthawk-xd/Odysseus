const express = require('express');
const router = express.Router();

const bookingRoutes = require('./bookingRoutes');
const cruiseRoutes = require('./cruiseRoutes');
const customerRoutes = require('./customerRoutes');

router.use('/bookings', bookingRoutes);
router.use('/cruises', cruiseRoutes);
router.use('/customers', customerRoutes);

module.exports = router;
