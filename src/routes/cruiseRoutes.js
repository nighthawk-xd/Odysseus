const express = require('express');
const router = express.Router();
const cruiseController = require('../controllers/cruiseController');
const { accountWrite, requireAuth, requireRole } = require('../middleware/auth');

// Public catalog
router.get('/', cruiseController.getAllCruises);
router.get('/:id', cruiseController.getCruiseDetail);

// Owner / Admin Cruise Management
router.post('/create', requireAuth, requireRole('owner', 'admin'), accountWrite(cruiseController.createCruise));
router.post('/delete/:id', requireAuth, requireRole('owner', 'admin'), cruiseController.deleteCruise);

module.exports = router;
