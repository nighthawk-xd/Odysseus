const gallery = require('../services/gallery');
const inventory = require('../services/inventory');
const { submitted } = require('../routes/receipts');
const { Cruise } = require('../models');

/**
 * Get all cruises with multi-parameter filtering, search, and sorting
 */
function literalSearch(value) {
  return String(value).slice(0, 100).replace(/[.*+?^$\{\}()|[\]\\]/g, '\\$&');
}

exports.getAllCruises = async (req, res) => {
  try {
    const {
      destination,
      cruiseLine,
      minPrice,
      maxPrice,
      duration,
      search,
      sort = 'recommended',
    } = req.query;

    const filter = { status: 'active' };

    if (destination && destination !== 'all') {
      filter.destination = new RegExp(`^${literalSearch(destination)}$`, 'i');
    }

    if (cruiseLine && cruiseLine !== 'all') {
      filter.cruiseLine = new RegExp(`^${literalSearch(cruiseLine)}$`, 'i');
    }

    if (minPrice || maxPrice) {
      filter.basePrice = {};
      if (minPrice) filter.basePrice.$gte = Number(minPrice);
      if (maxPrice) filter.basePrice.$lte = Number(maxPrice);
    }

    if (duration) {
      if (duration === 'short') filter.nights = { $lte: 5 };
      else if (duration === 'medium') filter.nights = { $gte: 6, $lte: 9 };
      else if (duration === 'long') filter.nights = { $gte: 10 };
    }

    if (search && search.trim()) {
      const q = literalSearch(search.trim());
      filter.$or = [
        { title: new RegExp(q, 'i') },
        { destination: new RegExp(q, 'i') },
        { ship: new RegExp(q, 'i') },
        { cruiseLine: new RegExp(q, 'i') },
        { departurePort: new RegExp(q, 'i') },
      ];
    }

    let sortOption = { featured: -1, createdAt: -1 };
    if (sort === 'price-asc') sortOption = { basePrice: 1 };
    else if (sort === 'price-desc') sortOption = { basePrice: -1 };
    else if (sort === 'duration-asc') sortOption = { nights: 1 };
    else if (sort === 'duration-desc') sortOption = { nights: -1 };

    const cruises = await Cruise.find(filter).sort(sortOption).populate('ownerId', 'name companyName');

    await inventory.loadAvailability(cruises);
    const reviews = require('../services/reviews');
    await reviews.summaries(cruises);
    reviews.sortByRating(cruises,sort);
    // Distinct lists for filter dropdowns
    const destinations = await Cruise.distinct('destination', { status: 'active' });
    const cruiseLines = await Cruise.distinct('cruiseLine', { status: 'active' });

    res.render('cruises', {
      title: 'Luxury Voyages & Expeditions | Odysseus Marine',
      cruises,
      destinations,
      cruiseLines,
      query: req.query,
      totalCount: cruises.length,
    });
  } catch (error) {
    console.error('Error fetching cruises:', error.name);
    res.status(500).render('error', {
      title: 'Server Error',
      message: 'Could not load cruise voyages. Please try again later.',
      error,
    });
  }
};

/**
 * Get Single Cruise Detail View
 */
exports.getCruiseDetail = async (req, res) => {
  try {
    const cruise = /^[a-f\d]{24}$/i.test(req.params.id) && await Cruise.findOne({ _id: req.params.id, status: 'active' }).populate('ownerId', 'name companyName avatar');
    if (!cruise) {
      return res.status(404).render('error', {
        title: 'Cruise Not Found',
        message: 'The requested cruise voyage does not exist or has been archived.',
        error: { status: 404 },
      });
    }


    await inventory.loadAvailability([cruise]);
    const reviews = require('../services/reviews');
    const page = /^[1-9]\d{0,3}$/.test(req.query.reviews) ? Number(req.query.reviews) : 1;
    await reviews.summaries([cruise]);
    res.render('cruise-detail', {
      reviews:await reviews.forListing(cruise,req.user,page),
      photos: gallery(cruise),
      title: `${cruise.title} | Odysseus Luxury Marine`,
      cruise,
    });
  } catch (error) {
    console.error('Error loading cruise detail:', error.name);
    res.status(500).render('error', {
      title: 'Server Error',
      message: 'Could not load cruise details.',
      error,
    });
  }
};

