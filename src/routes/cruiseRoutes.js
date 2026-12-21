const express = require('express');
const router = express.Router();
const cruiseController = require('../controllers/cruiseController');
const { accountWrite, requireAuth, requireRole } = require('../middleware/auth');

// Public catalog
router.get('/', cruiseController.getAllCruises);
router.get('/:id', cruiseController.getCruiseDetail);

const reviews = require('../services/reviews');
router.post('/reviews', requireAuth, requireRole('customer'), accountWrite(reviews.submit));
router.post('/reviews/remove', requireAuth, requireRole('customer'), accountWrite(reviews.remove));

// Only owners publish. Administrators can archive listings for moderation.
router.post('/create', requireAuth, requireRole('owner'), accountWrite(cruiseController.createCruise));
router.post('/delete/:id', requireAuth, requireRole('owner', 'admin'), cruiseController.deleteCruise);

module.exports = router;
