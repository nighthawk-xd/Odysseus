const bcrypt = require('bcryptjs');
const blockedDemo = require('../config/demo');
const { submitted } = require('../routes/receipts');
const User = require('../models/User');
const sessions = require('../services/sessions');

/**
 * Render Login Page
 */
exports.renderLogin = (req, res) => {
  if (req.user) {
    if (req.user.role === 'admin') return res.redirect('/dashboard/admin');
    if (req.user.role === 'owner') return res.redirect('/dashboard/owner');
    return res.redirect('/dashboard/customer');
  }

  res.render('login', {
    title: 'Sign In | Odysseus Luxury Marine',
    redirectUrl: req.query.redirect || '',
    error: null,
    success: ['Signed out.', 'Password changed. Sign in again.', 'Account deleted.'].includes(req.query.success) ? req.query.success : null,
  });
};

/**
 * Render Register Page
 */
exports.renderRegister = (req, res) => {
  if (req.user) {
    return res.redirect('/');
  }

  res.render('register', {
    title: 'Create an Account | Odysseus Luxury Marine',
    error: null,
  });
};

/**
 * Handle Login
 */
exports.login = async (req, res) => {
  try {
    const { email, password, redirectUrl } = req.body;

    if (!email || !password) {
      return res.render('login', {
        title: 'Sign In | Odysseus Luxury Marine',
        redirectUrl,
        error: 'Please provide both email address and password.',
      });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password');
    if (!user || blockedDemo(email)) {
      await bcrypt.hash(password, 12);
      return res.render('login', {
        title: 'Sign In | Odysseus Luxury Marine',
        redirectUrl,
        error: 'Invalid email or password.',
      });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.render('login', {
        title: 'Sign In | Odysseus Luxury Marine',
        redirectUrl,
        error: 'Invalid email or password.',
      });
    }

    if (bcrypt.getRounds(user.password) < 12) {
      const upgraded = await bcrypt.hash(password, 12);
      await User.updateOne({_id:user._id, password:user.password}, {$set:{password:upgraded}});
    }
    await sessions.start(user, req, res);

    if (user.role === 'customer' && redirectUrl) {
      return res.redirect(redirectUrl);
    }

    if (user.role === 'admin') return res.redirect('/dashboard/admin');
    if (user.role === 'owner') return res.redirect('/dashboard/owner');
    return res.redirect('/dashboard/customer');
  } catch (error) {
    console.error('Login error:', error.name);
    res.render('login', {
      title: 'Sign In | Odysseus Luxury Marine',
      redirectUrl: req.body.redirectUrl,
      error: 'An unexpected error occurred during login. Please try again.',
    });
  }
};

/**
 * Handle Register
 */
exports.register = async (req, res) => {
  try {
    const { name, email, password, confirmPassword, phone } = req.body;

    if (!name || !email || !password) {
      return res.render('register', {
        title: 'Create an Account | Odysseus Luxury Marine',
        error: 'Please fill in all required fields.',
      });
    }

    if (password !== confirmPassword) {
      return res.render('register', {
        title: 'Create an Account | Odysseus Luxury Marine',
        error: 'Passwords do not match.',
      });
    }

    const existingUser = await User.findOne({ email: email.toLowerCase().trim() });
    if (existingUser || blockedDemo(email)) {
      return res.render('register', {
        title: 'Create an Account | Odysseus Luxury Marine',
        error: 'An account with this email address already exists. Please sign in.',
      });
    }

    const newUser = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password,
      role: 'customer',
      phone: phone || '',
    });

    await sessions.start(newUser, req, res);
    if (req.body.redirectUrl) return res.redirect(303,req.body.redirectUrl);

    return submitted(res,'register');
  } catch (error) {
    console.error('Registration error:', error.name);
    res.render('register', {
      title: 'Create an Account | Odysseus Luxury Marine',
      error: 'Registration failed. Please try again.',
    });
  }
};

exports.logout = async (req, res, next) => {
  try {
    await sessions.revoke(req, res);
    res.redirect(303, '/login?success=Signed+out.');
  } catch (error) { next(error); }
};

exports.refresh = async (req, res, next) => {
  try {
    const user = await sessions.rotate(req.cookies.refresh_token, res);
    if (user) return res.sendStatus(204);
    sessions.clear(res);
    return res.sendStatus(401);
  } catch (error) { next(error); }
};

exports.changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id).select('+password');
    if (!user || user.authVersion !== req.user.authVersion || !await user.comparePassword(currentPassword)) {
      return res.status(403).render('error', {
        title: 'Password unchanged', message: 'Check your current password and try again.'
      });
    }
    if (await user.comparePassword(newPassword)) {
      return res.status(400).render('error', {
        title: 'Password unchanged', message: 'Choose a different password.'
      });
    }
    user.password = newPassword;
    await user.save();
    sessions.clear(res);
    return res.redirect(303, '/login?success=Password+changed.+Sign+in+again.');
  } catch (error) { next(error); }
};
