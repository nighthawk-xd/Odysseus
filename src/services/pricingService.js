const { AgeBand, GroupDiscountTier, OptionalServiceConfig, GlobalSetting, Cruise } = require('../models');

/**
 * Validates booking headcount constraints per the Odysseus brief.
 * 
 * **Requirements covered:**
 * - Req 2: Customer must specify adults and children with individual ages
 * - Req 5.2: At least 1 adult required; max 6 total passengers; children aged 0-17
 * 
 * @param {number} adultsCount - Number of adult passengers (must be >= 1)
 * @param {Array<{age: number}>} children - Array of child objects, each with an `age` property
 * @returns {Object} Validation result: `{ valid: boolean, error?: string }`
 * 
 * @example
 * const result = validateBookingLimits(2, [{ age: 8 }, { age: 5 }]);
 * // { valid: true }
 * 
 * @example
 * const result = validateBookingLimits(0, []);
 * // { valid: false, error: 'Booking requires at least one adult passenger.' }
 */
function validateBookingLimits(adultsCount, children) {
  const total = parseInt(adultsCount, 10) + (children ? children.length : 0);
  
  if (parseInt(adultsCount, 10) < 1) {
    return { valid: false, error: 'Booking requires at least one adult passenger.' };
  }
  
  if (total > 6) {
    return { valid: false, error: 'Booking exceeds the maximum limit of 6 total passengers.' };
  }

  // Ensure age limits for children
  if (children && children.some(c => c.age < 0 || c.age > 17)) {
    return { valid: false, error: 'Children passengers must be between the ages of 0 and 17.' };
  }

  return { valid: true };
}

/**
 * Computes a complete, itemized pricing breakdown for a cruise booking.
 * 
 * **Requirements covered:**
 * - Req 3: Itemized breakdown (base fare, group discount, services, promo, tax, total)
 * - Req 10: All pricing parameters fetched from database (age bands, group tiers, services, tax rate)
 * - Req 5.1–5.6: Full pricing logic: cruise fares, age-band adjustments, group discounts, optional services, promo codes, tax
 * 
 * **Calculation order (documented in BusinessRequirements.md):**
 * 1. Per-passenger cruise fares (adults at 100%, children at age-band multiplier)
 * 2. Group discount applied to cumulative cruise fare subtotal
 * 3. Add optional services (flat rates or per-night rates)
 * 4. Pre-tax subtotal = discounted cruise fare + services
 * 5. Apply promo code discount (percentage or flat, capped at pre-tax subtotal)
 * 6. Apply 12% tax to post-promo amount
 * 7. Grand total = post-promo amount + tax
 * 
 * @param {Object} params - Booking parameters
 * @param {number} params.cruiseId - Cruise database ID
 * @param {number} params.adultsCount - Number of adult passengers
 * @param {Array<{age: number}>} [params.children] - Children with individual ages
 * @param {Object} [params.optionalServices] - Services selected; e.g., `{ insurance: true, wifi: true, shoreExcursion: false }`
 * @param {Object} [params.promoCode] - Promo code model instance (from database); if null, no discount applied
 * 
 * @returns {Promise<Object>} Detailed pricing breakdown with all line items:
 * ```
 * {
 *   inputs: { cruiseId, cruiseLine, ship, nights, adultsCount, children, optionalServices },
 *   breakdown: {
 *     passengerFares: [ { type, age, basePrice, multiplier, finalFare }, ... ],
 *     subtotalFare: number,
 *     groupDiscountPercentage: number,
 *     groupDiscountAmount: number,
 *     discountedFare: number,
 *     optionalServices: [ { name, price, billingType, totalCost }, ... ],
 *     servicesTotal: number,
 *     preTaxSubtotal: number,
 *     promoApplied: { code, discountType, discountValue } | null,
 *     promoDiscount: number,
 *     postPromoAmount: number,
 *     taxRate: number,
 *     taxAmount: number,
 *     totalPrice: number
 *   }
 * }
 * ```
 * 
 * @throws {Error} If validation fails, cruise not found, or unexpected pricing rule missing
 * 
 * @example
 * const breakdown = await calculatePrice({
 *   cruiseId: 1,
 *   adultsCount: 2,
 *   children: [{ age: 8 }, { age: 4 }],
 *   optionalServices: { insurance: true, wifi: false },
 *   promoCode: null
 * });
 * console.log(breakdown.breakdown.totalPrice); // 3860.64
 */
