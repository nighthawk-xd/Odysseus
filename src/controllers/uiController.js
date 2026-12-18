const { Cruise, Review } = require('../models');

/**
 * Render Home Page with Luxury Hero Banner, Curated Voyages, and Testimonials
 */
exports.renderHome = async (req, res) => {
  try {
    const featuredCruises = await Cruise.find({ status: 'active' })
      .sort({ featured: -1, rating: -1 })
      .limit(6);

    const reviews = await Review.find().sort({ rating: -1, helpfulVotes: -1 }).limit(3);
    const destinations = await Cruise.distinct('destination', { status: 'active' });
    const cruiseLines = await Cruise.distinct('cruiseLine', { status: 'active' });

    res.render('home', {
      title: 'Odysseus Luxury Marine | Premier Ocean Voyages & World Expeditions',
      featuredCruises,
      reviews,
      destinations,
      cruiseLines,
      user: req.user,
    });
  } catch (error) {
    console.error('Home page error:', error);
    res.status(500).render('error', {
      title: 'Welcome to Odysseus',
      message: 'Experience the world in unmatched nautical luxury.',
      error,
    });
  }
};
