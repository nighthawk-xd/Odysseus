const { Cruise } = require('../models');

const pages = {
  privacy: ['Privacy policy','Learn how Odysseus handles account, quote and booking information and your analytics choice.', '/privacy'],
  'thank-you': ['Thank you','Your submission was received. Review what happens next.'],
  home: ['Cruise holidays', 'Explore ocean voyages, compare cabin styles and find a cruise that suits your plans.', '/'],
  cruises: ['Cruise finder', 'Filter voyages by destination, cruise line and duration to find your next sailing.', '/cruises'],
  login: ['Sign in', 'Sign in to manage your trips and account.'],
  register: ['Create an account', 'Create an Odysseus account to organise your cruise bookings.'],
  quote: ['Build a cruise quote', 'Choose a cabin, add passengers and estimate the cost of your voyage.'],
  'quote-display': ['Your cruise quote', 'Review passenger fares, optional services and the estimated total.'],
  'checkout-paused': ['Checkout unavailable', 'Online reservations are currently closed. Browse voyages and compare quotes.'],
  checkout: ['Booking checkout', 'Check the availability of online reservations for your selected quote.'],
  confirmation: ['Booking confirmation', 'Review the details of your confirmed reservation.'],
  'dashboard/customer': ['My trips', 'View your reservations and manage upcoming voyages.'],
  'dashboard/owner': ['Fleet dashboard', 'Manage your cruise listings and review fleet reservations.'],
  'dashboard/admin': ['Administration', 'Manage platform accounts, cruise listings and promotional offers.'],
};

function origin() {
  if (!process.env.SITE_URL && process.env.NODE_ENV === 'production') throw Error('Set SITE_URL to the public HTTPS origin.');
  const url = new URL(process.env.SITE_URL || 'http://localhost:' + (process.env.PORT || 3000));
  if (process.env.NODE_ENV === 'production' && url.protocol !== 'https:') throw Error('SITE_URL requires HTTPS.');
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw Error('SITE_URL must be an origin without credentials, path, query or fragment.');
  }
  return url.origin;
}

function metadata(view, data, status, path) {
  let entry = pages[view];
  if (view === 'cruise-detail') {
    const c = data.cruise;
    entry = [c.title, `Explore the ${c.nights}-night voyage to ${c.destination} aboard ${c.ship}. See the itinerary, cabins and fares.`, '/cruises/' + c._id];
  }
  if (!entry) entry = status === 404 ? ['Page not found', 'Find your way back to the cruise catalog or the Odysseus homepage.'] : ['Request unavailable', 'Return to Odysseus to browse voyages or try your request again.'];
  if (view === 'quote' && data.cruise) entry = ['Quote for ' + data.cruise.title, 'Choose a cabin and calculate passenger fares for ' + data.cruise.title + '.'];
  const base = origin();
  const publicPath = entry[2];
  let image = base + '/images/odysseus-share.png';
  let imageAlt = 'Odysseus cruise ship at sea';
  if (view === 'cruise-detail' && data.cruise.imageDescriptions?.[0] && /^https:\/\//i.test(data.cruise.images?.[0] || '')) {
    image = data.cruise.images[0];
    imageAlt = data.cruise.imageDescriptions[0];
  }
  return { title: entry[0] + ' | Odysseus', description: entry[1], index: Boolean(publicPath),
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

