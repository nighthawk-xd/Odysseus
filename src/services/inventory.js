const { Booking, Cruise } = require('../models');

const { setTimeout: wait } = require('node:timers/promises');
const holdDuration = 24 * 60 * 60 * 1000;
const projection = 'cruiseId status holdUntil seatNumbers cabinType passengers.age';

// Availability comes from assigned seats, including unexpired holds.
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
  cruise.seatsHeld = bookings.reduce((sum,b) => sum + (b.status === 'requested' ? b.seatNumbers.length : 0), 0);
  cruise.seatsBooked = taken.size;
  cruise.seatsLeft = Math.max(0, Math.min(limit - taken.size, berths));
  cruise.maxCapacity = Math.min(100000, taken.size + berths);
  return { taken, rooms, limit };
}

async function loadAvailability(cruises) {
  if (!cruises.length) return;
  const groups = new Map(cruises.map(c => [String(c._id), []]));
  const bookings = await Booking.find({
    cruiseId: { $in: cruises.map(c => c._id) },
    $or: [{status:'confirmed'}, {status:'requested', holdUntil: { $gt: new Date() }}]
  }, projection).lean();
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
  if (seats.length !== count) return null;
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
  const scope = { _id: cruiseId };
  if (ownerId !== null) scope.ownerId = ownerId;
  let cruise, until;
  for (let attempt = 0; attempt < 12; attempt++) {
    until = new Date(Date.now() + 60000);
    cruise = await Cruise.findOneAndUpdate({
      ...scope, $or: [{ busyUntil: null }, { busyUntil: { $lte: new Date() } }]
    }, { $set: { busyUntil: until } }, { returnDocument: 'after' });
    if (cruise) break;
    if (!attempt && !await Cruise.exists(scope)) return 404;
    await wait(15 + Math.random() * 50);
  }
  if (!cruise) return 409;
  const lock = { ...scope, busyUntil: until };
  try {
    const records = await Booking.find({
      cruiseId, $or: [{status:'confirmed'}, {status:'requested', holdUntil: { $exists:true }}]
    }, projection).lean();
    const now = new Date();
    const prior = records.filter(b => b.status === 'confirmed' || b.holdUntil > now);
    availability(cruise, prior);
    if (prior.length !== records.length) {
      await Booking.updateMany({cruiseId, status:'requested', holdUntil:{$lte:now}}, {$set:{status:'expired'}});
      await Cruise.updateOne(lock, { $set:{capacityLeft:cruise.seatsLeft} });
    }
    return await change(cruise, prior, lock);
  } finally {
    await Cruise.updateOne(lock, { $unset: { busyUntil: 1 } });
  }
}

// Reclaim idle sailings too. Reads and writes check deadlines independently.
async function expireHolds() {
  const ids = await Booking.distinct('cruiseId', {status:'requested', holdUntil:{$lte:new Date()}});
  for (const id of ids) await withInventory(id, null, async () => {});
}

async function reserve(data) {
  return withInventory(data.cruiseId, null, async (cruise, prior, lock) => {
    const existing = await Booking.findOne({quoteId:data.quoteId, userId:data.userId});
    if (existing) return existing;
    const allocation = allocate(cruise, prior, data.cabinType.id, data.passengers.length);
    if (!allocation) return 409;
    const holdUntil = new Date(Math.min(Date.now() + holdDuration, cruise.departureDate.getTime()));
    try {
      const booking = await Booking.create({
        ...data, status:'requested', holdUntil, seatNumbers:allocation.seatNumbers,
        cabinType:{ ...data.cabinType.toObject(), cabinNumber:allocation['cabinType.cabinNumber'] }
      });
      availability(cruise, [...prior, booking]);
      await Cruise.updateOne(lock, {$set:{capacityLeft:cruise.seatsLeft}});
      return booking;
    } catch (error) {
      if (error.code !== 11000) throw error;
      return await Booking.findOne({quoteId:data.quoteId, userId:data.userId}) || 409;
    }
  });
}

async function release(booking, status, cruise, prior, lock) {
  const filter = { _id:booking._id, cruiseId:cruise._id, status:'requested' };
  const changes = {status};
  if (status === 'cancelled' && booking.status === 'confirmed') {
    filter.status = 'confirmed';
    filter.paymentStatus = 'pending';
    changes.ownerCancelledAt = new Date();
  }
  const result = await Booking.updateOne(filter, {$set:changes});
  if (!result.modifiedCount) return 409;
  availability(cruise, prior.filter(b => !b._id.equals(booking._id)));
  await Cruise.updateOne(lock, { $set: { capacityLeft: cruise.seatsLeft } });
  return 303;
}

async function withdraw(bookingRef, userId) {
  const booking = await Booking.findOne({bookingRef, userId, status:'requested'});
  if (!booking) return 409;
  return withInventory(booking.cruiseId, null, (cruise, prior, lock) =>
    release(booking, 'cancelled', cruise, prior, lock));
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
      if (booking.status !== 'confirmed') return 409;
      return release(booking, 'cancelled', cruise, prior, lock);
    }
    if (booking.status !== 'requested') return 409;
    if (decision === 'reject') return release(booking, 'rejected', cruise, prior, lock);
    if (decision !== 'approve') return 400;
    const pending = { _id: booking._id, status:'requested' };
    if (booking.holdUntil) {
      const now = new Date();
      if (cruise.status !== 'active' || cruise.departureDate <= now) return 409;
      // A held party already occupies its seats. Approval must not take them twice.
      const result = await Booking.updateOne({ ...pending, holdUntil:{$gt:now} },
        { $set:{status:'confirmed'}, $unset:{holdUntil:1} });
      return result.modifiedCount ? 303 : 409;
    }
    // Requests created before holds were introduced still need an allocation.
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

module.exports = { loadAvailability, fits, allocate, decide, setCapacity, reserve, withdraw, expireHolds };
