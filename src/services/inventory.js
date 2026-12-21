const { createBooking } = require('./promotions');
const { Booking, Cruise } = require('../models');

const { setTimeout: wait } = require('node:timers/promises');
const projection = 'cruiseId status holdUntil seatNumbers cabinType passengers.age';

// Honor older holds until they expire. New bookings confirm immediately.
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
    try {
      const booking = await createBooking({
        ...data, status:'confirmed', seatNumbers:allocation.seatNumbers,
        cabinType:{ ...data.cabinType.toObject(), cabinNumber:allocation['cabinType.cabinNumber'] }
      });
      if (booking.promoError) return booking;
      availability(cruise, [...prior, booking]);
      await Cruise.updateOne(lock, {$set:{capacityLeft:cruise.seatsLeft}});
      return booking;
    } catch (error) {
      if (error.code !== 11000) throw error;
      return await Booking.findOne({quoteId:data.quoteId, userId:data.userId}) || 409;
    }
  });
}

function cancellation(cruise, reason, scope, source = 'owner', date = new Date()) {
  return {
    status:'cancelled', ownerCancelledAt:date, cancellationReason:reason.trim(),
    cancellationScope:scope, cancellationSource:source, cancellationTitle:cruise.title,
    cancellationUnread:true
  };
}

function customerRefund(booking, cruise, now = new Date()) {
  const remaining = cruise?.departureDate - now;
  if (booking.status !== 'confirmed' || cruise?.status !== 'active' || !(remaining > 0)) return null;
  const paid = booking.paymentStatus === 'demo_paid' ? booking.paymentDetails?.amountCents :
    booking.paymentStatus === 'pending' ? 0 : null;
  if (!Number.isSafeInteger(paid) || paid < 0) return null;
  const day = 86400000;
  const percent = remaining > 5 * day ? 90 : remaining > day ? 50 : 10;
  return { percent, cents: Math.round(paid * percent / 100), paid };
}

async function cancelByCustomer(bookingRef, userId, expectedCents) {
  const booking = await Booking.findOne({ bookingRef, userId, status:'confirmed' });
  if (!booking) return 409;
  return withInventory(booking.cruiseId, null, async (cruise, prior, lock) => {
    const now = new Date();
    const refund = customerRefund(booking, cruise, now);
    // Never accept a stale preview when a deadline has just passed.
    if (!refund || refund.cents !== expectedCents) return 409;
    return release(booking, cruise, prior, lock, null, {
      customerCancelledAt:now, walletRefundCents:refund.cents, refundPercent:refund.percent
    });
  });
}

async function release(booking, cruise, prior, lock, reason, customerChanges) {
  const filter = { _id:booking._id, cruiseId:cruise._id, status:'requested' };
  const changes = { status:'cancelled' };
  if (booking.status === 'confirmed') {
    filter.status = 'confirmed';
    filter.paymentStatus = booking.paymentStatus === 'demo_paid' ? 'demo_paid' : 'pending';
    if (filter.paymentStatus === 'demo_paid') changes.paymentStatus = 'demo_refunded';
    if (customerChanges) filter.userId = booking.userId;
    Object.assign(changes, customerChanges || cancellation(cruise, reason, 'booking'));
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
    release(booking, cruise, prior, lock));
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

async function deleteBooking(bookingRef, ownerId, reason) {
  const booking = await Booking.findOne({ bookingRef });
  if (!booking) return 404;
  return withInventory(booking.cruiseId, ownerId, async (cruise, prior, lock) => {
    if (booking.status !== 'confirmed') return 409;
    return release(booking, cruise, prior, lock, reason);
  });
}

// Archive first to stop sales. Retry unfinished cancellations after a restart.
// The status filter preserves previous cancellations and acknowledged notices.
async function finishCancellation(cruise) {
  const filter = { cruiseId: cruise._id, status: { $in:['requested','confirmed'] } };
  const changes = cancellation(cruise, cruise.archiveReason, 'sailing', cruise.archivedByRole, cruise.archivedAt);
  await Booking.updateMany({ ...filter, paymentStatus:'demo_paid' },
    { $set: { ...changes, paymentStatus:'demo_refunded' } });
  await Booking.updateMany(filter, { $set: changes });
  await Cruise.updateOne({ _id:cruise._id, cancellationPending:true },
    { $set:{capacityLeft:cruise.totalCapacity}, $unset:{cancellationPending:1} });
}

async function retryCancellations() {
  const pending = await Cruise.find({status:'archived', cancellationPending:true}).select('+archiveReason');
  for (const cruise of pending) await finishCancellation(cruise);
}

async function archiveSailing(id, actor, reason) {
  const ownerId = actor.role === 'admin' ? null : actor._id;
  return withInventory(id, ownerId, async (cruise, prior, lock) => {
    if (cruise.status !== 'active') return 409;
    const now = new Date();
    const upcoming = cruise.departureDate > now;
    const archived = await Cruise.findOneAndUpdate({ ...lock, status:'active' }, { $set:{
      status:'archived', archivedAt:now, archiveReason:reason.trim(),
      archivedByRole:actor.role, cancellationPending:upcoming
    } }, { returnDocument:'after', runValidators:true }).select('+archiveReason');
    if (!archived) return 409;
    if (upcoming) await finishCancellation(archived);
    return 303;
  });
}

module.exports = { customerRefund, cancelByCustomer, archiveSailing, retryCancellations, loadAvailability, fits, allocate, deleteBooking, setCapacity, reserve, withdraw, expireHolds };
