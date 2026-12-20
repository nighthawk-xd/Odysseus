const cabinPhotos = require('../config/cabin-photos.json');
const inventory = require('../services/inventory');
const express = require('express');
const router = express.Router();
const { Cruise, PromoCode } = require('../models');
const { calculateQuote } = require('../services/pricingService');

function publicCruise(cruise) {
  const data = cruise.toObject();
  for (const cabin of data.cabinTypes || []) {
    if (!cabin.imageDescription && Object.hasOwn(cabinPhotos, cabin.id)) {
      const photo = cabinPhotos[cabin.id];
      cabin.image = photo.src;
      cabin.imageDescription = photo.alt;
    }
  }
  return { ...data, capacityLeft: cruise.seatsLeft };
}

// API: Get All Cruises
router.get('/cruises', async (req, res) => {
  try {
    const cruises = await Cruise.find({ status: 'active' });
    await inventory.loadAvailability(cruises);
    res.json({ success: true, count: cruises.length, data: cruises.map(publicCruise) });
  } catch (error) {
    res.status(500).json({ success: false, message: 'The request could not be completed.' });
  }
});

// API: Get Single Cruise
router.get('/cruises/:id', async (req, res) => {
  try {
    const cruise = /^[a-f\d]{24}$/i.test(req.params.id) && await Cruise.findOne({ _id:req.params.id, status:'active' });
    if (!cruise) return res.status(404).json({ success: false, message: 'Cruise not found' });
    await inventory.loadAvailability([cruise]);
    res.json({ success: true, data: publicCruise(cruise) });
  } catch (error) {
    res.status(500).json({ success: false, message: 'The request could not be completed.' });
  }
});

// API: Calculate Dynamic Quote
router.post('/quotes/calculate', async (req, res) => {
  try {
    const { cruiseId, cabinTypeId, passengers, services, promoCode } = req.body;
    const cruise = await Cruise.findOne({ _id:cruiseId, status:'active' });
    if (!cruise) return res.status(404).json({ success: false, message: 'Cruise not found' });

    if (!cruise.cabinTypes.some(c => c.id === (cabinTypeId || 'balcony'))) {
      return res.status(400).json({success:false,message:'Choose an available cabin.'});
    }
    await inventory.loadAvailability([cruise]);
    if (!inventory.fits(cruise, cabinTypeId || 'balcony', passengers.length)) {
      return res.status(409).json({ success: false, message: 'This cabin cannot accommodate the party.' });
    }
    const quote = await calculateQuote({
      cruise,
      cabinTypeId,
      passengers,
      serviceKeys: services,
      promoCodeString: promoCode,
    });

    res.json({ success: true, quote });
  } catch (error) {
    res.status(500).json({ success: false, message: 'The request could not be completed.' });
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

    if (amount !== undefined && promo.minSpend && amount < promo.minSpend) {
      return res.status(400).json({ success: false, message: `Minimum spend of $${promo.minSpend} required.` });
    }

    res.json({ success: true, promo });
  } catch (error) {
    res.status(500).json({ success: false, message: 'The request could not be completed.' });
  }
});

module.exports = router;
