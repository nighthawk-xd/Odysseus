const mongoose = require('mongoose');

const CabinTypeSchema = new mongoose.Schema({
  id: { type: String, required: true },
  name: { type: String, required: true },
  description: { type: String, default: '' },
  priceMultiplier: { type: Number, default: 1.0 },
  capacity: { type: Number, default: 20 },
  maxGuests: { type: Number, default: 4 },
  imageDescription: String,
  image: { type: String, default: '' },
  badge: { type: String, default: '' },
  amenities: [{ type: String }],
});

const ItineraryDaySchema = new mongoose.Schema({
  day: { type: Number, required: true },
  port: { type: String, required: true },
  arrival: { type: String, default: '08:00 AM' },
  departure: { type: String, default: '06:00 PM' },
  highlight: { type: String, default: '' },
  icon: { type: String, default: 'anchor' },
});

const CruiseSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true,
  },
  cruiseLine: {
    type: String,
    required: true,
    trim: true,
  },
  ship: {
    type: String,
    required: true,
    trim: true,
  },
  destination: {
    type: String,
    required: true,
    trim: true,
  },
  departurePort: {
    type: String,
    required: true,
    default: 'Miami, Florida',
  },
  arrivalPort: {
    type: String,
    default: 'Miami, Florida',
  },
  departureDate: {
    type: Date,
    required: true,
  },
  returnDate: {
    type: Date,
  },
  nights: {
    type: Number,
    required: true,
    min: 1,
  },
  basePrice: {
    type: Number,
    required: true,
    min: 0,
  },
  busyUntil: { type: Date, select: false },
  capacityLeft: {
    type: Number,
    required: true,
    default: function () { return this.totalCapacity; },
  },
  totalCapacity: {
    type: Number,
    default: 150,
  },
  ownerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  featured: {
    type: Boolean,
    default: false,
  },
  badge: {
    type: String,
    default: 'Popular Choice',
  },
  rating: {
    type: Number,
    default: 4.9,
  },
  reviewCount: {
    type: Number,
    default: 84,
  },
  imageDescriptions: [String],
  images: [{
    type: String,
  }],
  overview: {
    type: String,
    default: 'Experience the epitome of nautical luxury aboard our award-winning vessel. Sail through pristine waters with Michelin-inspired cuisine, world-class entertainment, and unparalleled hospitality.',
  },
  highlights: [{
    type: String,
  }],
  cabinTypes: [CabinTypeSchema],
  amenities: [{
    type: String,
  }],
  itinerary: [ItineraryDaySchema],
  status: {
    type: String,
    enum: ['active', 'draft', 'archived'],
    default: 'active',
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model('Cruise', CruiseSchema);
