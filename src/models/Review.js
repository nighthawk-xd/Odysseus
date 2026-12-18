const mongoose = require('mongoose');

const ReviewSchema = new mongoose.Schema({
  cruiseId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Cruise',
    required: true,
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  authorName: {
    type: String,
    required: true,
  },
  authorLocation: {
    type: String,
    default: 'New York, USA',
  },
  authorAvatar: {
    type: String,
    default: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
  },
  rating: {
    type: Number,
    required: true,
    min: 1,
    max: 5,
  },
  title: {
    type: String,
    default: 'Unforgettable Experience',
  },
  comment: {
    type: String,
    required: true,
  },
  cabinExperienced: {
    type: String,
    default: 'Balcony Suite',
  },
  verifiedStay: {
    type: Boolean,
    default: true,
  },
  helpfulVotes: {
    type: Number,
    default: 14,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model('Review', ReviewSchema);
