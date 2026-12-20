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

    const upcomingBookings = bookings.filter(b => ['confirmed','requested'].includes(b.status));
    const pastBookings = bookings.filter(b => !['confirmed','requested'].includes(b.status));


    res.render('dashboard/customer', {
      title: 'Customer Dashboard | My Voyages',
      user: req.user,
      upcomingBookings,
      pastBookings,
      success: req.query.success || null,
      error: req.query.error || null,
    });
  } catch (error) {
    console.error('Customer dashboard error:', error);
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
      fleet: new Map(ownerCruises.map(c => [String(c._id), c])),
      fits: inventory.fits,
      bookings,
      success: req.query.success || null,
      error: req.query.error || null,
    });
  } catch (error) {
    console.error('Owner dashboard error:', error);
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
      success: req.query.success || null,
      error: req.query.error || null,
    });
  } catch (error) {
    console.error('Admin dashboard error:', error);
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
    console.error('Create promo error:', error);
    res.redirect(`/dashboard/admin?error=${encodeURIComponent(error.message)}`);
  }
};

/**
 * Admin: Update User Role
 */
exports.updateUserRole = async (req, res) => {
  try {
    const { userId, role } = req.body;
    await User.findByIdAndUpdate(userId, { role });
    submitted(res,'role');
  } catch (error) {
    console.error('Update role error:', error);
    res.redirect(`/dashboard/admin?error=${encodeURIComponent(error.message)}`);
  }
};

exports.decideBooking = async (req, res, next) => {
  try {
    const { bookingRef, decision } = req.body;
    const status = await inventory.decide(bookingRef, req.user._id, decision);
    if (status === 303) return res.redirect(303, '/dashboard/owner#' + bookingRef);
    if (status !== 409) return res.sendStatus(status);
    return res.status(409).render('error', decision === 'delete' ? {
        title: 'Could not delete booking',
        message: 'Refresh My fleet and check the booking status. Only confirmed, unpaid bookings can be deleted.'
      } : {
        title: 'Request could not be updated',
        message: 'The request has changed or the sailing no longer has space for this party. Refresh My fleet.'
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
      message: 'Refresh the fleet dashboard. Capacity must cover confirmed guests and active holds and fit the remaining cabins on an active sailing.'
    });
  } catch (error) { next(error); }
};
