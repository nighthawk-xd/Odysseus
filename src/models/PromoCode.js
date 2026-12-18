const mongoose = require('mongoose');

const PromoCodeSchema = new mongoose.Schema({
  code: {
    type: String,
    required: true,
    unique: true,
    uppercase: true,
    trim: true,
  },
  discountType: {
    type: String,
    enum: ['percentage', 'flat'],
    required: true,
  },
  discountValue: {
    type: Number,
    required: true,
    min: 0,
  },
  expirationDate: {
    type: Date,
    required: true,
  },
  maxUses: {
    type: Number,
    default: 100,
  },
  usesCount: {
    type: Number,
    default: 0,
  },
  minSpend: {
    type: Number,
    default: 0,
  },
  maxUsesPerCustomer: {
    type: Number,
    default: 1,
  },
  description: {
    type: String,
    default: '',
  },
  isActive: {
    type: Boolean,
    default: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model('PromoCode', PromoCodeSchema);
