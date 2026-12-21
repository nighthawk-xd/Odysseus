const inventory = require('../services/inventory');
const { submitted } = require('../routes/receipts');
const { Cruise, Booking, User, PromoCode } = require('../models');

/**
 * Customer Dashboard
 */
exports.renderCustomerDashboard = async (req, res) => {
  try {
    const bookings = await Booking.find({ userId: req.user._id })
      .populate('cruiseId')
      .sort({ createdAt: -1 });

    const now = Date.now();
    const trips = bookings.map(booking => {
      const cruise = booking.cruiseId;
      const start = cruise?.departureDate;
      const end = cruise && (cruise.returnDate || new Date(+start + cruise.nights * 86400000));
      let group = 'Past';
      if (booking.status === 'cancelled') group = 'Cancelled';
      else if (booking.status === 'requested') group = 'Requests';
      else if (booking.status === 'confirmed' && start > now) group = 'Upcoming';
      else if (booking.status === 'confirmed' && end > now) group = 'Underway';
      return { booking, cruise, group, start, end, refund:inventory.customerRefund(booking, cruise) };
    });
    const groups = ['Underway', 'Upcoming', 'Requests', 'Past', 'Cancelled'];
    trips.sort((a, b) => groups.indexOf(a.group) - groups.indexOf(b.group) ||
      (a.group === 'Upcoming' ? a.start - b.start : b.start - a.start));

    res.render('dashboard/customer', {
      title: 'My trips',
      user: req.user,
      trips, groups,
      nextTrip: trips.find(t => t.group === 'Upcoming'),
      success: null,
      error: null,
    });
  } catch (error) {
    console.error('Customer dashboard error:', error.name);
    res.status(500).render('error', { title: 'Error', message: 'Could not load customer portal.', error });
  }
};

/**
 * Owner Dashboard (Cruise Operator / Vendor)
 */
exports.renderOwnerDashboard = async (req, res) => {
  try {
    // Cruises owned by this user
    const ownerCruises = await Cruise.find({ ownerId: req.user._id }).sort({ createdAt: -1 });
    await inventory.loadAvailability(ownerCruises);
    const cruiseIds = ownerCruises.map(c => c._id);

    // Bookings for owner's cruises
    const bookings = await Booking.find({ cruiseId: { $in: cruiseIds } })
      .populate('cruiseId')
      .sort({ createdAt: -1 });

    res.render('dashboard/owner', {
      title: 'Fleet Command Center | Cruise Owner Portal',
      user: req.user,
      cruises: ownerCruises.filter(c => c.status === 'active'),
      bookings,
      success: null,
      error: null,
    });
  } catch (error) {
    console.error('Owner dashboard error:', error.name);
    res.status(500).render('error', { title: 'Error', message: 'Could not load fleet portal.', error });
  }
};

/**
 * Admin Dashboard (Superadmin Command Center)
 */
exports.renderAdminDashboard = async (req, res) => {
  try {
    const [allCruises, allBookings, allUsers, allPromos] = await Promise.all([
      Cruise.find().populate('ownerId', 'name companyName email').sort({ createdAt: -1 }),
      Booking.find().populate('cruiseId').populate('userId', 'name email').sort({ createdAt: -1 }),
      User.find().sort({ createdAt: -1 }),
      PromoCode.find().sort({ createdAt: -1 }),
    ]);

    await inventory.loadAvailability(allCruises);
    const totalGMV = allBookings
      .filter(b => b.status === 'confirmed')
      .reduce((sum, b) => sum + (b.pricingBreakdown?.grandTotal || 0), 0);

    const activeCruises = allCruises.filter(c => c.status === 'active').length;
    const confirmedBookings = allBookings.filter(b => b.status === 'confirmed').length;

    res.render('dashboard/admin', {
      title: 'Global Platform Command | Administrator Portal',
      user: req.user,
      cruises: allCruises,
      bookings: allBookings,
      users: allUsers,
      promos: allPromos,
      stats: {
        totalGMV: totalGMV.toFixed(2),
        confirmedBookings,
        activeCruises,
        totalUsers: allUsers.length,
        ownersCount: allUsers.filter(u => u.role === 'owner').length,
        customersCount: allUsers.filter(u => u.role === 'customer').length,
      },
      success: null,
      error: null,
    });
  } catch (error) {
    console.error('Admin dashboard error:', error.name);
    res.status(500).render('error', { title: 'Error', message: 'Could not load admin portal.', error });
  }
};

/**
 * Admin: Create Promo Code
 */
exports.createPromoCode = async (req, res) => {
  try {
    const { code, discountType, discountValue, expirationDate, maxUses, minSpend, description } = req.body;

    await PromoCode.create({
      code: code.trim().toUpperCase(),
      discountType,
      discountValue: Number(discountValue),
      expirationDate: new Date(expirationDate),
      maxUses: Number(maxUses) || 100,
      minSpend: Number(minSpend) || 0,
      description,
      isActive: true,
    });

    submitted(res,'promo');
  } catch (error) {
    console.error('Create promo error:', error.name);
    res.status(500).send('The change could not be saved.');
  }
};

/**
 * Admin: Update User Role
 */
exports.updateUserRole = async (req, res) => {
  try {
    const { userId, role } = req.body;
    const admin = await User.findOne({_id:req.user._id, role:'admin', authVersion:req.user.authVersion}).select('+password');
    if (!admin || admin._id.equals(userId) || !await admin.comparePassword(req.body.currentPassword)) return res.sendStatus(403);
    const updated = await User.findOneAndUpdate({_id:userId, role:{$ne:role}, $or:[{accountBusyUntil:null},{accountBusyUntil:{$lte:new Date()}}]},
      {$set:{role}, $unset:{resetHash:1,resetExpiresAt:1}, $inc:{authVersion:1, __v:1}}, {returnDocument:'after', runValidators:true});
    if (!updated) return res.sendStatus(409);
    await require('../models/Session').deleteMany({userId,authVersion:{$lt:updated.authVersion}});
    submitted(res,'role');
  } catch (error) {
    console.error('Update role error:', error.name);
    res.status(500).send('The change could not be saved.');
  }
};

exports.deleteBooking = async (req, res, next) => {
  try {
    const { bookingRef } = req.body;
    const status = await inventory.deleteBooking(bookingRef, req.user._id, req.body.reason);
    if (status === 303) return res.redirect(303, '/dashboard/owner#' + bookingRef);
    if (status !== 409) return res.sendStatus(status);
    return res.status(409).render('error', {
        title: 'Could not delete booking',
        message: 'Refresh My fleet and check the booking status. Only confirmed bookings with a demo payment or no payment can be deleted.'
      });
  } catch (error) { next(error); }
};

exports.setCapacity = async (req, res, next) => {
  try {
    const { cruiseId, totalCapacity } = req.body;
    const status = await inventory.setCapacity(cruiseId, req.user._id, Number(totalCapacity));
    if (status === 303) return res.redirect(303, '/dashboard/owner#capacity-' + cruiseId);
    if (status !== 409) return res.sendStatus(status);
    return res.status(409).render('error', {
      title: 'Capacity could not be saved',
      message: 'Refresh the fleet dashboard. Capacity must cover confirmed guests and fit the remaining cabins on an active sailing.'
    });
  } catch (error) { next(error); }
};
