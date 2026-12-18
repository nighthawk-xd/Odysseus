require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const { User, Cruise, PromoCode, Review, Booking } = require('../models');

async function seedDatabase() {
  try {
    console.log('[Seed] Connecting to MongoDB...');
    await connectDB();

    if (process.env.NODE_ENV === 'production' || await mongoose.connection.db.listCollections().hasNext()) {
      throw new Error('Demo data requires an empty development database.');
    }

    console.log('[Seed] Creating Default Users with 3 Roles (Admin, Owner, Customer)...');

    // 1. Create Users
    const adminUser = await User.create({
      name: 'Alexander Vance',
      email: 'admin@odysseus.com',
      password: 'Admin@123',
      role: 'admin',
      phone: '+1 (555) 019-2831',
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=300&q=80',
      companyName: 'Odysseus Global Luxury Marine',
      bio: 'Chief Platform Administrator overseeing worldwide cruise operations.',
    });

    const royalOwner = await User.create({
      name: 'Captain Richard Sterling',
      email: 'owner@royalcaribbean.com',
      password: 'Owner@123',
      role: 'owner',
      phone: '+1 (555) 392-8812',
      avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=300&q=80',
      companyName: 'Royal Caribbean International Fleet',
      bio: 'Executive Fleet Operator managing premier luxury ocean liners.',
    });

    const celebrityOwner = await User.create({
      name: 'Elena Rostova',
      email: 'owner@celebrity.com',
      password: 'Owner@123',
      role: 'owner',
      phone: '+1 (555) 749-1120',
      avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=300&q=80',
      companyName: 'Celebrity Cruises & Beyond',
      bio: 'Fleet Manager specializing in Mediterranean & Aegean luxury voyages.',
    });

    const customerUser = await User.create({
      name: 'Sophia Montgomery',
      email: 'customer@example.com',
      password: 'Customer@123',
      role: 'customer',
      phone: '+1 (555) 882-9901',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80',
      bio: 'Avid traveler and luxury cruise connoisseur.',
    });

    const aliceUser = await User.create({
      name: 'Alice Johnson',
      email: 'alice@example.com',
      password: 'Customer@123',
      role: 'customer',
      phone: '+1 (555) 441-2299',
      avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=300&q=80',
    });

    console.log('[Seed] Users created:');
    console.log('   - Admin:    admin@odysseus.com / Admin@123');
    console.log('   - Owner:    owner@royalcaribbean.com / Owner@123');
    console.log('   - Customer: customer@example.com / Customer@123');

    // 2. Cabin Templates
    const standardCabinTypes = [
      {
        id: 'interior',
        name: 'Deluxe Interior Stateroom',
        description: 'Cozy, modern retreat with ambient lighting, smart HD display, and plush queen-size bedding.',
        priceMultiplier: 1.0,
        capacity: 40,
        maxGuests: 2,
        badge: 'Value Choice',
        image: 'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=800&q=80',
        amenities: ['Queen Bed / Twin Twins', 'Smart HD Entertainment', 'Private Bath & Rain Shower', '24/7 Room Service', 'Turn-down Service'],
      },
      {
        id: 'oceanview',
        name: 'Panoramic Ocean View Stateroom',
        description: 'Spacious stateroom featuring expansive panoramic picture windows with unobstructed sea horizons.',
        priceMultiplier: 1.3,
        capacity: 35,
        maxGuests: 3,
        badge: 'Popular',
        image: 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=800&q=80',
        amenities: ['Panoramic Picture Window', 'Sitting Lounge with Sofa', 'Luxury Linens & Bathrobes', 'Mini-Bar & Espresso Maker', 'Priority Disembarkation'],
      },
      {
        id: 'balcony',
        name: 'Luxury Balcony Veranda Suite',
        description: 'Private teak-wood veranda overlooking the ocean, outdoor loungers, marble bathroom, and walk-in wardrobe.',
        priceMultiplier: 1.65,
        capacity: 25,
        maxGuests: 4,
        badge: 'Best Seller',
        image: 'https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=800&q=80',
        amenities: ['Private Teak Balcony', 'Outdoor Loungers', 'Marble Bathroom & Tub', 'Complimentary Champagne on Arrival', 'Pillow Menu & Aromatherapy'],
      },
      {
        id: 'presidential',
        name: 'Presidential Royal Grand Suite',
        description: 'Ultra-luxurious duplex penthouse with personal butler service, private whirlpool jacuzzi, and master bedroom suite.',
        priceMultiplier: 2.5,
        capacity: 8,
        maxGuests: 6,
        badge: 'Ultra Luxury',
        image: 'https://images.unsplash.com/photo-1618773928121-c32242e63f39?auto=format&fit=crop&w=800&q=80',
        amenities: ['24/7 Dedicated Butler', 'Private Veranda Jacuzzi Whirlpool', 'Complimentary Specialty Dining', 'VIP Lounge Access', 'Unlimited Laundry & Pressing'],
      },
    ];

    // Helper for future dates
    const futureDate = (days) => {
      const d = new Date();
      d.setDate(d.getDate() + days);
      return d;
    };

    // 3. Seed Cruises
    const cruisesData = [
      {
        title: '7-Night Western Caribbean & Perfect Day Odyssey',
        cruiseLine: 'Royal Caribbean',
        ship: 'Wonder of the Seas',
        destination: 'Caribbean',
        departurePort: 'Miami, Florida',
        arrivalPort: 'Miami, Florida',
        departureDate: futureDate(35),
        returnDate: futureDate(42),
        nights: 7,
        basePrice: 1250.00,
        capacityLeft: 18,
        totalCapacity: 120,
        ownerId: royalOwner._id,
        featured: true,
        badge: 'Signature Flagship',
        rating: 4.9,
        reviewCount: 248,
        images: [
          'https://images.unsplash.com/photo-1548574505-5e239809ee19?auto=format&fit=crop&w=1200&q=80',
          'https://images.unsplash.com/photo-1506929562872-bb421503ef21?auto=format&fit=crop&w=1200&q=80',
          'https://images.unsplash.com/photo-1512353087810-25dfcd100962?auto=format&fit=crop&w=1200&q=80',
        ],
        overview: 'Embark on the ultimate Caribbean expedition aboard Wonder of the Seas. From private island thrills at Perfect Day at CocoCay to turquoise waters of Cozumel and Costa Maya, immerse yourself in world-class Broadway productions and 8 distinct onboard neighborhoods.',
        highlights: ['Perfect Day at CocoCay Private Island Thrills', 'Ultimate Abyss - 10-story dry slide', 'Central Park living garden with 20,000 real plants', 'AquaTheater high-diving water spectacular'],
        cabinTypes: standardCabinTypes,
        amenities: ['18 Dining Venues & Michelin-Starred Chefs', 'FlowRider Surf Simulator', 'Vitality Spa & Fitness Center', 'Casino Royale & Vegas Shows', 'Starlink High-Speed Internet', 'Helipad Access'],
        itinerary: [
          { day: 1, port: 'Miami, Florida (Embarkation)', arrival: '12:00 PM', departure: '05:00 PM', highlight: 'Sail away celebration & welcome gala' },
          { day: 2, port: 'Perfect Day at CocoCay, Bahamas', arrival: '07:30 AM', departure: '06:00 PM', highlight: 'Overwater cabanas & Thrill Waterpark' },
          { day: 3, port: 'At Sea (Caribbean Splendor)', arrival: 'Cruising', departure: 'Cruising', highlight: 'Chef tasting experience & Broadway Musical' },
          { day: 4, port: 'Cozumel, Mexico', arrival: '08:00 AM', departure: '07:00 PM', highlight: 'Ancient Mayan Ruins & Snorkeling Reefs' },
          { day: 5, port: 'Costa Maya, Mexico', arrival: '07:00 AM', departure: '05:00 PM', highlight: 'Eco-archaeological rainforest expeditions' },
          { day: 6, port: 'At Sea (Tropical Relax)', arrival: 'Cruising', departure: 'Cruising', highlight: 'Solarium adults-only retreat & sunset cocktails' },
          { day: 7, port: 'Miami, Florida (Disembarkation)', arrival: '06:00 AM', departure: '10:00 AM', highlight: 'Farewell breakfast and private transfer' },
        ],
      },
      {
        title: '10-Night Mediterranean Grandeur & Greek Isles Odyssey',
        cruiseLine: 'Celebrity Cruises',
        ship: 'Celebrity Beyond',
        destination: 'Mediterranean',
        departurePort: 'Civitavecchia (Rome), Italy',
        arrivalPort: 'Civitavecchia (Rome), Italy',
        departureDate: futureDate(50),
        returnDate: futureDate(60),
        nights: 10,
        basePrice: 1890.00,
        capacityLeft: 12,
        totalCapacity: 95,
        ownerId: celebrityOwner._id,
        featured: true,
        badge: 'Luxury Pinnacle',
        rating: 4.95,
        reviewCount: 182,
        images: [
          'https://images.unsplash.com/photo-1533105079780-92b9be482077?auto=format&fit=crop&w=1200&q=80',
          'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80',
          'https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff?auto=format&fit=crop&w=1200&q=80',
        ],
        overview: 'Sail through the cradle of civilization in pure modern luxury. Designed by world-renowned architect Kelly Hoppen, Celebrity Beyond features the cantilevered Magic Carpet, Daniel Boulud culinary experiences, and sunset views over Santorini and Mykonos.',
        highlights: ['Overnight in Santorini with iconic caldera sunset', 'Magic Carpet floating platform 13 stories above sea', 'The Retreat exclusive sundeck & private restaurant Luminae', 'Michelin-starred master dining by Chef Daniel Boulud'],
        cabinTypes: standardCabinTypes,
        amenities: ['Sunset Bar designed by Nate Berkus', 'Rooftop Garden Float Pools', 'SEA Thermal Suite with Himalayan Salt Room', 'Curated Art Collection of 4,000+ pieces', 'Sommelier Cellar with 500+ vintages'],
        itinerary: [
          { day: 1, port: 'Rome (Civitavecchia), Italy', arrival: '11:00 AM', departure: '05:00 PM', highlight: 'Boarding & Sunset Italian Bellini toast' },
          { day: 2, port: 'Naples & Amalfi Coast, Italy', arrival: '07:00 AM', departure: '07:00 PM', highlight: 'Capri boat tour & Positano cliffs' },
          { day: 3, port: 'At Sea (Ionian Sea Crossing)', arrival: 'Cruising', departure: 'Cruising', highlight: 'Wine tasting masterclass & rooftop jazz' },
          { day: 4, port: 'Santorini, Greece', arrival: '08:00 AM', departure: '10:00 PM', highlight: 'Oia cliffside villas and sunset photography' },
          { day: 5, port: 'Mykonos, Greece', arrival: '07:00 AM', departure: '08:00 PM', highlight: 'Little Venice windmills & beach clubs' },
          { day: 6, port: 'Athens (Piraeus), Greece', arrival: '06:00 AM', departure: '06:00 PM', highlight: 'Acropolis & Parthenon private access' },
          { day: 7, port: 'Katakolon (Olympia), Greece', arrival: '09:00 AM', departure: '05:00 PM', highlight: 'Birthplace of the Olympic Games' },
          { day: 8, port: 'Valletta, Malta', arrival: '08:00 AM', departure: '06:00 PM', highlight: 'Baroque palaces & St. John Co-Cathedral' },
          { day: 9, port: 'At Sea (Tyrrhenian Sea)', arrival: 'Cruising', departure: 'Cruising', highlight: 'Gala Captain dinner & theatrical cabaret' },
          { day: 10, port: 'Rome (Civitavecchia), Italy', arrival: '06:00 AM', departure: '10:00 AM', highlight: 'Private airport transfer' },
        ],
      },
      {
        title: '7-Night Alaskan Glaciers & Inside Passage Expedition',
        cruiseLine: 'Norwegian Cruise Line',
        ship: 'Norwegian Prima',
        destination: 'Alaska',
        departurePort: 'Seattle, Washington',
        arrivalPort: 'Seattle, Washington',
        departureDate: futureDate(70),
        returnDate: futureDate(77),
        nights: 7,
        basePrice: 980.00,
        capacityLeft: 22,
        totalCapacity: 110,
        ownerId: royalOwner._id,
        featured: true,
        badge: 'Wilderness Explorer',
        rating: 4.88,
        reviewCount: 156,
        images: [
          'https://images.unsplash.com/photo-1517411032315-54ef2cb783bb?auto=format&fit=crop&w=1200&q=80',
          'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1200&q=80',
          'https://images.unsplash.com/photo-1502082553048-f009c37129b9?auto=format&fit=crop&w=1200&q=80',
        ],
        overview: 'Witness towering glaciers, majestic humpback whales, and untouched snowcapped peaks from the comfort of Ocean Boulevard—a 44,000 sq. ft. outdoor walkway wrapping around the entire ship.',
        highlights: ['Scenic cruising through Dawes Glacier & Endicott Arm', 'Whale watching private Zodiac safaris in Juneau', 'Ocean Boulevard with glass-floor suspension bridges', 'Prima Speedway - 3-level electric racetrack at sea'],
        cabinTypes: standardCabinTypes,
        amenities: ['Indulge Food Hall with 11 artisan culinary concepts', 'Mandara Spa with 2-story waterfall', 'Heated infinity pools overlooking glaciers', 'Observation Lounge with 180-degree panoramic glass'],
        itinerary: [
          { day: 1, port: 'Seattle, Washington', arrival: '11:00 AM', departure: '04:00 PM', highlight: 'Departure past Puget Sound' },
          { day: 2, port: 'At Sea (Inside Passage)', arrival: 'Cruising', departure: 'Cruising', highlight: 'Wildlife spotting with onboard naturalist' },
          { day: 3, port: 'Juneau, Alaska', arrival: '01:00 PM', departure: '09:00 PM', highlight: 'Mendenhall Glacier & Humpback Whale Safari' },
          { day: 4, port: 'Skagway, Alaska', arrival: '07:00 AM', departure: '08:00 PM', highlight: 'White Pass & Yukon Route Vintage Railway' },
          { day: 5, port: 'Glacier Bay / Endicott Arm', arrival: '07:00 AM', departure: '02:00 PM', highlight: 'Up-close glacial calving viewing' },
          { day: 6, port: 'Ketchikan, Alaska', arrival: '07:00 AM', departure: '01:00 PM', highlight: 'Totem Bight State Park & Rainforest zip-line' },
          { day: 7, port: 'Victoria, British Columbia', arrival: '07:00 PM', departure: '11:59 PM', highlight: 'Butchart Gardens evening illumination' },
        ],
      },
      {
        title: '12-Night Northern Europe & Norwegian Fjords Majestic Voyage',
        cruiseLine: 'Princess Cruises',
        ship: 'Sky Princess',
        destination: 'Northern Europe',
        departurePort: 'Southampton (London), UK',
        arrivalPort: 'Southampton (London), UK',
        departureDate: futureDate(95),
        returnDate: futureDate(107),
        nights: 12,
        basePrice: 2200.00,
        capacityLeft: 6,
        totalCapacity: 80,
        ownerId: celebrityOwner._id,
        featured: false,
        badge: 'Rare Itinerary',
        rating: 4.92,
        reviewCount: 94,
        images: [
          'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1200&q=80',
          'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1200&q=80',
        ],
        overview: 'Glide through dramatic UNESCO World Heritage fjords, towering waterfalls, and historic Viking capitals aboard the majestic Sky Princess.',
        highlights: ['Geirangerfjord & Seven Sisters Waterfalls', 'Flåm Railway mountain ascent', 'Midnight Sun observation party', 'Sky Suite with 700 sq. ft. continuous balcony'],
        cabinTypes: standardCabinTypes,
        amenities: ['MedallionClass contactless service', 'Lotus Spa hydrotherapy pool', 'Enclave thermal suite', 'Vines wine bar with vintage tastings'],
        itinerary: [
          { day: 1, port: 'Southampton, UK', arrival: '12:00 PM', departure: '05:00 PM', highlight: 'Sailing through the English Channel' },
          { day: 2, port: 'At Sea (North Sea)', arrival: 'Cruising', departure: 'Cruising', highlight: 'Fjord history lecture by polar explorer' },
          { day: 3, port: 'Bergen, Norway', arrival: '08:00 AM', departure: '06:00 PM', highlight: 'Bryggen historic UNESCO wharf' },
          { day: 4, port: 'Hellesylt & Geiranger, Norway', arrival: '07:00 AM', departure: '05:00 PM', highlight: 'Seven Sisters waterfall cruising' },
          { day: 5, port: 'Flåm, Norway', arrival: '08:00 AM', departure: '06:00 PM', highlight: 'World-famous Flåm railway journey' },
          { day: 6, port: 'Stavanger, Norway', arrival: '07:00 AM', departure: '04:00 PM', highlight: 'Pulpit Rock (Preikestolen) hike' },
        ],
      },
      {
        title: '4-Night Bahamas Weekend Getaway & Ocean Cay Reserve',
        cruiseLine: 'MSC Cruises',
        ship: 'MSC Seascape',
        destination: 'Bahamas',
        departurePort: 'Port Canaveral (Orlando), Florida',
        arrivalPort: 'Port Canaveral (Orlando), Florida',
        departureDate: futureDate(15),
        returnDate: futureDate(19),
        nights: 4,
        basePrice: 720.00,
        capacityLeft: 28,
        totalCapacity: 140,
        ownerId: royalOwner._id,
        featured: false,
        badge: 'Weekend Escape',
        rating: 4.78,
        reviewCount: 310,
        images: [
          'https://images.unsplash.com/photo-1544551763-46a013bb70d5?auto=format&fit=crop&w=1200&q=80',
          'https://images.unsplash.com/photo-1510414842594-a61c69b5ae57?auto=format&fit=crop&w=1200&q=80',
        ],
        overview: 'Short on time but craving paradise? Escape to the crystal clear Bahamas with an overnight stay at Ocean Cay MSC Marine Reserve.',
        highlights: ['Overnight at Ocean Cay MSC Marine Reserve', 'ROBOTRON thrill ride suspended over the ocean', 'Bridge of Sighs glass catwalk at deck 16', 'Marina Pool and outdoor sundeck'],
        cabinTypes: standardCabinTypes,
        amenities: ['MSC Yacht Club VIP keycard enclave', '11 Dining venues', 'Aurea Spa with authentic Balinese treatments', 'High-tech gaming arena'],
        itinerary: [
          { day: 1, port: 'Port Canaveral, Florida', arrival: '11:00 AM', departure: '05:00 PM', highlight: 'Sunset cocktail sailaway' },
          { day: 2, port: 'Nassau, Bahamas', arrival: '08:00 AM', departure: '06:00 PM', highlight: 'Atlantis Aquaventure & duty-free shopping' },
          { day: 3, port: 'Ocean Cay MSC Marine Reserve', arrival: '07:00 AM', departure: 'Overnight', highlight: 'Bimini beach lighthouse light show' },
          { day: 4, port: 'Port Canaveral, Florida', arrival: '06:00 AM', departure: '09:00 AM', highlight: 'Morning disembarkation' },
        ],
      },
    ];

    const createdCruises = await Cruise.insertMany(cruisesData);
    console.log(`[Seed] Created ${createdCruises.length} luxury cruises.`);

    // 4. Seed Promo Codes
    const promosData = [
      {
        code: 'SUMMER10',
        discountType: 'percentage',
        discountValue: 10,
        expirationDate: futureDate(120),
        maxUses: 200,
        usesCount: 14,
        minSpend: 1000,
        maxUsesPerCustomer: 1,
        description: '10% off any luxury voyage with minimum spend of $1,000.',
        isActive: true,
      },
      {
        code: 'FIRST150',
        discountType: 'flat',
        discountValue: 150,
        expirationDate: futureDate(180),
        maxUses: 500,
        usesCount: 42,
        minSpend: 1500,
        maxUsesPerCustomer: 1,
        description: 'Instant $150 flat discount for first-time luxury bookings over $1,500.',
        isActive: true,
      },
      {
        code: 'LUXURY25',
        discountType: 'percentage',
        discountValue: 25,
        expirationDate: futureDate(60),
        maxUses: 50,
        usesCount: 8,
        minSpend: 2500,
        maxUsesPerCustomer: 1,
        description: 'VIP 25% discount for presidential suites and grand expeditions.',
        isActive: true,
      },
      {
        code: 'VIP500',
        discountType: 'flat',
        discountValue: 500,
        expirationDate: futureDate(90),
        maxUses: 20,
        usesCount: 2,
        minSpend: 4000,
        maxUsesPerCustomer: 1,
        description: 'Exclusive $500 flat saving on all Mediterranean & Alaskan suites.',
        isActive: true,
      },
    ];

    const createdPromos = await PromoCode.insertMany(promosData);
    console.log(`[Seed] Created ${createdPromos.length} promo codes.`);

    // 5. Seed Reviews
    const reviewsData = [
      {
        cruiseId: createdCruises[0]._id,
        userId: customerUser._id,
        authorName: 'Sophia Montgomery',
        authorLocation: 'Boston, Massachusetts',
        rating: 5,
        title: 'Beyond five stars—an unforgettable Caribbean voyage!',
        comment: 'From the moment we stepped onto Wonder of the Seas, the service was transcendent. The Balcony Suite views of CocoCay were mesmerizing, and dining at 150 Central Park was a gastronomic revelation.',
        cabinExperienced: 'Luxury Balcony Veranda Suite',
        verifiedStay: true,
        helpfulVotes: 38,
      },
      {
        cruiseId: createdCruises[1]._id,
        userId: aliceUser._id,
        authorName: 'Alice Johnson',
        authorLocation: 'London, UK',
        rating: 5,
        title: 'Santorini sunset from the Magic Carpet was breathtaking',
        comment: 'Celebrity Beyond sets a whole new benchmark for modern ocean voyages. The crew anticipated our every wish, and having an evening cocktail on the Magic Carpet while Santorini lit up was pure magic.',
        cabinExperienced: 'Presidential Royal Grand Suite',
        verifiedStay: true,
        helpfulVotes: 51,
      },
      {
        cruiseId: createdCruises[2]._id,
        userId: customerUser._id,
        authorName: 'Marcus Sterling',
        authorLocation: 'Chicago, Illinois',
        rating: 5,
        title: 'Unbelievable wildlife and glacial majesty',
        comment: 'Standing on the glass bridge of Norwegian Prima while a pod of orcas breached right below us was the highlight of my travel life. Exceptional organization and luxury staterooms.',
        cabinExperienced: 'Panoramic Ocean View Stateroom',
        verifiedStay: true,
        helpfulVotes: 29,
      },
    ];

    await Review.insertMany(reviewsData);
    console.log(`[Seed] Seeded sample customer reviews.`);

    // 6. Seed Sample Confirmed Booking for Customer
    await Booking.create({
      bookingRef: 'ODY-849201',
      userId: customerUser._id,
      cruiseId: createdCruises[0]._id,
      cabinType: {
        id: 'balcony',
        name: 'Luxury Balcony Veranda Suite',
        priceMultiplier: 1.65,
        cabinNumber: 'Deck 11 - Veranda 11204',
      },
      customerDetails: {
        firstName: 'Sophia',
        lastName: 'Montgomery',
        email: 'customer@example.com',
        phone: '+1 (555) 882-9901',
        address: '742 Evergreen Terrace',
        city: 'Boston',
        country: 'United States',
      },
      passengers: [
        { title: 'Ms', name: 'Sophia Montgomery', age: 32, ageBand: 'Adult', baseFare: 2062.50, multiplier: 1.0, calculatedFare: 2062.50 },
        { title: 'Mr', name: 'Liam Vance', age: 34, ageBand: 'Adult', baseFare: 2062.50, multiplier: 1.0, calculatedFare: 2062.50 },
      ],
      optionalServices: [
        { id: 'insurance', name: 'Comprehensive Maritime Insurance', unitPrice: 80, billingType: 'flat', totalPrice: 160 },
        { id: 'wifi', name: 'High-Speed Starlink Wi-Fi', unitPrice: 15, billingType: 'per_night', totalPrice: 210 },
      ],
      promoCode: {
        code: 'SUMMER10',
        discountValue: 10,
        discountType: 'percentage',
      },
      pricingBreakdown: {
        baseGrossTotal: 4125.00,
        ageDiscountSavings: 0,
        groupDiscountPercent: 0,
        groupDiscountSavings: 0,
        promoDiscountSavings: 449.50,
        servicesTotal: 370.00,
        taxRate: 0.12,
        taxAmount: 485.46,
        grandTotal: 4530.96,
      },
      paymentStatus: 'paid',
      paymentDetails: {
        method: 'Credit Card',
        transactionId: 'TXN_ODY_77391823',
        paidAt: new Date(),
        cardLast4: '4242',
        cardBrand: 'Visa Signature',
      },
      status: 'confirmed',
    });

    console.log('[Seed] Database seeding completed successfully!');
  } catch (error) {
    console.error('Seed failed. Check the connection and use an empty development database.');
    process.exitCode = 1;
  }
}

if (require.main === module) {
  seedDatabase().then(() => {
    mongoose.connection.close();
  });
}

module.exports = seedDatabase;
