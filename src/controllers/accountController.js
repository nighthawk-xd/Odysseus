const { User, Booking, Cruise, Review, Quote } = require('../models');
const DemoPayment = require('../models/DemoPayment');
const Session = require('../models/Session');
const sessions = require('../services/sessions');

async function deletionBlock(user) {
  if (user.role === 'admin' && !await User.exists({
    role: 'admin', _id: { $ne: user._id },
    $or: [{accountBusyUntil:null}, {accountBusyUntil:{$lte:new Date()}}]
  })) {
    return 'Assign another administrator before deleting this account.';
  }
  const fleet = await Cruise.find({ ownerId: user._id }).select('_id status').lean();
  if (fleet.some(c => c.status === 'active')) {
    return 'Archive your active sailings in My fleet before deleting this account.';
  }
  const bookings = await Booking.find({
    $or: [{userId: user._id}, {cruiseId: {$in: fleet.map(c => c._id)}}],
    status: { $in: ['requested', 'confirmed'] }
  }).select('cruiseId').populate('cruiseId', 'returnDate departureDate nights');
  for (const {cruiseId: cruise} of bookings) {
    const end = cruise?.returnDate || (cruise && new Date(+cruise.departureDate + cruise.nights * 86400000));
    if (!end || end > new Date()) {
      return 'You have an upcoming or ongoing trip as a traveler or operator. Wait until it ends or resolve the booking first.';
    }
  }
  return null;
}

async function render(req, res, section, error = null, status = 200) {
  const count = section === 'sessions' ? await Session.countDocuments({
    userId: req.user._id, authVersion: req.user.authVersion, expiresAt: { $gt: new Date() }
  }) : 0;
  const blocked = section === 'delete' ? await deletionBlock(req.user) : null;
  const success = section === 'profile' && req.query.saved === '1' ? 'Profile saved.'
    : section === 'sessions' && req.query.saved === '1' ? 'Other sessions signed out.' : null;
  return res.status(status).render('account', { section, count, blocked, error, success });
}

exports.show = section => (req, res, next) => render(req, res, section).catch(next);

exports.profile = async (req, res, next) => {
  try {
    const values = { name: req.body.name.trim(), phone: req.body.phone?.trim() || '' };
    const update = await User.updateOne({ _id: req.user._id }, { $set: values }, { runValidators: true });
    if (!update.matchedCount) return res.sendStatus(401);
    res.redirect(303, '/account?saved=1');
  } catch (error) { next(error); }
};

exports.signOutOthers = async (req, res, next) => {
  try {
    const current = req.user.$locals.sessionId;
    if (!current) return res.sendStatus(401);
    await Session.deleteMany({ userId: req.user._id, _id: { $ne: current } });
    res.redirect(303, '/account/sessions?saved=1');
  } catch (error) { next(error); }
};

exports.remove = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select('+password');
    if (!user || user.authVersion !== req.user.authVersion || !await user.comparePassword(req.body.currentPassword)) {
      return await render(req, res, 'delete', 'Check your current password.', 403);
    }
    if (await deletionBlock(user)) return await render(req, res, 'delete', null, 409);

    const userId = user._id;
    await Promise.all([
      DemoPayment.deleteMany({ userId }),
      Session.deleteMany({ userId }), Quote.deleteMany({ userId }), Review.deleteMany({ userId }),
      Cruise.updateMany({ ownerId: userId, status: 'archived' }, { $unset: { ownerId: 1 } }),
      Booking.updateMany({ userId }, {
        $unset: { userId: 1, specialRequests: 1, paymentDetails: 1, cancellationUnread: 1, cancellationReason: 1 },
        $set: {
          customerDetails: {firstName:'Deleted account',email:'Removed'},
          'passengers.$[].name': 'Guest', 'passengers.$[].passportNumber': '',
          'passengers.$[].nationality': '', 'passengers.$[].title': '', 'passengers.$[].age': 0
        }
      })
    ]);
    const deleted = await User.deleteOne({ _id: userId, password: user.password, role: user.role });
    if (!deleted.deletedCount) return res.sendStatus(409);
    sessions.clear(res);
    return res.redirect(303, '/login?success=Account+deleted.');
  } catch (error) { next(error); }
};

exports.readNotices = async (req, res, next) => {
  try {
    const references = [req.body.references].flat();
    await Booking.updateMany({
      userId:req.user._id, bookingRef:{ $in:references }, cancellationUnread:true
    }, { $unset:{cancellationUnread:1} });
    res.sendStatus(204);
  } catch (error) { next(error); }
};
