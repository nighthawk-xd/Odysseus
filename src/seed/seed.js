const sequelize = require('../config/db');
const { 
  Cruise, 
  Customer, 
  PromoCode, 
  AgeBand, 
  GroupDiscountTier, 
  OptionalServiceConfig, 
  GlobalSetting 
} = require('../models');

async function seed() {
  try {
    console.log('Starting database seeding with Odysseus Solutions brief specifications...');
    
    // Sync database (drop and recreate tables)
    await sequelize.sync({ force: true });
    console.log('Database schema synchronized successfully.');

    // 1. Seed Cruises (exactly as listed in the brief)
    const cruises = await Cruise.bulkCreate([
      {
        cruiseLine: 'Royal Caribbean',
        ship: 'Wonder of the Seas',
        destination: 'Caribbean',
        nights: 7,
        basePrice: 1200.00,
        departureDate: getFutureDate(45), // 45 days in future
        capacityLeft: 12,
      },
      {
        cruiseLine: 'Celebrity Cruises',
        ship: 'Celebrity Beyond',
        destination: 'Mediterranean',
        nights: 10,
        basePrice: 1850.00,
        departureDate: getFutureDate(60), // 60 days in future
        capacityLeft: 4,
      },
      {
        cruiseLine: 'Norwegian Cruise Line',
        ship: 'Norwegian Prima',
        destination: 'Alaska',
        nights: 5,
        basePrice: 950.00,
        departureDate: getFutureDate(120), // 120 days in future
        capacityLeft: 20,
      },
      {
        cruiseLine: 'Princess Cruises',
        ship: 'Sky Princess',
        destination: 'Northern Europe',
        nights: 12,
        basePrice: 2100.00,
        departureDate: getFutureDate(90), // 90 days in future
        capacityLeft: 2,
      },
      {
        cruiseLine: 'MSC Cruises',
        ship: 'MSC Seascape',
        destination: 'Bahamas',
        nights: 4,
        basePrice: 700.00,
        departureDate: getFutureDate(15), // 15 days in future
        capacityLeft: 0, // Deliberately 0 to verify capacity limits
      },
    ]);
    console.log(`Seeded ${cruises.length} cruises.`);

    // 2. Seed Customers (Lightweight Customer profiles for tracking redemptions)
    const customers = await Customer.bulkCreate([
      {
        firstName: 'Alice',
        lastName: 'Johnson',
        email: 'alice.johnson@example.com',
      },
      {
        firstName: 'Bob',
        lastName: 'Smith',
        email: 'bob.smith@example.com',
      },
      {
        firstName: 'Charlie',
        lastName: 'Brown',
        email: 'charlie.brown@example.com',
      },
    ]);
    console.log(`Seeded ${customers.length} customers.`);

    // 3. Seed Promo Codes (exactly as listed in the brief)
    const promos = await PromoCode.bulkCreate([
      {
        code: 'SUMMER10',
        discountType: 'percentage',
        discountValue: 10.00,
        expirationDate: '2026-08-31', // Active range: 01-Jun-2026 to 31-Aug-2026 (checked in code against validity dates)
        maxUses: 100,
        usesCount: 0,
        minSpend: 1000.00,
        maxUsesPerCustomer: 1,
      },
      {
        code: 'FIRST150',
        discountType: 'flat',
        discountValue: 150.00,
        expirationDate: '2026-12-31', // Active range: 01-Jan-2026 to 31-Dec-2026
        maxUses: 500,
        usesCount: 0,
        minSpend: 2000.00,
        maxUsesPerCustomer: 1,
      },
      {
        code: 'CREW25',
        discountType: 'percentage',
        discountValue: 25.00,
        expirationDate: '2026-12-31',
        maxUses: 3,
        usesCount: 0,
        minSpend: 0.00,
        maxUsesPerCustomer: 3,
      },
      {
        code: 'WINTERS', // Deliberately expired relative to 2026 per brief Gap #3
        discountType: 'percentage',
        discountValue: 5.00,
        expirationDate: '2025-03-31', // 01-Jan-2025 to 31-Mar-2025
        maxUses: 1000,
        usesCount: 0,
        minSpend: 0.00,
        maxUsesPerCustomer: 5,
      },
    ]);
    console.log(`Seeded ${promos.length} promo codes.`);

    // 4. Seed Age Bands (Req 10: rules in DB)
    const ageBands = await AgeBand.bulkCreate([
      { name: 'Infant', minAge: 0, maxAge: 4, discountMultiplier: 0.00 },   // Free (0%)
      { name: 'Child', minAge: 5, maxAge: 11, discountMultiplier: 0.50 },   // 50%
      { name: 'Teen', minAge: 12, maxAge: 17, discountMultiplier: 0.75 },   // 75%
    ]);
    console.log(`Seeded ${ageBands.length} age bands.`);

    // 5. Seed Group Discount Tiers (Req 10)
    const groupTiers = await GroupDiscountTier.bulkCreate([
      { minPassengers: 1, maxPassengers: 2, discountPercentage: 0.00 }, // 0%
      { minPassengers: 3, maxPassengers: 4, discountPercentage: 0.05 }, // 5%
      { minPassengers: 5, maxPassengers: 6, discountPercentage: 0.10 }, // 10%
    ]);
    console.log(`Seeded ${groupTiers.length} group discount tiers.`);

    // 6. Seed Optional Services (Req 10, exact prices from Section 5.4)
    const services = await OptionalServiceConfig.bulkCreate([
      { name: 'insurance', price: 80.00, billingType: 'flat' },             // $80 flat per passenger
      { name: 'excursion', price: 120.00, billingType: 'flat' },            // $120 flat per passenger
      { name: 'wifi', price: 15.00, billingType: 'per_night' },             // $15 per passenger per night
    ]);
    console.log(`Seeded ${services.length} optional services.`);

    // 7. Seed Global Settings (Req 10)
    const settings = await GlobalSetting.bulkCreate([
      { key: 'taxRate', value: '0.12' }, // 12% flat tax rate
    ]);
    console.log(`Seeded ${settings.length} global settings.`);

    console.log('Database seeding completed successfully.');
  } catch (error) {
    console.error('Error during database seeding:', error);
    process.exit(1);
  }
}

// Helper to generate future ISO date strings
function getFutureDate(daysInFuture) {
  const d = new Date();
  d.setDate(d.getDate() + daysInFuture);
  return d.toISOString().split('T')[0];
}

// Execute if run directly
if (require.main === module) {
  seed();
}

module.exports = seed;
