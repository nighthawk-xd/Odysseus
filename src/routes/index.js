const express = require('express');
const router = express.Router();
const { Cruise, Booking, PromoCode } = require('../models');
const { calculateQuote } = require('../services/pricingService');

// API: Get All Cruises
router.get('/cruises', async (req, res) => {
  try {
    const cruises = await Cruise.find({ status: 'active' });
    res.json({ success: true, count: cruises.length, data: cruises });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// API: Get Single Cruise
router.get('/cruises/:id', async (req, res) => {
  try {
    const cruise = await Cruise.findById(req.params.id);
    if (!cruise) return res.status(404).json({ success: false, message: 'Cruise not found' });
    res.json({ success: true, data: cruise });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// API: Calculate Dynamic Quote
router.post('/quotes/calculate', async (req, res) => {
  try {
    const { cruiseId, cabinTypeId, passengers, services, promoCode } = req.body;
    const cruise = await Cruise.findById(cruiseId);
    if (!cruise) return res.status(404).json({ success: false, message: 'Cruise not found' });

    const quote = await calculateQuote({
      cruise,
      cabinTypeId,
      passengers,
      serviceKeys: services,
      promoCodeString: promoCode,
    });

    res.json({ success: true, quote });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// API: Validate Promo Code
router.post('/promos/validate', async (req, res) => {
  try {
    const { code, amount } = req.body;
    const promo = await PromoCode.findOne({ code: code?.toUpperCase(), isActive: true });
    if (!promo) {
      return res.status(404).json({ success: false, message: 'Invalid or inactive promo code.' });
    }

    if (promo.expirationDate < new Date()) {
      return res.status(400).json({ success: false, message: 'Promo code has expired.' });
    }

    if (amount && promo.minSpend && amount < promo.minSpend) {
      return res.status(400).json({ success: false, message: `Minimum spend of $${promo.minSpend} required.` });
    }

    res.json({ success: true, promo });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
