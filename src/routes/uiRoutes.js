const express = require('express');
const router = express.Router();
const uiController = require('../controllers/uiController');

// Home Landing Page
router.get('/', uiController.renderHome);

module.exports = router;
