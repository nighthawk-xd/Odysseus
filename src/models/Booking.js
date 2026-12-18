const mongoose = require('mongoose');

const PassengerSchema = new mongoose.Schema({
  title: { type: String, default: 'Mr' },
  name: { type: String, required: true },
  age: { type: Number, required: true },
  ageBand: { type: String, default: 'Adult' },
  passportNumber: { type: String, default: '' },
  nationality: { type: String, default: 'United States' },
  baseFare: { type: Number, default: 0 },
  multiplier: { type: Number, default: 1.0 },
  calculatedFare: { type: Number, default: 0 },
});

const BookingSchema = new mongoose.Schema({
  bookingRef: {
    type: String,
    required: true,
    unique: true,
    index: true,
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  cruiseId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Cruise',
    required: true,
  },
  cabinType: {
    id: { type: String, default: 'balcony' },
    name: { type: String, default: 'Luxury Balcony Suite' },
    priceMultiplier: { type: Number, default: 1.25 },
    cabinNumber: { type: String, default: 'Deck 8 - Stateroom 8240' },
  },
  customerDetails: {
    firstName: { type: String, required: true },
    lastName: { type: String, required: true },
    email: { type: String, required: true },
    phone: { type: String, default: '' },
    address: { type: String, default: '' },
    city: { type: String, default: '' },
    country: { type: String, default: 'United States' },
  },
  passengers: [PassengerSchema],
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
  pricingBreakdown: {
    baseGrossTotal: { type: Number, required: true },
    ageDiscountSavings: { type: Number, default: 0 },
    groupDiscountPercent: { type: Number, default: 0 },
    groupDiscountSavings: { type: Number, default: 0 },
    promoDiscountSavings: { type: Number, default: 0 },
    servicesTotal: { type: Number, default: 0 },
    taxRate: { type: Number, default: 0.12 },
    taxAmount: { type: Number, default: 0 },
    grandTotal: { type: Number, required: true },
  },
  paymentStatus: {
    type: String,
    enum: ['pending', 'paid', 'failed', 'refunded'],
    default: 'paid',
  },
  paymentDetails: {
    method: { type: String, default: 'Credit Card' },
    transactionId: { type: String, default: '' },
    paidAt: { type: Date, default: Date.now },
    cardLast4: { type: String, default: '4242' },
    cardBrand: { type: String, default: 'Visa' },
  },
  status: {
    type: String,
    enum: ['confirmed', 'cancelled', 'completed'],
    default: 'confirmed',
  },
  specialRequests: {
    type: String,
    default: '',
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model('Booking', BookingSchema);
