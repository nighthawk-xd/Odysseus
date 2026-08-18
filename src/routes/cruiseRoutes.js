const express = require('express');
const router = express.Router();
const { getAllCruises } = require('../controllers/cruiseController');

router.get('/', getAllCruises);

module.exports = router;
