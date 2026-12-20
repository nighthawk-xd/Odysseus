const { Booking, Cruise } = require('../models');

// Confirmed reservations are authoritative. capacityLeft is a cached count.
function availability(cruise, bookings) {
  const taken = new Set();
  const rooms = new Set();
  for (const booking of bookings) {
    for (const seat of booking.seatNumbers || []) taken.add(seat);
    if (booking.cabinType.cabinNumber) rooms.add(booking.cabinType.cabinNumber);
  }
  // Older confirmations may predate numbered seats.
  let candidate = 1;
  for (const booking of bookings) {
    if (booking.seatNumbers?.length) continue;
    for (const guest of booking.passengers || []) {
      while (taken.has(candidate)) candidate++;
      taken.add(candidate++);
    }
  }
  const limit = cruise.totalCapacity;
  let berths = 0;
  for (const cabin of cruise.cabinTypes) {
    const used = bookings.filter(b => b.cabinType.id === cabin.id).length;
    cabin.roomsLeft = Math.max(0, cabin.capacity - used);
    berths += cabin.roomsLeft * cabin.maxGuests;
  }
  cruise.seatsBooked = taken.size;
  cruise.seatsLeft = Math.max(0, Math.min(limit - taken.size, berths));
  cruise.maxCapacity = Math.min(100000, taken.size + berths);
  return { taken, rooms, limit };
}

async function loadAvailability(cruises) {
  if (!cruises.length) return;
  const groups = new Map(cruises.map(c => [String(c._id), []]));
  const bookings = await Booking.find({
    cruiseId: { $in: cruises.map(c => c._id) }, status: 'confirmed'
  }, 'cruiseId seatNumbers cabinType passengers.age').lean();
  for (const b of bookings) groups.get(String(b.cruiseId)).push(b);
  for (const cruise of cruises) availability(cruise, groups.get(String(cruise._id)));
}

function fits(cruise, cabinId, count) {
  const cabin = cruise.cabinTypes.find(c => c.id === cabinId);
  return cruise.status === 'active' && cruise.departureDate > new Date()
    && cabin?.roomsLeft > 0 && count >= 1 && count <= Math.min(cabin.maxGuests, cruise.seatsLeft);
}

function allocate(cruise, bookings, cabinId, count) {
  const { taken, rooms, limit } = availability(cruise, bookings);
  if (!fits(cruise, cabinId, count)) return null;
  const seats = [];
  for (let i = 1; i <= limit && seats.length < count; i++) {
    if (!taken.has(i)) seats.push(i);
  }
  const cabin = cruise.cabinTypes.find(c => c.id === cabinId);
  for (let i = 1; i <= cabin.capacity; i++) {
    const room = cabinId.toUpperCase() + '-' + String(i).padStart(3, '0');
    if (!rooms.has(room)) return { seatNumbers: seats, 'cabinType.cabinNumber': room };
  }
  return null;
}

// Serialize changes to a sailing across app instances, including on standalone
// MongoDB. A crashed process cannot block the sailing indefinitely.
async function withInventory(cruiseId, ownerId, change) {
  const scope = { _id: cruiseId, ownerId };
  const until = new Date(Date.now() + 60000);
  const cruise = await Cruise.findOneAndUpdate({
    ...scope, $or: [{ busyUntil: null }, { busyUntil: { $lte: new Date() } }]
  }, { $set: { busyUntil: until } }, { returnDocument: 'after' });
  if (!cruise) return await Cruise.exists(scope) ? 409 : 404;
  const lock = { ...scope, busyUntil: until };
  try {
    const prior = await Booking.find({ cruiseId, status: 'confirmed' }, 'seatNumbers cabinType passengers.age').lean();
    availability(cruise, prior);
    return await change(cruise, prior, lock);
  } finally {
    await Cruise.updateOne(lock, { $unset: { busyUntil: 1 } });
  }
}

async function setCapacity(cruiseId, ownerId, total) {
  return withInventory(cruiseId, ownerId, async (cruise, prior, lock) => {
    if (cruise.status !== 'active' || total < cruise.seatsBooked) return 409;
    if (total > cruise.maxCapacity) return 409;
    const result = await Cruise.updateOne(lock, { $set: {
      totalCapacity: total, capacityLeft: total - cruise.seatsBooked
    } }, { runValidators: true });
    return result.matchedCount ? 303 : 409;
  });
}

async function decide(bookingRef, ownerId, decision) {
  const booking = await Booking.findOne({ bookingRef });
  if (!booking) return 404;
  return withInventory(booking.cruiseId, ownerId, async (cruise, prior, lock) => {
    if (decision === 'delete') {
      // Preserve the reference and original assignment for the customer's history.
      // Only confirmed bookings occupy the unique seat and cabin indexes.
      const result = await Booking.updateOne({
        _id: booking._id, cruiseId: cruise._id, status: 'confirmed', paymentStatus: 'pending'
      }, { $set: { status: 'cancelled', ownerCancelledAt: new Date() } });
      if (!result.modifiedCount) return 409;
      availability(cruise, prior.filter(b => !b._id.equals(booking._id)));
      await Cruise.updateOne(lock, { $set: { capacityLeft: cruise.seatsLeft } });
      return 303;
    }
    if (booking.status !== 'requested') return 409;
    const pending = { _id: booking._id, status: 'requested' };
    if (decision === 'reject') {
      const result = await Booking.updateOne(pending, { $set: { status: 'rejected' } });
      return result.modifiedCount ? 303 : 409;
    }
    if (decision !== 'approve') return 400;
    const allocation = allocate(cruise, prior, booking.cabinType.id, booking.passengers.length);
    if (!allocation) return 409;
    try {
      // One conditional write claims the entire party and its room or none of them.
      const confirmed = await Booking.findOneAndUpdate(pending, {
        $set: { status: 'confirmed', ...allocation }
      }, { returnDocument: 'after', runValidators: true });
      if (!confirmed) return 409;
      availability(cruise, [...prior, confirmed]);
      await Cruise.updateOne(lock, { $set: { capacityLeft: cruise.seatsLeft } });
      return 303;
    } catch (error) {
      if (error.code === 11000) return 409;
      throw error;
    }
  });
}

module.exports = { loadAvailability, fits, allocate, decide, setCapacity };
