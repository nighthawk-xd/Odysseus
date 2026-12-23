const express = require('express');
const router = express.Router();
const { accountWrite, requireAuth, requireRole } = require('../middleware/auth');
const authController = require('../controllers/authController');

const account = require('../controllers/accountController');

router.post('/account/notices/read', requireAuth, requireRole('customer'), account.readNotices);
router.get('/account', requireAuth, account.show('profile'));
router.post('/account', requireAuth, account.profile);
router.get('/account/password', requireAuth, account.show('password'));
router.get('/account/sessions', requireAuth, account.show('sessions'));
router.post('/account/sessions', requireAuth, account.signOutOthers);
router.get('/account/delete', requireAuth, account.show('delete'));
router.post('/account/delete', requireAuth, accountWrite(account.remove));

const recovery = require('../services/recovery');
const recoveryLimit = require('../middleware/security').limiter(5, 'staffRecovery');

function recoveryPage(res, submitted) {
  res.set('Cache-Control', 'no-store');
  res.locals.analyticsId = '';
  const available = recovery.configured();
  res.status(available ? 200 : 503).render('forgot-password', {available, submitted});
}

router.get('/forgot-password', (req,res) => recoveryPage(res, false));
router.post('/forgot-password', recoveryLimit, async (req,res,next) => {
  try {
    if (recovery.configured()) await recovery.requestStaffReset(req.body.email, req.body.recoveryCode);
    recoveryPage(res, true);
  } catch (error) { next(error); }
});

// Never put recovery tokens in the request URL or include third-party scripts.
router.get('/reset-password', (req,res) => {
  res.set('Cache-Control','no-store');
  res.set('Referrer-Policy','no-referrer');
  res.locals.analyticsId = '';
  res.render('reset-password');
});
router.post('/reset-password', async (req,res,next) => {
  try {
    const valid = await require('../services/recovery').consume(req.body.token,req.body.newPassword);
    if (!valid) return res.status(400).render('error', {
      title:'Password unchanged', message:'This reset link is invalid, expired or already used. Request a new link.'
    });
    require('../services/sessions').clear(res);
    return res.redirect(303,'/login?success=Password+changed.+Sign+in+again.');
  } catch (error) { next(error); }
});

// Authentication views & actions
router.get('/login', authController.renderLogin);
router.post('/login', authController.login);

router.get('/register', authController.renderRegister);
router.post('/register', authController.register);

router.post('/auth/refresh', authController.refresh);
router.post('/account/password', requireAuth, accountWrite(authController.changePassword));
router.post('/logout', authController.logout);

module.exports = router;
