const { calculatePrice } = require('../src/services/pricingService');
const { validatePromoCode } = require('../src/services/promoService');
const { 
  sequelize, 
  Customer, 
  PromoCode, 
  Order, 
  PromoRedemption, 
  Cruise,
  AgeBand,
  GroupDiscountTier,
  OptionalServiceConfig,
  GlobalSetting
} = require('../src/models');

describe('Cruise Booking System - Pricing Engine & Promo Validation Tests', () => {
  let testCruise;
  let testCustomer;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    
    // Sync database and seed required business rules
    await sequelize.sync({ force: true });

    // Seed Cruises (Wonder of the Seas)
    testCruise = await Cruise.create({
      id: 1,
      cruiseLine: 'Royal Caribbean',
      ship: 'Wonder of the Seas',
      destination: 'Caribbean',
      departureDate: '2026-12-01',
      nights: 7,
      basePrice: 1000.00,
      capacityLeft: 50,
    });

    // Seed Customer
    testCustomer = await Customer.create({
      id: 1,
      firstName: 'Alice',
      lastName: 'Johnson',
      email: 'alice.johnson@example.com',
    });

    // Seed Age Bands (Req 10)
    await AgeBand.bulkCreate([
      { name: 'Infant', minAge: 0, maxAge: 4, discountMultiplier: 0.00 },   // Free
      { name: 'Child', minAge: 5, maxAge: 11, discountMultiplier: 0.50 },   // 50%
      { name: 'Teen', minAge: 12, maxAge: 17, discountMultiplier: 0.75 },   // 75%
    ]);

    // Seed Group Discount Tiers (Req 10)
    await GroupDiscountTier.bulkCreate([
      { minPassengers: 1, maxPassengers: 2, discountPercentage: 0.00 }, // 0%
      { minPassengers: 3, maxPassengers: 4, discountPercentage: 0.05 }, // 5%
      { minPassengers: 5, maxPassengers: 6, discountPercentage: 0.10 }, // 10%
    ]);

    // Seed Optional Services (Section 5.4: $80 Insurance, $120 Excursion, $15 Wi-Fi/night)
    await OptionalServiceConfig.bulkCreate([
      { name: 'insurance', price: 80.00, billingType: 'flat' },
      { name: 'excursion', price: 120.00, billingType: 'flat' },
      { name: 'wifi', price: 15.00, billingType: 'per_night' }, // Per-night
    ]);

    // Seed Global Settings (Req 10)
    await GlobalSetting.bulkCreate([
      { key: 'taxRate', value: '0.12' }, // 12% flat tax rate
    ]);
  });

  afterAll(async () => {
    await sequelize.close();
  });

  describe('1. Pure Dynamic Pricing Logic (pricingService.js)', () => {
    
    test('TC-PR-01: Adult passengers pay full base fare (100% / $1000)', async () => {
      const result = await calculatePrice({
        cruiseId: 1,
        adultsCount: 1,
        children: [],
      });
      const adultFare = result.breakdown.passengerFares[0];
      expect(adultFare.type).toBe('Adult');
      expect(adultFare.finalFare).toBe(1000.00);
      expect(result.breakdown.subtotalFare).toBe(1000.00);
    });

    test('TC-PR-02: Child passengers age 0-4 are free (0% surcharge)', async () => {
      const result = await calculatePrice({
        cruiseId: 1,
        adultsCount: 1,
        children: [{ age: 3 }],
      });
      // 1 adult ($1000) + 1 child age 3 ($0) = $1000 subtotal
      expect(result.breakdown.passengerFares[1].type).toBe('Child');
      expect(result.breakdown.passengerFares[1].finalFare).toBe(0.00);
      expect(result.breakdown.subtotalFare).toBe(1000.00);
    });

    test('TC-PR-03: Child passengers age 5-11 pay 50% of base fare ($500)', async () => {
      const result = await calculatePrice({
        cruiseId: 1,
        adultsCount: 1,
        children: [{ age: 8 }],
      });
      // 1 adult ($1000) + 1 child age 8 ($500) = $1500 subtotal
      expect(result.breakdown.passengerFares[1].finalFare).toBe(500.00);
      expect(result.breakdown.subtotalFare).toBe(1500.00);
    });

    test('TC-PR-04: Child passengers age 12-17 pay 75% of base fare ($750)', async () => {
      const result = await calculatePrice({
        cruiseId: 1,
        adultsCount: 1,
        children: [{ age: 14 }],
      });
      // 1 adult ($1000) + 1 child age 14 ($750) = $1750 subtotal
      expect(result.breakdown.passengerFares[1].finalFare).toBe(750.00);
      expect(result.breakdown.subtotalFare).toBe(1750.00);
    });

    test('TC-PR-05: Group discount: 1-2 passengers receives 0% discount', async () => {
      const result = await calculatePrice({
        cruiseId: 1,
        adultsCount: 2,
        children: [],
      });
      expect(result.breakdown.groupDiscountPercentage).toBe(0.00);
      expect(result.breakdown.groupDiscountAmount).toBe(0.00);
      expect(result.breakdown.discountedFare).toBe(2000.00);
    });

    test('TC-PR-06: Group discount: 3-4 passengers receives 5% discount', async () => {
      const result = await calculatePrice({
        cruiseId: 1,
        adultsCount: 2,
        children: [{ age: 10 }], // 3 passengers total
      });
      // Fare: 2 adults ($2000) + 1 child age 10 ($500) = $2500.
      // Group discount = $2500 * 5% = $125.
      expect(result.breakdown.groupDiscountPercentage).toBe(0.05);
      expect(result.breakdown.groupDiscountAmount).toBe(125.00);
      expect(result.breakdown.discountedFare).toBe(2375.00);
    });

    test('TC-PR-07: Group discount: 5-6 passengers receives 10% discount', async () => {
      const result = await calculatePrice({
        cruiseId: 1,
        adultsCount: 3,
        children: [{ age: 10 }, { age: 3 }], // 5 passengers total
      });
      // Fare: 3 adults ($3000) + 1 child age 10 ($500) + 1 child age 3 ($0) = $3500.
      // Group discount = $3500 * 10% = $350.
      expect(result.breakdown.groupDiscountPercentage).toBe(0.10);
      expect(result.breakdown.groupDiscountAmount).toBe(350.00);
      expect(result.breakdown.discountedFare).toBe(3150.00);
    });

    test('TC-PR-08: Validation: booking with 0 adults fails', async () => {
      await expect(calculatePrice({
        cruiseId: 1,
        adultsCount: 0,
        children: [{ age: 10 }],
      })).rejects.toThrow('Booking requires at least one adult passenger.');
    });

    test('TC-PR-09: Validation: booking with > 6 passengers fails', async () => {
      await expect(calculatePrice({
        cruiseId: 1,
        adultsCount: 4,
        children: [{ age: 10 }, { age: 11 }, { age: 12 }], // 7 passengers total
      })).rejects.toThrow('Booking exceeds the maximum limit of 6 total passengers.');
    });

    test('TC-PR-10: Optional services: flat price applies correctly to all passengers', async () => {
      const result = await calculatePrice({
        cruiseId: 1,
        adultsCount: 2,
        children: [{ age: 5 }], // 3 passengers total
        optionalServices: { insurance: true }
      });
      // Insurance cost: $80 * 3 passengers = $240.
      const serviceLine = result.breakdown.optionalServices.find(s => s.name === 'insurance');
      expect(serviceLine.totalCost).toBe(240.00);
      expect(result.breakdown.servicesTotal).toBe(240.00);
    });

    test('TC-PR-11: Optional services: per-night price (Wi-Fi) applies correctly', async () => {
      const result = await calculatePrice({
        cruiseId: 1,
        adultsCount: 2,
        optionalServices: { wifi: true }
      });
      // Wi-Fi cost: $15 * 2 passengers * 7 nights = $210.
      const serviceLine = result.breakdown.optionalServices.find(s => s.name === 'wifi');
      expect(serviceLine.totalCost).toBe(210.00);
      expect(result.breakdown.servicesTotal).toBe(210.00);
    });

    test('TC-PR-12: Calculation order is correct', async () => {
      // 2 adults ($2000) + 1 child age 10 ($500) = $2500 base fare subtotal
      // Group Discount (5% on fare) = -$125 -> $2375 discounted fare.
      // Add Insurance ($80 * 3) = $240.
      // Pre-tax subtotal = $2375 + $240 = $2615.
      // Apply 10% promo = $261.50 discount.
      // Post-promo amount = $2615 - $261.50 = $2353.50.
      // Tax (12% of 2353.50) = $282.42.
      // Total price = $2353.50 + $282.42 = $2635.92.
      const promoMock = { code: 'PROMO10', discountType: 'percentage', discountValue: 10.00 };
      const result = await calculatePrice({
        cruiseId: 1,
        adultsCount: 2,
        children: [{ age: 10 }],
        optionalServices: { insurance: true },
        promoCode: promoMock
      });

      expect(result.breakdown.subtotalFare).toBe(2500.00);
      expect(result.breakdown.discountedFare).toBe(2375.00);
      expect(result.breakdown.servicesTotal).toBe(240.00);
      expect(result.breakdown.preTaxSubtotal).toBe(2615.00);
      expect(result.breakdown.promoDiscount).toBe(261.50);
      expect(result.breakdown.taxAmount).toBe(282.42);
      expect(result.breakdown.totalPrice).toBe(2635.92);
    });
  });

  describe('2. Promo Code Database Validations (promoService.js)', () => {
    let activePromo;
    let expiredPromo;
    let limitedPromo;

    beforeAll(async () => {
      activePromo = await PromoCode.create({
        code: 'PROMO100',
        discountType: 'flat',
        discountValue: 100.00,
        expirationDate: '2028-12-31',
        maxUses: 10,
        usesCount: 2,
        minSpend: 500.00,
        maxUsesPerCustomer: 1,
      });

      expiredPromo = await PromoCode.create({
        code: 'OLDCODE',
        discountType: 'percentage',
        discountValue: 10.00,
        expirationDate: '2023-01-01',
        maxUses: 5,
        usesCount: 0,
        minSpend: 0.00,
        maxUsesPerCustomer: 1,
      });

      limitedPromo = await PromoCode.create({
        code: 'CAPCODES',
        discountType: 'percentage',
        discountValue: 10.00,
        expirationDate: '2028-12-31',
        maxUses: 3,
        usesCount: 3, // Already fully utilized
        minSpend: 0.00,
        maxUsesPerCustomer: 2,
      });
    });

    test('TC-PM-01: Active promo code is validated successfully', async () => {
      const result = await validatePromoCode('PROMO100', testCustomer.id, 600.00, '2026-09-01');
      expect(result.valid).toBe(true);
      expect(result.promoCode.code).toBe('PROMO100');
    });

    test('TC-PM-02: Expired promo code fails validation', async () => {
      const result = await validatePromoCode('OLDCODE', testCustomer.id, 100.00, '2026-09-01');
      expect(result.valid).toBe(false);
      expect(result.error).toBe('Promo code has expired.');
    });

    test('TC-PM-03: Promo code that has reached its maximum usage fails validation', async () => {
      const result = await validatePromoCode('CAPCODES', testCustomer.id, 200.00, '2026-09-01');
      expect(result.valid).toBe(false);
      expect(result.error).toBe('Promo code usage limit reached.');
    });

    test('TC-PM-04: Booking total below promo minSpend fails validation', async () => {
      const result = await validatePromoCode('PROMO100', testCustomer.id, 400.00, '2026-09-01');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('Minimum spend of $500.00 is required');
    });

    test('TC-PM-05: Customer exceeding their individual redemption limit fails validation', async () => {
      const oncePromo = await PromoCode.create({
        code: 'ONCEONLY',
        discountType: 'percentage',
        discountValue: 5.00,
        expirationDate: '2028-12-31',
        maxUses: 100,
        usesCount: 0,
        minSpend: 0.00,
        maxUsesPerCustomer: 1,
      });

      // Initially valid
      let result = await validatePromoCode('ONCEONLY', testCustomer.id, 200.00, '2026-09-01');
      expect(result.valid).toBe(true);

      // Create a mock Order
      const mockOrder = await Order.create({
        customerId: testCustomer.id,
        cruiseId: testCruise.id,
        adultsCount: 1,
        children: [],
        optionalServices: {},
        totalPrice: 1000.00,
        frozenPriceBreakdown: {},
        status: 'confirmed'
      });

      // Record a redemption log
      await PromoRedemption.create({
        promoCodeId: oncePromo.id,
        customerId: testCustomer.id,
        orderId: mockOrder.id,
        redeemedAt: new Date(),
      });

      // Now fails validation because the customer already redeemed it once
      result = await validatePromoCode('ONCEONLY', testCustomer.id, 200.00, '2026-09-01');
      expect(result.valid).toBe(false);
      expect(result.error).toBe('You have reached the maximum usage limit for this promo code.');
    });
  });
});
