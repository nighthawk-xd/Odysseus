const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  quoteId: mongoose.Schema.Types.ObjectId,
  kind: { type: String, required: true, enum: ['booking', 'topup'] },
  method: { type: String, required: true, enum: ['card', 'upi', 'wallet'] },
  amountCents: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  code: String,
  attempts: { type: Number, default: 0 },
  expiresAt: { type: Date, expires: 0 },
  creditedAt: Date
});

module.exports = mongoose.model('DemoPayment', schema);
