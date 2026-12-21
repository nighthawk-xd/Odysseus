const mongoose = require('mongoose');

const QuoteSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  cruiseId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Cruise',
    required: true,
  },
  cabinType: {
    id: { type: String, default: 'balcony' },
    name: { type: String, default: 'Luxury Balcony Suite' },
    priceMultiplier: { type: Number, default: 1.25 },
  },
  passengers: [{
    name: { type: String, default: 'Guest' },
    age: { type: Number, default: 30 },
    ageBand: { type: String, default: 'Adult' },
    calculatedFare: { type: Number, default: 0 },
  }],
  optionalServices: [{
    id: { type: String },
    name: { type: String },
    unitPrice: { type: Number },
    billingType: { type: String },
    totalPrice: { type: Number },
  }],
  promoCode: {
    code: { type: String, default: '' },
    discountValue: { type: Number, default: 0 },
    discountType: { type: String, default: '' },
  },
  pricing: {
    subtotalBeforePromo: Number,
    baseGrossTotal: { type: Number, default: 0 },
    ageDiscountSavings: { type: Number, default: 0 },
    groupDiscountPercent: { type: Number, default: 0 },
    groupDiscountSavings: { type: Number, default: 0 },
    promoDiscountSavings: { type: Number, default: 0 },
    servicesTotal: { type: Number, default: 0 },
    taxRate: { type: Number, default: 0.12 },
    taxAmount: { type: Number, default: 0 },
    grandTotal: { type: Number, default: 0 },
  },
  createdAt: {
    type: Date,
    default: Date.now,
    expires: 86400, // auto expires in 24 hours
  },
});

module.exports = mongoose.model('Quote', QuoteSchema);
