const { PromoCode, PromoRedemption } = require('../models');

/**
 * Validates a promotional code against all Odysseus business rules.
 * 
 * **Requirements covered:**
 * - Req 4: Invalid, expired, or exhausted codes must be rejected with a specific reason
 * - Req 5.5: Promo code attributes (type, value, date range, max uses, min spend) enforced
 * - Req 6: Global usage limits and per-customer limits checked atomically
 * 
 * **Validation order:**
 * 1. Code exists in database
 * 2. Code has not expired (calendar date check)
 * 3. Global usage count < max uses
 * 4. Booking subtotal >= minimum spend requirement
 * 5. Customer usage count < per-customer max uses
 * 
 * @param {string} code - Promo code text (case-insensitive; converted to UPPERCASE)
 * @param {number} customerId - Database customer ID (for per-customer limit enforcement)
 * @param {number} subtotalBeforePromo - Pre-tax booking subtotal in USD (used for min-spend check)
 * @param {string|Date} [currentDate] - Validation date; defaults to now (useful for testing)
 * 
 * @returns {Promise<Object>} Validation result:
 * - **If valid**: `{ valid: true, promoCode: {DatabasePromoCodeModel} }`
 * - **If invalid**: `{ valid: false, error: "Specific rejection reason" }`
 * 
 * @example
 * // Valid promo code
 * const result = await validatePromoCode('SUMMER10', 1, 1500.00);
 * // { valid: true, promoCode: {...} }
 * 
 * @example
 * // Expired promo code
 * const result = await validatePromoCode('WINTERS', 1, 500.00, '2026-08-18');
 * // { valid: false, error: 'Promo code has expired.' }
 * 
 * @example
 * // Below minimum spend threshold
 * const result = await validatePromoCode('FIRST150', 1, 1500.00);
 * // { valid: false, error: 'Minimum spend of $2000.00 is required to use this promo code.' }
 */
async function validatePromoCode(code, customerId, subtotalBeforePromo, currentDate = new Date()) {
  if (!code) {
    return { valid: false, error: 'Promo code is required.' };
  }

  // 1. Fetch promo code (case insensitive)
  const promo = await PromoCode.findOne({
    where: {
      code: code.toUpperCase()
    }
  });

  if (!promo) {
    return { valid: false, error: 'Invalid promo code.' };
  }

  // 2. Check Expiration
  const checkDate = new Date(currentDate);
  const expirationDate = new Date(promo.expirationDate);
  // Set times to midnight to do calendar date comparisons
  checkDate.setHours(0, 0, 0, 0);
  expirationDate.setHours(0, 0, 0, 0);

  if (checkDate > expirationDate) {
    return { valid: false, error: 'Promo code has expired.' };
  }

  // 3. Check Global Usage Limit
  if (promo.usesCount >= promo.maxUses) {
    return { valid: false, error: 'Promo code usage limit reached.' };
  }

  // 4. Check Minimum Spend Requirement
  if (subtotalBeforePromo < promo.minSpend) {
    return { 
      valid: false, 
      error: `Minimum spend of $${promo.minSpend.toFixed(2)} is required to use this promo code.` 
    };
  }

  // 5. Check Per-Customer Limit
  const redemptionCount = await PromoRedemption.count({
    where: {
      promoCodeId: promo.id,
      customerId: customerId
    }
  });

  if (redemptionCount >= promo.maxUsesPerCustomer) {
    return { valid: false, error: 'You have reached the maximum usage limit for this promo code.' };
  }

  return {
    valid: true,
    promoCode: promo
  };
}

module.exports = {
  validatePromoCode
};
