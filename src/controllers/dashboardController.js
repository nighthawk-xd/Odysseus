const { Cruise, Booking, User, PromoCode } = require('../models');

/**
 * Customer Dashboard
 */
exports.renderCustomerDashboard = async (req, res) => {
  try {
    const bookings = await Booking.find({ userId: req.user._id })
      .populate('cruiseId')
      .sort({ createdAt: -1 });

    const upcomingBookings = bookings.filter(b => b.status === 'confirmed');
    const pastBookings = bookings.filter(b => b.status !== 'confirmed');

    // Recommended cruises
    const recommendedCruises = await Cruise.find({ status: 'active' }).limit(3);

    res.render('dashboard/customer', {
      title: 'Customer Dashboard | My Voyages',
      user: req.user,
      upcomingBookings,
      pastBookings,
      recommendedCruises,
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
    const cruiseIds = ownerCruises.map(c => c._id);

    // Bookings for owner's cruises
    const bookings = await Booking.find({ cruiseId: { $in: cruiseIds } })
      .populate('cruiseId')
      .populate('userId', 'name email')
      .sort({ createdAt: -1 });

    // Financial KPI calculations
    const totalRevenue = bookings
      .filter(b => b.status === 'confirmed')
      .reduce((sum, b) => sum + (b.pricingBreakdown?.grandTotal || 0), 0);

    const totalPassengersBooked = bookings
      .filter(b => b.status === 'confirmed')
      .reduce((sum, b) => sum + (b.passengers?.length || 0), 0);

    const totalCapacity = ownerCruises.reduce((sum, c) => sum + (c.totalCapacity || 100), 0);
    const capacityRemaining = ownerCruises.reduce((sum, c) => sum + (c.capacityLeft || 0), 0);
    const occupancyRate = totalCapacity > 0 ? Math.round(((totalCapacity - capacityRemaining) / totalCapacity) * 100) : 0;

    res.render('dashboard/owner', {
      title: 'Fleet Command Center | Cruise Owner Portal',
      user: req.user,
      cruises: ownerCruises,
      bookings,
      stats: {
        totalRevenue: totalRevenue.toFixed(2),
        totalBookings: bookings.filter(b => b.status === 'confirmed').length,
        totalPassengers: totalPassengersBooked,
        totalShips: ownerCruises.length,
        occupancyRate,
      },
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

    res.redirect('/dashboard/admin?success=Promo+code+created+successfully!');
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
    res.redirect('/dashboard/admin?success=User+role+updated+successfully!');
  } catch (error) {
    console.error('Update role error:', error);
    res.redirect(`/dashboard/admin?error=${encodeURIComponent(error.message)}`);
  }
};
