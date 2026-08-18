const { sequelize, Order, Customer, Cruise, PromoCode, PromoRedemption, Quote } = require('../models');
const { calculatePrice, validateBookingLimits } = require('../services/pricingService');
const { validatePromoCode } = require('../services/promoService');
const { Op } = require('sequelize');

/**
 * Generates a price quote for a proposed cruise booking.
 * 
 * **Purpose (Req 9):** Creates a persisted quote record that locks in a specific price for 24 hours.
 * This quote can later be used to confirm a booking with the guarantee that the quoted price will be charged.
 * 
 * **Flow:**
 * 1. Validate customer and cruise exist
 * 2. Calculate initial pricing (without promo)
 * 3. If promo code provided, validate it and recalculate with discount
 * 4. Persist the entire frozen breakdown to a `Quote` record (expires in 24 hours)
 * 5. Return quote ID, expiry time, and itemized breakdown
 * 
 * **Does NOT modify:**
 * - Cruise capacity
 * - Promo code usage counts
 * 
 * @param {Object} req - Express request
 * @param {Object} req.body - Request body
 * @param {number} req.body.customerId - Customer database ID
 * @param {number} req.body.cruiseId - Cruise database ID
 * @param {number} req.body.adultsCount - Number of adults (>= 1, <= 6 with children)
 * @param {Array<{age: number}>} [req.body.children] - Array of children with ages
 * @param {Object} [req.body.optionalServices] - Services: { insurance, wifi, shoreExcursion }
 * @param {string} [req.body.promoCode] - Promo code text (optional)
 * @param {string} [req.body.bookingDate] - ISO date for validation window; defaults to now
 * 
 * @param {Object} res - Express response
 * @returns {Response} 
 * - **201 Created** (valid quote): `{ quoteId, expiresAt, quote, promoApplied }`
 * - **400 Bad Request** (validation error): `{ error: "reason" }`
 * - **404 Not Found** (customer/cruise missing): `{ error: "not found" }`
 * 
 * @example
 * POST /api/bookings/quote
 * {
 *   "customerId": 1,
 *   "cruiseId": 1,
 *   "adultsCount": 2,
 *   "children": [{ "age": 8 }],
 *   "optionalServices": { "insurance": true },
 *   "promoCode": "SUMMER10"
 * }
 */
async function getQuote(req, res) {
  try {
    const { customerId, cruiseId, adultsCount, children = [], optionalServices = {}, promoCode, bookingDate } = req.body;

    // 1. Basic validation
    if (!customerId || !cruiseId || adultsCount === undefined) {
      return res.status(400).json({ error: 'customerId, cruiseId, and adultsCount are required.' });
    }

    const limits = validateBookingLimits(adultsCount, children);
    if (!limits.valid) {
      return res.status(400).json({ error: limits.error });
    }

    const customer = await Customer.findByPk(customerId);
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found.' });
    }

    const cruise = await Cruise.findByPk(cruiseId);
    if (!cruise) {
      return res.status(404).json({ error: 'Cruise not found.' });
    }

    const bDate = bookingDate ? new Date(bookingDate) : new Date();

    // 2. Initial calculation without promo (to get pre-tax subtotal)
    let pricing = await calculatePrice({
      cruiseId,
      adultsCount,
      children,
      optionalServices,
    });

    let promoDetails = null;

    // 3. Handle Promo Code if present
    if (promoCode) {
      const subtotal = pricing.breakdown.preTaxSubtotal;
      const promoValidation = await validatePromoCode(promoCode, customer.id, subtotal, bDate);
      
      if (!promoValidation.valid) {
        return res.status(400).json({ error: promoValidation.error });
      }

      promoDetails = promoValidation.promoCode;
      
      // Recalculate with promo applied
      pricing = await calculatePrice({
        cruiseId,
        adultsCount,
        children,
        optionalServices,
        promoCode: promoDetails
      });
    }

    // 4. Persist Quote in DB (Req 9: quoted price = charged price)
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 24); // Expires in 24 hours

    const quoteRecord = await Quote.create({
      customerId: customer.id,
      cruiseId: cruise.id,
      adultsCount,
      children,
      optionalServices,
      promoCode: promoDetails ? promoDetails.code : null,
      bookingDate: bDate.toISOString().split('T')[0],
      frozenPriceBreakdown: pricing,
      expiresAt
    });

    return res.status(201).json({
      quoteId: quoteRecord.id,
      expiresAt: quoteRecord.expiresAt,
      quote: pricing,
      promoApplied: promoDetails ? promoDetails.code : null,
    });
  } catch (error) {
    console.error('Error generating quote:', error);
    return res.status(400).json({ error: error.message || 'Error during quote calculation.' });
  }
}