/**
 * Owner: Create a New Cruise
 */
exports.createCruise = async (req, res) => {
  try {
    const {
      title,
      cruiseLine,
      ship,
      destination,
      departurePort,
      arrivalPort,
      departureDate,
      nights,
      basePrice,
      totalCapacity,
      overview,
      imageUrl,
      imageDescription,
    } = req.body;

    const depDate = new Date(departureDate);
    const retDate = new Date(depDate);
    retDate.setDate(retDate.getDate() + Number(nights));

    const standardCabinTypes = [
      {
        id: 'interior',
        name: 'Deluxe Interior Stateroom',
        description: 'Cozy, modern retreat with ambient lighting and plush queen-size bedding.',
        priceMultiplier: 1.0,
        capacity: Math.round(Number(totalCapacity) * 0.4),
        image: '/images/cabins/interior.jpg',
        badge: 'Value',
      },
      {
        id: 'oceanview',
        name: 'Panoramic Ocean View Stateroom',
        description: 'Spacious stateroom with expansive picture windows overlooking the horizon.',
        priceMultiplier: 1.3,
        capacity: Math.round(Number(totalCapacity) * 0.3),
        image: '/images/cabins/oceanview.jpg',
        badge: 'Popular',
      },
      {
        id: 'balcony',
        name: 'Luxury Balcony Veranda Suite',
        description: 'Private teak veranda, marble bath, and outdoor ocean loungers.',
        priceMultiplier: 1.65,
        capacity: Math.round(Number(totalCapacity) * 0.2),
        image: '/images/cabins/balcony.jpg',
        badge: 'Best Seller',
      },
      {
        id: 'presidential',
        name: 'Presidential Royal Grand Suite',
        description: 'Duplex penthouse with personal 24/7 butler service and private veranda whirlpool.',
        priceMultiplier: 2.5,
        capacity: Math.round(Number(totalCapacity) * 0.1),
        image: '/images/cabins/presidential.jpg',
        badge: 'Ultra Luxury',
      },
    ];

    const newCruise = await Cruise.create({
      title,
      cruiseLine: cruiseLine || req.user.companyName || 'Odysseus Fleet',
      ship,
      destination,
      departurePort,
      arrivalPort: arrivalPort || departurePort,
      departureDate: depDate,
      returnDate: retDate,
      nights: Number(nights),
      basePrice: Number(basePrice),
      capacityLeft: Number(totalCapacity),
      totalCapacity: Number(totalCapacity),
      ownerId: req.user._id,
      overview,
      imageDescriptions: [String(imageDescription || '').trim().slice(0, 200)],
      images: [imageUrl || 'https://images.unsplash.com/photo-1548574505-5e239809ee19?auto=format&fit=crop&w=1200&q=80'],
      cabinTypes: standardCabinTypes,
      amenities: ['Fine Dining', 'Wellness Spa', 'Infinity Pool', 'Starlink Wi-Fi', 'Nightly Entertainment'],
      itinerary: [
        { day: 1, port: departurePort, arrival: '12:00 PM', departure: '05:00 PM', highlight: 'Embarkation & Welcome Gala' },
        { day: Number(nights), port: arrivalPort || departurePort, arrival: '07:00 AM', departure: '10:00 AM', highlight: 'Disembarkation' },
      ],
    });

    submitted(res,'create');
  } catch (error) {
    console.error('Create cruise error:', error.name);
    res.status(500).send('The change could not be saved.');
  }
};

/**
 * Delete / Archive Cruise
 */
exports.deleteCruise = async (req, res, next) => {
  try {
    const status = await inventory.archiveSailing(req.params.id, req.user, req.body.reason);
    if (status !== 303) return res.sendStatus(status);
    submitted(res, 'remove');
  } catch (error) { next(error); }
};