async function calculatePrice({
  cruiseId,
  adultsCount,
  children = [],
  optionalServices = {},
  promoCode = null
}) {
  const adCount = parseInt(adultsCount, 10) || 0;
  const totalPassengers = adCount + children.length;

  // 1. Validation
  const validation = validateBookingLimits(adCount, children);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  // 2. Fetch Cruise Details
  const cruise = await Cruise.findByPk(cruiseId);
  if (!cruise) {
    throw new Error('Cruise not found.');
  }

  const basePrice = parseFloat(cruise.basePrice);
  const duration = parseInt(cruise.nights, 10);

  // 3. Fetch all pricing rules from DB (Req 10)
  const ageBands = await AgeBand.findAll();
  const groupTiers = await GroupDiscountTier.findAll();
  const serviceConfigs = await OptionalServiceConfig.findAll();
  const taxSetting = await GlobalSetting.findOne({ where: { key: 'taxRate' } });
  const taxRate = taxSetting ? parseFloat(taxSetting.value) : 0.12; // fallback to 12%

  // 4. Calculate Per-Passenger Fares
  const passengerFares = [];
  
  // Adults (100% fare)
  for (let i = 0; i < adCount; i++) {
    passengerFares.push({
      type: 'Adult',
      age: null,
      basePrice: basePrice,
      multiplier: 1.0,
      finalFare: basePrice,
    });
  }

  // Children (Age-band adjusted fare)
  for (const child of children) {
    const age = child.age;
    // Find matching age band
    const band = ageBands.find(b => age >= b.minAge && age <= b.maxAge);
    const multiplier = band ? parseFloat(band.discountMultiplier) : 1.0;
    const finalFare = basePrice * multiplier;

    passengerFares.push({
      type: 'Child',
      age: age,
      basePrice: basePrice,
      multiplier: multiplier,
      finalFare: finalFare,
    });
  }

  const subtotalFare = passengerFares.reduce((sum, p) => sum + p.finalFare, 0);

  // 5. Group Discount (Fare-only)
  const groupTier = groupTiers.find(t => totalPassengers >= t.minPassengers && totalPassengers <= t.maxPassengers);
  const groupDiscountPercentage = groupTier ? parseFloat(groupTier.discountPercentage) : 0.0;
  const groupDiscountAmount = subtotalFare * groupDiscountPercentage;
  const discountedFare = subtotalFare - groupDiscountAmount;

  // 6. Optional Services (Full price for all passengers, undiscounted)
  const optionalServicesBreakdown = [];
  let servicesTotal = 0;

  for (const config of serviceConfigs) {
    const isSelected = optionalServices[config.name] === true;
    if (isSelected) {
      let cost = 0;
      if (config.billingType === 'flat') {
        cost = config.price * totalPassengers;
      } else if (config.billingType === 'per_night') {
        cost = config.price * totalPassengers * duration;
      }

      optionalServicesBreakdown.push({
        name: config.name,
        price: config.price,
        billingType: config.billingType,
        totalCost: cost,
      });

      servicesTotal += cost;
    }
  }

  // 7. Pre-Tax Subtotal
  const preTaxSubtotal = discountedFare + servicesTotal;

  // 8. Promo Code Application
  let promoDiscount = 0.0;
  let promoApplied = null;

  if (promoCode) {
    promoApplied = {
      code: promoCode.code,
      discountType: promoCode.discountType,
      discountValue: parseFloat(promoCode.discountValue),
    };

    if (promoCode.discountType === 'percentage') {
      promoDiscount = preTaxSubtotal * (parseFloat(promoCode.discountValue) / 100);
    } else if (promoCode.discountType === 'flat') {
      promoDiscount = parseFloat(promoCode.discountValue);
    }

    // Cap at pre-tax subtotal
    if (promoDiscount > preTaxSubtotal) {
      promoDiscount = preTaxSubtotal;
    }
  }

  // 9. Tax Calculation (12% of post-promo amount)
  const postPromoAmount = preTaxSubtotal - promoDiscount;
  const taxAmount = postPromoAmount * taxRate;

  // 10. Grand Total
  const totalPrice = postPromoAmount + taxAmount;

  return {
    inputs: {
      cruiseId: cruise.id,
      cruiseLine: cruise.cruiseLine,
      ship: cruise.ship,
      nights: duration,
      adultsCount: adCount,
      children,
      optionalServices,
    },
    breakdown: {
      passengerFares,
      subtotalFare: Math.round(subtotalFare * 100) / 100,
      groupDiscountPercentage: Math.round(groupDiscountPercentage * 100) / 100,
      groupDiscountAmount: Math.round(groupDiscountAmount * 100) / 100,
      discountedFare: Math.round(discountedFare * 100) / 100,
      optionalServices: optionalServicesBreakdown,
      servicesTotal: Math.round(servicesTotal * 100) / 100,
      preTaxSubtotal: Math.round(preTaxSubtotal * 100) / 100,
      promoApplied,
      promoDiscount: Math.round(promoDiscount * 100) / 100,
      postPromoAmount: Math.round(postPromoAmount * 100) / 100,
      taxRate: Math.round(taxRate * 100) / 100,
      taxAmount: Math.round(taxAmount * 100) / 100,
      totalPrice: Math.round(totalPrice * 100) / 100,
    }
  };
}

module.exports = {
  calculatePrice,
  validateBookingLimits
};