/**
 * Places a confirmed cruise booking order.
 * 
 * **Purpose (Req 5, 6, 8, 9):** Executes the booking in an atomic database transaction,
 * enforcing capacity and promo limits concurrency-safely, and storing the immutable price snapshot.
 * 
 * **Two booking modes:**
 * 1. **Via Quote (Recommended):** References a `quoteId` to lock in the previously-quoted price
 * 2. **Direct Payload:** Accepts full booking details and calculates pricing inline
 * 
 * **Atomic Operations (within transaction):**
 * - Validate customer and cruise exist
 * - Decrement cruise capacity only if sufficient (conditional SQL update — Req 5)
 * - Revalidate promo code and atomically increment usage count (conditional SQL update — Req 6)
 * - Create order with frozen price breakdown (Req 8)
 * - Log promo redemption for audit trail
 * 
 * **Rollback on any failure** to ensure no partial state.
 * 
 * @param {Object} req - Express request
 * @param {Object} req.body - Request body (one of two formats)
 * 
 * **Format 1: Quote-based (recommended)**
 * @param {number} req.body.quoteId - ID of a previously-generated quote (must not be expired)
 * 
 * **Format 2: Direct payload**
 * @param {number} req.body.customerId - Customer database ID
 * @param {number} req.body.cruiseId - Cruise database ID
 * @param {number} req.body.adultsCount - Number of adults
 * @param {Array<{age: number}>} [req.body.children] - Array of children with ages
 * @param {Object} [req.body.optionalServices] - Services selected
 * @param {string} [req.body.promoCode] - Promo code text
 * @param {string} [req.body.bookingDate] - Booking date (defaults to now)
 * 
 * @param {Object} res - Express response
 * @returns {Response}
 * - **201 Created** (booking confirmed): `{ message, order, priceBreakdown }`
 * - **400 Bad Request** (validation/capacity error): `{ error: "reason" }`
 * - **404 Not Found** (quote/customer/cruise missing): `{ error: "not found" }`
 * 
 * @example
 * POST /api/bookings
 * { "quoteId": 5 }
 * // Response: { message: "Booking placed successfully.", order: {...}, priceBreakdown: {...} }
 * 
 * @example
 * POST /api/bookings
 * {
 *   "customerId": 1,
 *   "cruiseId": 1,
 *   "adultsCount": 2,
 *   "children": [{ "age": 8 }],
 *   "optionalServices": { "insurance": true },
 *   "promoCode": "SUMMER10"
 * }
 */
