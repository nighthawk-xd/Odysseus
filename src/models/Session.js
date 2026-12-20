const mongoose = require('mongoose');

const SessionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  authVersion: { type: Number, required: true },
  refreshHash: { type: String, required: true, select: false },
  expiresAt: { type: Date, required: true, expires: 0 }
});

module.exports = mongoose.model('Session', SessionSchema);
