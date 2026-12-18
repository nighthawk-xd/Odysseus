const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');

// Authentication views & actions
router.get('/login', authController.renderLogin);
router.post('/login', authController.login);

router.get('/register', authController.renderRegister);
router.post('/register', authController.register);

router.post('/logout', authController.logout);

module.exports = router;