async function createBooking(req, res) {
  const transaction = await sequelize.transaction();
  try {
    const { quoteId, customerId, cruiseId, adultsCount, children = [], optionalServices = {}, promoCode, bookingDate } = req.body;

    let finalCustomerId, finalCruiseId, finalAdultsCount, finalChildren, finalOptionalServices, finalPromoCodeStr, finalBookingDate, pricingBreakdown;

    // A. Load from Quote if quoteId is provided
    if (quoteId) {
      const quote = await Quote.findByPk(quoteId, { transaction });
      if (!quote) {
        await transaction.rollback();
        return res.status(404).json({ error: 'Quote not found.' });
      }

      if (new Date() > new Date(quote.expiresAt)) {
        await transaction.rollback();
        return res.status(400).json({ error: 'Quote has expired.' });
      }

      finalCustomerId = quote.customerId;
      finalCruiseId = quote.cruiseId;
      finalAdultsCount = quote.adultsCount;
      finalChildren = quote.children;
      finalOptionalServices = quote.optionalServices;
      finalPromoCodeStr = quote.promoCode;
      finalBookingDate = new Date(quote.bookingDate);
      pricingBreakdown = quote.frozenPriceBreakdown;
    } else {
      // B. Process direct payload
      if (!customerId || !cruiseId || adultsCount === undefined) {
        await transaction.rollback();
        return res.status(400).json({ error: 'customerId, cruiseId, and adultsCount are required.' });
      }

      const limits = validateBookingLimits(adultsCount, children);
      if (!limits.valid) {
        await transaction.rollback();
        return res.status(400).json({ error: limits.error });
      }

      finalCustomerId = customerId;
      finalCruiseId = cruiseId;
      finalAdultsCount = adultsCount;
      finalChildren = children;
      finalOptionalServices = optionalServices;
      finalPromoCodeStr = promoCode;
      finalBookingDate = bookingDate ? new Date(bookingDate) : new Date();

      // Run calculation code
      let pricing = await calculatePrice({
        cruiseId: finalCruiseId,
        adultsCount: finalAdultsCount,
        children: finalChildren,
        optionalServices: finalOptionalServices,
      });

      let promoDetails = null;

      if (finalPromoCodeStr) {
        const subtotal = pricing.breakdown.preTaxSubtotal;
        const promoValidation = await validatePromoCode(finalPromoCodeStr, finalCustomerId, subtotal, finalBookingDate);

        if (!promoValidation.valid) {
          await transaction.rollback();
          return res.status(400).json({ error: promoValidation.error });
        }

        promoDetails = promoValidation.promoCode;

        // Recalculate with promo
        pricing = await calculatePrice({
          cruiseId: finalCruiseId,
          adultsCount: finalAdultsCount,
          children: finalChildren,
          optionalServices: finalOptionalServices,
          promoCode: promoDetails
        });
      }

      pricingBreakdown = pricing;
    }

    const totalPassengers = parseInt(finalAdultsCount, 10) + finalChildren.length;

    // 1. Fetch Customer
    const customer = await Customer.findByPk(finalCustomerId, { transaction });
    if (!customer) {
      await transaction.rollback();
      return res.status(404).json({ error: 'Customer not found.' });
    }

    // 2. Atomic Capacity Check & Decrement (Req 5)
    // Decrement capacity only if it is sufficient, all in a single query
    const [affectedCruiseRows] = await Cruise.update(
      { capacityLeft: sequelize.literal(`capacityLeft - ${totalPassengers}`) },
      {
        where: {
          id: finalCruiseId,
          capacityLeft: { [Op.gte]: totalPassengers }
        },
        transaction
      }
    );

    if (affectedCruiseRows === 0) {
      await transaction.rollback();
      return res.status(400).json({ error: 'Not enough capacity left on this cruise.' });
    }

    let promoDetails = null;

    // 3. Atomic Promo Code Check, Increment & Redemption (Req 6)
    if (finalPromoCodeStr) {
      promoDetails = await PromoCode.findOne({
        where: { code: finalPromoCodeStr.toUpperCase() },
        transaction
      });

      if (!promoDetails) {
        await transaction.rollback();
        return res.status(400).json({ error: 'Promo code is invalid.' });
      }

      // Verify expiration, customer limits, and min spend once more in transaction context
      const subtotal = pricingBreakdown.breakdown.preTaxSubtotal;
      const revalidation = await validatePromoCode(finalPromoCodeStr, customer.id, subtotal, finalBookingDate);

      if (!revalidation.valid) {
        await transaction.rollback();
        return res.status(400).json({ error: revalidation.error });
      }

      // Concurrency-safe increment
      const [affectedPromoRows] = await PromoCode.update(
        { usesCount: sequelize.literal('usesCount + 1') },
        {
          where: {
            id: promoDetails.id,
            usesCount: { [Op.lt]: sequelize.col('maxUses') }
          },
          transaction
        }
      );

      if (affectedPromoRows === 0) {
        await transaction.rollback();
        return res.status(400).json({ error: 'Promo code usage limit reached.' });
      }
    }

    // 4. Create Order with frozen price breakdown (Req 8)
    const order = await Order.create({
      customerId: customer.id,
      cruiseId: finalCruiseId,
      adultsCount: finalAdultsCount,
      children: finalChildren,
      optionalServices: finalOptionalServices,
      promoCode: promoDetails ? promoDetails.code : null,
      totalPrice: pricingBreakdown.breakdown.totalPrice,
      frozenPriceBreakdown: pricingBreakdown,
      status: 'confirmed',
    }, { transaction });

    // 5. Create Promo Redemption Log
    if (promoDetails) {
      await PromoRedemption.create({
        promoCodeId: promoDetails.id,
        customerId: customer.id,
        orderId: order.id,
        redeemedAt: finalBookingDate,
      }, { transaction });
    }

    await transaction.commit();

    return res.status(201).json({
      message: 'Booking placed successfully.',
      order: {
        id: order.id,
        customerId: order.customerId,
        cruiseId: order.cruiseId,
        adultsCount: order.adultsCount,
        childrenCount: order.children.length,
        totalPrice: order.totalPrice,
        status: order.status,
        createdAt: order.createdAt,
      },
      priceBreakdown: order.frozenPriceBreakdown
    });

  } catch (error) {
    await transaction.rollback();
    console.error('Error placing booking:', error);
    return res.status(400).json({ error: error.message || 'Error during booking creation.' });
  }
}

