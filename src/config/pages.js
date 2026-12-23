const {siteURL,preview} = require('./hosting');
const { Cruise } = require('../models');

const pages = {
  'forgot-password': ['Staff password recovery','Request a password reset email for an admin or owner account.'],
  profile: ['My profile','Update the name and phone number on your account.'],
  password: ['Change password','Choose a new password and sign out on all devices.'],
  sessions: ['Sign-in sessions','Check your active sessions and sign out on other devices.'],
  delete: ['Delete account','Review what happens to your bookings and personal details before deleting your account.'],
  privacy: ['Privacy policy','Learn how Odysseus handles account, quote and booking information and your analytics choice.', '/privacy'],
  'thank-you': ['Thank you','Your submission was received. Review what happens next.'],
  home: ['Cruise holidays', 'Search cruises by destination, port or ship. Compare cabin prices and check how many seats are left.', '/'],
  cruises: ['Cruise finder', 'Filter cruises by destination, length and budget, then compare departure dates and fares.', '/cruises'],
  'reset-password': ['Reset your password','Use your private recovery link to choose a new password.'],
  login: ['Sign in', 'Sign in to manage your trips and account.'],
  register: ['Create an account', 'Create an Odysseus account to organise your cruise bookings.'],
  quote: ['Build a cruise quote', 'Choose a cabin, add passengers and estimate the cost of your voyage.'],
  payment: ['Choose payment method', 'Review your fare and select a demo payment method.'],
  wallet: ['My wallet', 'Add demo funds and view your wallet activity.'],
  'verify-payment': ['Verify payment', 'Confirm your simulated payment with a one-time code.'],
  'quote-display': ['Your cruise quote', 'Review passenger fares, optional services and the estimated total.'],
  confirmation: ['Reservation details', 'View your cruise ticket, cabin number and seat assignments.'],
  'dashboard/customer': ['My trips', 'View your cruise bookings, find your cabin number and print your tickets.'],
  'dashboard/owner': ['Fleet dashboard', 'View confirmed bookings and set passenger limits for each sailing.'],
  'dashboard/admin': ['Administration', 'Manage platform accounts, cruise listings and promotional offers.'],
};

function origin() {
  if (!siteURL() && process.env.NODE_ENV === 'production') throw Error('Set SITE_URL to the public HTTPS origin.');
  let url;
  try { url = new URL(siteURL() || 'http://localhost:' + (process.env.PORT || 3000)); }
  catch { throw Error('Invalid SITE_URL.'); }
  if (process.env.NODE_ENV === 'production' && url.protocol !== 'https:') throw Error('SITE_URL requires HTTPS.');
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw Error('SITE_URL must be an origin without credentials, path, query or fragment.');
  }
  return url.origin;
}

function metadata(view, data, status, path) {
  let entry = pages[view === 'account' ? data.section : view];
  if (view === 'cruise-detail') {
    const c = data.cruise;
    entry = [c.title, `See the itinerary, cabins and fares for ${c.nights} nights on ${c.ship}, departing from ${c.departurePort}.`, '/cruises/' + c._id];
  }
  if (!entry) entry = status === 404 ? ['Page not found', 'Find your way back to the cruise catalog or the Odysseus homepage.'] : ['Request unavailable', 'Browse cruises or try your request again.'];
  if (view === 'quote' && data.cruise) entry = ['Quote for ' + data.cruise.title, 'Choose a cabin and calculate passenger fares for ' + data.cruise.title + '.'];
  const base = origin();
  const publicPath = entry[2];
  let image = base + '/images/odysseus-share.png';
  let imageAlt = 'Odysseus cruise ship at sea';
  if (view === 'cruise-detail' && data.photos?.length) {
    image = new URL(data.photos[0].src, base).href;
    imageAlt = data.photos[0].alt;
  }
  return { title: entry[0] + ' | Odysseus', description: entry[1], index: !preview && Boolean(publicPath),
    url: base + (publicPath || path),
    image, imageAlt, defaultImage: image === base + '/images/odysseus-share.png' };
}

function mountDiscovery(app) {
  app.get('/robots.txt', (req, res) => res.type('text').send('User-agent: *\nAllow: /\nSitemap: ' + origin() + '/sitemap.xml\n'));
  app.get('/sitemap.xml', async (req, res, next) => {
    try {
      const voyages = await Cruise.find({ status: 'active' }).select('_id').lean();
      const paths = Object.values(pages).map(entry => entry[2]).filter(Boolean);
      for (const voyage of voyages) paths.push('/cruises/' + voyage._id);
      res.type('application/xml').send('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
        paths.map(path => '<url><loc>' + origin() + path + '</loc></url>').join('') + '</urlset>');
    } catch (error) { next(error); }
  });
}

module.exports = { metadata, mountDiscovery, origin };

