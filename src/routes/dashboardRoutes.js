const express = require('express');
const router = express.Router();
const dashboardController = require('../controllers/dashboardController');
const { requireAuth, requireRole } = require('../middleware/auth');

// Customer Portal
router.get('/customer', requireAuth, requireRole('customer', 'admin', 'owner'), dashboardController.renderCustomerDashboard);

// Cruise Owner / Fleet Portal
router.get('/owner', requireAuth, requireRole('owner', 'admin'), dashboardController.renderOwnerDashboard);

router.post('/owner/capacity', requireAuth, requireRole('owner'), dashboardController.setCapacity);
router.post('/owner/decision', requireAuth, requireRole('owner'), dashboardController.decideBooking);

// Platform Admin Portal
router.get('/admin', requireAuth, requireRole('admin'), dashboardController.renderAdminDashboard);
router.post('/admin/promo', requireAuth, requireRole('admin'), dashboardController.createPromoCode);
router.post('/admin/user-role', requireAuth, requireRole('admin'), dashboardController.updateUserRole);

module.exports = router;
