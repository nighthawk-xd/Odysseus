const mongoose = require('mongoose');

const PassengerSchema = new mongoose.Schema({
  title: { type: String, default: '' },
  name: { type: String, required: true },
  age: { type: Number, required: true },
  ageBand: { type: String, default: 'Adult' },
  passportNumber: { type: String, default: '' },
  nationality: { type: String, default: '' },
  baseFare: { type: Number, default: 0 },
  multiplier: { type: Number, default: 1.0 },
  calculatedFare: { type: Number, default: 0 },
});

const BookingSchema = new mongoose.Schema({
  quoteId: { type: mongoose.Schema.Types.ObjectId, unique: true, sparse: true },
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
    cabinNumber: { type: String, default: '' },
  },
  customerDetails: {
    firstName: { type: String, required: true },
    lastName: { type: String, default: '' },
    email: { type: String, required: true },
    phone: { type: String, default: '' },
    address: { type: String, default: '' },
    city: { type: String, default: '' },
    country: { type: String, default: '' },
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
    redemption: { type: Number, min: 1 },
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
  seatNumbers: { type: [Number], default: undefined },
  paymentStatus: {
    type: String,
    enum: ['pending', 'paid', 'failed', 'refunded', 'demo_paid', 'demo_refunded'],
    default: 'pending',
  },
  paymentDetails: {
    method: { type: String, default: '' },
    transactionId: { type: String, default: '' },
    paidAt: Date,
    amountCents: Number,
    cardLast4: { type: String, default: '' },
    cardBrand: { type: String, default: '' },
  },
  status: {
    type: String,
    enum: ['requested', 'expired', 'rejected', 'confirmed', 'cancelled', 'completed'],
    required: true,
  },
  holdUntil: Date,
  customerCancelledAt: Date,
  walletRefundCents: Number,
  refundPercent: Number,
  ownerCancelledAt: Date,
  cancellationReason: { type: String, maxlength: 500 },
  cancellationScope: { type: String, enum: ['booking','sailing'] },
  cancellationSource: { type: String, enum: ['owner','admin'] },
  cancellationTitle: String,
  cancellationUnread: Boolean,
  specialRequests: {
    type: String,
    default: '',
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// Unique multikey entries reserve each passenger place, even on standalone MongoDB.
BookingSchema.index({'promoCode.code':1, 'promoCode.redemption':1}, {
  name:'unique_promo_redemption', unique:true, partialFilterExpression:{'promoCode.redemption':{$gt:0}}
});
BookingSchema.index({'promoCode.code':1, userId:1}, {partialFilterExpression:{'promoCode.code':{$gt:''}}});
BookingSchema.index({ cruiseId: 1, seatNumbers: 1 }, {
  name: 'active_sailing_seats', unique: true, partialFilterExpression: { status: { $in: ['requested','confirmed'] }, seatNumbers: { $exists: true } }
});
BookingSchema.index({ cruiseId: 1, 'cabinType.cabinNumber': 1 }, {
  name: 'active_sailing_cabin', unique: true, partialFilterExpression: { status: { $in: ['requested','confirmed'] }, 'cabinType.cabinNumber': { $gt: '' } }
});
BookingSchema.index({ cruiseId: 1, status: 1 });
BookingSchema.index({ status: 1, holdUntil: 1 });
BookingSchema.index({userId:1, cancellationUnread:1});

module.exports = mongoose.model('Booking', BookingSchema);