/**
 * Retrieves a confirmed booking with its immutable, frozen price breakdown.
 * 
 * **Purpose (Req 8):** Enables retrieval of historical booking data including the exact
 * price breakdown that was charged at the time of booking. This breakdown remains accurate
 * forever, even if fares, discounts, taxes, promo codes, or other pricing rules have changed
 * in the database since the booking was made.
 * 
 * **Included data:**
 * - Booking details (ID, customer, cruise, passenger counts)
 * - Customer information (name, email)
 * - Cruise information (line, ship, destination, dates)
 * - Frozen price breakdown (itemized as-is from confirmation)
 * - Order status and timestamps
 * 
 * @param {Object} req - Express request
 * @param {Object} req.params - URL parameters
 * @param {number} req.params.id - Order (booking) ID
 * 
 * @param {Object} res - Express response
 * @returns {Response}
 * - **200 OK** (booking found): Order object with frozen breakdown
 * - **404 Not Found** (order doesn't exist): `{ error: "Booking not found." }`
 * - **500 Internal Server Error**: `{ error: "..." }`
 * 
 * @example
 * GET /api/bookings/3
 * // Response: {
 * //   "id": 3,
 * //   "customerId": 1,
 * //   "cruiseId": 1,
 * //   "customer": { "id": 1, "firstName": "Alice", "lastName": "Johnson", "email": "alice.johnson@example.com" },
 * //   "cruise": { "id": 1, "cruiseLine": "Royal Caribbean", ... },
 * //   "frozenPriceBreakdown": { ... },
 * //   "status": "confirmed",
 * //   "createdAt": "2026-09-01T14:30:00Z"
 * // }
 */
async function getBooking(req, res) {
  try {
    const { id } = req.params;
    const order = await Order.findByPk(id, {
      include: [
        { model: Customer, as: 'customer', attributes: ['id', 'firstName', 'lastName', 'email'] },
        { model: Cruise, as: 'cruise', attributes: ['id', 'cruiseLine', 'ship', 'destination', 'departureDate', 'nights'] }
      ]
    });

    if (!order) {
      return res.status(404).json({ error: 'Booking not found.' });
    }

    return res.json(order);
  } catch (error) {
    console.error('Error retrieving booking:', error);
    return res.status(500).json({ error: 'Internal server error retrieving booking.' });
  }
}

module.exports = {
  getQuote,
  createBooking,
  getBooking
};
