const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { JWT_SECRET } = require('../middleware/auth');

function createSendToken(user, res) {
  const token = jwt.sign(
    { id: user._id, email: user.email, role: user.role, name: user.name },
    JWT_SECRET,
    { expiresIn: '7d' }
  );

  const cookieOptions = {
    expires: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
  };

  res.cookie('jwt_token', token, cookieOptions);
  return token;
}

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
    error: req.query.error || null,
    success: req.query.success || null,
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
    error: req.query.error || null,
    role: req.query.role || 'customer',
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

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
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

    createSendToken(user, res);

    if (typeof redirectUrl === 'string' && /^\/(?:dashboard|booking|cruises)(?:\/[a-zA-Z0-9_-]+)*$/.test(redirectUrl)) {
      return res.redirect(redirectUrl);
    }

    if (user.role === 'admin') return res.redirect('/dashboard/admin');
    if (user.role === 'owner') return res.redirect('/dashboard/owner');
    return res.redirect('/dashboard/customer');
  } catch (error) {
    console.error('Login error:', error);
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
    const { name, email, password, confirmPassword, role, companyName, phone } = req.body;

    if (!name || !email || !password) {
      return res.render('register', {
        title: 'Create an Account | Odysseus Luxury Marine',
        error: 'Please fill in all required fields.',
        role: role || 'customer',
      });
    }

    if (password !== confirmPassword) {
      return res.render('register', {
        title: 'Create an Account | Odysseus Luxury Marine',
        error: 'Passwords do not match.',
        role: role || 'customer',
      });
    }

    if (password.length < 6) {
      return res.render('register', {
        title: 'Create an Account | Odysseus Luxury Marine',
        error: 'Password must be at least 6 characters long.',
        role: role || 'customer',
      });
    }

    const existingUser = await User.findOne({ email: email.toLowerCase().trim() });
    if (existingUser) {
      return res.render('register', {
        title: 'Create an Account | Odysseus Luxury Marine',
        error: 'An account with this email address already exists. Please sign in.',
        role: role || 'customer',
      });
    }

    // Allowed self-registration roles
    const safeRole = process.env.NODE_ENV !== 'production' && role === 'owner' ? 'owner' : 'customer';

    const newUser = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password,
      role: safeRole,
      companyName: safeRole === 'owner' ? (companyName || `${name.trim()}'s Fleet`) : '',
      phone: phone || '',
    });

    createSendToken(newUser, res);

    if (newUser.role === 'owner') return res.redirect('/dashboard/owner');
    return res.redirect('/dashboard/customer');
  } catch (error) {
    console.error('Registration error:', error);
    res.render('register', {
      title: 'Create an Account | Odysseus Luxury Marine',
      error: 'Registration failed. Please try again.',
      role: req.body.role || 'customer',
    });
  }
};

/**
 * 1-Click Quick Role Switch (For fast testing & review)
 */
exports.quickRoleLogin = async (req, res) => {
  try {
    const targetRole = req.params.role;
    let user;

    if (targetRole === 'admin') {
      user = await User.findOne({ role: 'admin' });
    } else if (targetRole === 'owner') {
      user = await User.findOne({ role: 'owner' });
    } else {
      user = await User.findOne({ role: 'customer' });
    }

    if (!user) {
      return res.redirect('/login?error=Demo user not found. Please run seed script.');
    }

    createSendToken(user, res);

    if (user.role === 'admin') return res.redirect('/dashboard/admin');
    if (user.role === 'owner') return res.redirect('/dashboard/owner');
    return res.redirect('/dashboard/customer');
  } catch (error) {
    console.error('Quick login error:', error);
    res.redirect('/login');
  }
};

/**
 * Handle Logout
 */
exports.logout = (req, res) => {
  res.clearCookie('jwt_token');
  res.redirect('/login?success=You have been successfully signed out.');
};
