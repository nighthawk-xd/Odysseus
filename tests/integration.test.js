const request = require('supertest');
const app = require('../src/server');
const { 
  sequelize, 
  Cruise, 
  Customer, 
  PromoCode, 
  Order, 
  Quote 
} = require('../src/models');
const seed = require('../src/seed/seed');

describe('Cruise Booking API Integration Tests', () => {

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    // Run seed to populate all tables and business rules
    await seed();
  });

  afterAll(async () => {
    await sequelize.close();
  });

  describe('GET /api/cruises', () => {
    test('should fetch all cruises successfully', async () => {
      const res = await request(app)
        .get('/api/cruises')
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBeGreaterThan(0);
      expect(res.body[0]).toHaveProperty('cruiseLine');
      expect(res.body[0]).toHaveProperty('ship');
      expect(res.body[0]).toHaveProperty('capacityLeft');
    });
  });

  describe('POST /api/bookings/quote (Quoting Flow)', () => {
    test('should generate a dynamic price quote and return a quoteId (Req 9)', async () => {
      const res = await request(app)
        .post('/api/bookings/quote')
        .send({
          customerId: 1, // Alice
          cruiseId: 1,   // Wonder of the Seas (basePrice = 1200, 7 nights)
          adultsCount: 2,
          children: [
            { age: 3 },  // free (infant)
            { age: 10 }  // 50% = 600
          ],
          optionalServices: {
            insurance: true // 4 passengers * 80 = 320
          },
          promoCode: 'SUMMER10', // 10% off pre-tax (valid in Jun-Aug 2026)
          bookingDate: '2026-07-01'
        })
        .expect(201);

      expect(res.body).toHaveProperty('quoteId');
      expect(res.body).toHaveProperty('expiresAt');
      expect(res.body.quote.breakdown.totalPrice).toBeGreaterThan(0);
      
      // Check that quote is persisted in DB
      const persisted = await Quote.findByPk(res.body.quoteId);
      expect(persisted).not.toBeNull();
      expect(persisted.customerId).toBe(1);
    });

    test('should reject quotes exceeding passenger caps', async () => {
      const res = await request(app)
        .post('/api/bookings/quote')
        .send({
          customerId: 1,
          cruiseId: 1,
          adultsCount: 5,
          children: [{ age: 5 }, { age: 8 }], // 7 passengers total
        })
        .expect(400);

      expect(res.body).toHaveProperty('error');
      expect(res.body.error).toContain('limit of 6 total passengers');
    });
  });

  describe('POST /api/bookings (Confirmation Flow)', () => {
    test('should confirm booking using a quoteId and freeze the breakdown (Req 8, Req 9)', async () => {
      // 1. Generate Quote
      const quoteRes = await request(app)
        .post('/api/bookings/quote')
        .send({
          customerId: 1,
          cruiseId: 1, // Wonder of the Seas (12 capacity)
          adultsCount: 2,
          children: [{ age: 10 }],
          optionalServices: { wifi: true }
        })
        .expect(201);

      const quoteId = quoteRes.body.quoteId;

      // 2. Fetch Cruise before booking to verify capacity
      const cruiseBefore = await Cruise.findByPk(1);
      const capBefore = cruiseBefore.capacityLeft;

      // 3. Confirm booking
      const confirmRes = await request(app)
        .post('/api/bookings')
        .send({ quoteId })
        .expect(201);

      expect(confirmRes.body.message).toBe('Booking placed successfully.');
      expect(confirmRes.body.order).toHaveProperty('id');
      expect(confirmRes.body.priceBreakdown).toBeDefined();

      // Check capacity was decremented correctly (Req 5)
      const cruiseAfter = await Cruise.findByPk(1);
      expect(cruiseAfter.capacityLeft).toBe(capBefore - 3);

      // Retrieve booking to confirm frozen breakdown
      const bookingRes = await request(app)
        .get(`/api/bookings/${confirmRes.body.order.id}`)
        .expect(200);

      expect(bookingRes.body.frozenPriceBreakdown).toBeDefined();
      expect(bookingRes.body.frozenPriceBreakdown.breakdown.totalPrice).toBe(
        quoteRes.body.quote.breakdown.totalPrice
      );
    });

    test('should reject booking if cruise has no capacity (Req 5)', async () => {
      // MSC Seascape has capacityLeft = 0 in seed
      const res = await request(app)
        .post('/api/bookings')
        .send({
          customerId: 2,
          cruiseId: 5, // MSC Seascape
          adultsCount: 2,
          children: [],
        })
        .expect(400);

      expect(res.body.error).toBe('Not enough capacity left on this cruise.');
    });

    test('should reject booking if promo code is expired (Req 4)', async () => {
      // WINTERS is expired (ended 2025-03-31)
      const res = await request(app)
        .post('/api/bookings')
        .send({
          customerId: 2,
          cruiseId: 1,
          adultsCount: 2,
          promoCode: 'WINTERS',
          bookingDate: '2026-09-01'
        })
        .expect(400);

      expect(res.body.error).toBe('Promo code has expired.');
    });

    test('should confirm booking directly without quoteId', async () => {
      const res = await request(app)
        .post('/api/bookings')
        .send({
          customerId: 3,
          cruiseId: 3, // Norwegian Prima (basePrice = 950)
          adultsCount: 1,
          children: [],
        })
        .expect(201);

      expect(res.body.message).toBe('Booking placed successfully.');
      expect(res.body.order).toHaveProperty('id');
      expect(res.body.order.totalPrice).toBeDefined();
    });
  });
});
