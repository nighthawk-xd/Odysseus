const express = require('express');
const router = express.Router();
const { accountWrite, requireAuth } = require('../middleware/auth');
const authController = require('../controllers/authController');

const account = require('../controllers/accountController');

router.post('/account/notices/read', requireAuth, account.readNotices);
router.get('/account', requireAuth, account.show('profile'));
router.post('/account', requireAuth, account.profile);
router.get('/account/password', requireAuth, account.show('password'));
router.get('/account/sessions', requireAuth, account.show('sessions'));
router.post('/account/sessions', requireAuth, account.signOutOthers);
router.get('/account/delete', requireAuth, account.show('delete'));
router.post('/account/delete', requireAuth, accountWrite(account.remove));

// Authentication views & actions
router.get('/login', authController.renderLogin);
router.post('/login', authController.login);

router.get('/register', authController.renderRegister);
router.post('/register', authController.register);

router.post('/auth/refresh', authController.refresh);
router.post('/account/password', requireAuth, accountWrite(authController.changePassword));
router.post('/logout', authController.logout);

module.exports = router;
