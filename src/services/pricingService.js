const PromoCode = require('../models/PromoCode');

/**
 * Age Band Rules
 */
const AGE_BANDS = [
  { name: 'Infant', minAge: 0, maxAge: 4, multiplier: 0.0, label: 'Free (0-4 yrs)' },
  { name: 'Child', minAge: 5, maxAge: 11, multiplier: 0.5, label: '50% Off (5-11 yrs)' },
  { name: 'Teen', minAge: 12, maxAge: 17, multiplier: 0.75, label: '25% Off (12-17 yrs)' },
  { name: 'Adult', minAge: 18, maxAge: 120, multiplier: 1.0, label: 'Standard (18+ yrs)' },
];

/**
 * Group Discount Tiers
 */
const GROUP_TIERS = [
  { minPassengers: 1, maxPassengers: 2, discountPercent: 0 },
  { minPassengers: 3, maxPassengers: 4, discountPercent: 0.05 },
  { minPassengers: 5, maxPassengers: 6, discountPercent: 0.10 },
  { minPassengers: 7, maxPassengers: 999, discountPercent: 0.15 },
];

/**
 * Optional Available Services
 */
const AVAILABLE_SERVICES = {
  insurance: { id: 'insurance', name: 'Comprehensive Maritime Insurance', price: 80.0, billingType: 'flat', description: '$80 per guest' },
  excursion: { id: 'excursion', name: 'VIP Guided Shore Excursions', price: 120.0, billingType: 'flat', description: '$120 per guest' },
  wifi: { id: 'wifi', name: 'High-Speed Starlink Wi-Fi', price: 15.0, billingType: 'per_night', description: '$15/night per guest' },
  beverage: { id: 'beverage', name: 'Premium Beverage & Champagne Package', price: 45.0, billingType: 'per_night', description: '$45/night per guest' },
};

function getAgeBand(age) {
  const numAge = Number(age);
  const found = AGE_BANDS.find(b => numAge >= b.minAge && numAge <= b.maxAge);
  return found || { name: 'Adult', multiplier: 1.0, label: 'Standard (18+ yrs)' };
}

function getGroupDiscountPercent(passengerCount) {
  const count = Number(passengerCount) || 1;
  const tier = GROUP_TIERS.find(t => count >= t.minPassengers && count <= t.maxPassengers);
  return tier ? tier.discountPercent : 0;
}

/**
 * Calculate comprehensive cruise quote
 */
async function calculateQuote({
  cruise,
  cabinTypeId = 'balcony',
  passengers = [],
  serviceKeys = [],
  promoCodeString = '',
  customerEmail = '',
}) {
  const baseCruiseRate = Number(cruise.basePrice) || 1000;
  const nights = Number(cruise.nights) || 7;

  // Find cabin multiplier
  const cabin = (cruise.cabinTypes && cruise.cabinTypes.find(c => c.id === cabinTypeId)) || {
    id: 'balcony',
    name: 'Luxury Balcony Suite',
    priceMultiplier: 1.25,
  };
  const cabinMultiplier = cabin.priceMultiplier || 1.0;
  const singlePassengerStandardFare = Math.round(baseCruiseRate * cabinMultiplier * 100) / 100;

  // 1. Process Passengers & Age Discounts
  let rawGrossTotal = 0;
  let discountedPassengerTotal = 0;
  const evaluatedPassengers = passengers.map((p, idx) => {
    const age = Number(p.age ?? 30);
    const band = getAgeBand(age);
    const calculatedFare = Math.round(singlePassengerStandardFare * band.multiplier * 100) / 100;
    
    rawGrossTotal += singlePassengerStandardFare;
    discountedPassengerTotal += calculatedFare;

    return {
      title: p.title || 'Guest',
      name: p.name || `Passenger ${idx + 1}`,
      age,
      ageBand: band.name,
      baseRate: singlePassengerStandardFare,
      multiplier: band.multiplier,
      calculatedFare,
    };
  });

  const ageDiscountSavings = Math.max(0, Math.round((rawGrossTotal - discountedPassengerTotal) * 100) / 100);

  // 2. Group Volume Discount
  const passengerCount = evaluatedPassengers.length;
  const groupDiscountPercent = getGroupDiscountPercent(passengerCount);
  const groupDiscountSavings = Math.round(discountedPassengerTotal * groupDiscountPercent * 100) / 100;
  const passengerSubtotalAfterGroup = Math.max(0, discountedPassengerTotal - groupDiscountSavings);

  // 3. Optional Services
  let servicesTotal = 0;
  const evaluatedServices = [];

  for (const key of serviceKeys) {
    const svc = AVAILABLE_SERVICES[key];
    if (svc) {
      let svcPrice = 0;
      if (svc.billingType === 'per_night') {
        svcPrice = svc.price * nights * passengerCount;
      } else {
        svcPrice = svc.price * passengerCount;
      }
      servicesTotal += svcPrice;
      evaluatedServices.push({
        id: svc.id,
        name: svc.name,
        unitPrice: svc.price,
        billingType: svc.billingType,
        totalPrice: svcPrice,
      });
    }
  }

  // 4. Subtotal Before Promo
  const subtotalBeforePromo = passengerSubtotalAfterGroup + servicesTotal;

  // 5. Promo Code Application
  let promoDiscountSavings = 0;
  let appliedPromo = null;
  let promoMessage = '';

  if (promoCodeString && promoCodeString.trim()) {
    const cleanCode = promoCodeString.trim().toUpperCase();
    const promoDoc = await PromoCode.findOne({ code: cleanCode, isActive: true });

    if (!promoDoc) {
      promoMessage = `Promo code "${cleanCode}" is invalid or expired.`;
    } else {
      const now = new Date();
      if (promoDoc.expirationDate && new Date(promoDoc.expirationDate) < now) {
        promoMessage = `Promo code "${cleanCode}" has expired.`;
      } else if (promoDoc.maxUses && promoDoc.usesCount >= promoDoc.maxUses) {
        promoMessage = `Promo code "${cleanCode}" has reached its maximum redemptions.`;
      } else if (promoDoc.minSpend && subtotalBeforePromo < promoDoc.minSpend) {
        promoMessage = `Promo code requires minimum spend of $${promoDoc.minSpend.toFixed(2)}.`;
      } else {
        // Valid promo
        if (promoDoc.discountType === 'percentage') {
          promoDiscountSavings = Math.round((subtotalBeforePromo * (promoDoc.discountValue / 100)) * 100) / 100;
        } else {
          promoDiscountSavings = Math.min(subtotalBeforePromo, promoDoc.discountValue);
        }
        appliedPromo = {
          code: promoDoc.code,
          discountType: promoDoc.discountType,
          discountValue: promoDoc.discountValue,
          savings: promoDiscountSavings,
        };
        promoMessage = `Promo "${promoDoc.code}" successfully applied! Saved $${promoDiscountSavings.toFixed(2)}.`;
      }
    }
  }

  const subtotalAfterPromo = Math.max(0, subtotalBeforePromo - promoDiscountSavings);

  // 6. Taxes & Port Authority Fees (12%)
  const taxRate = 0.12;
  const taxAmount = Math.round(subtotalAfterPromo * taxRate * 100) / 100;

  // 7. Grand Total
  const grandTotal = Math.round((subtotalAfterPromo + taxAmount) * 100) / 100;

  return {
    cruise,
    cabin,
    passengers: evaluatedPassengers,
    optionalServices: evaluatedServices,
    promo: appliedPromo,
    promoMessage,
    pricing: {
      rawGrossTotal: Math.round(rawGrossTotal * 100) / 100,
      ageDiscountSavings,
      groupDiscountPercent: groupDiscountPercent * 100,
      groupDiscountSavings,
      passengerSubtotalAfterGroup: Math.round(passengerSubtotalAfterGroup * 100) / 100,
      servicesTotal: Math.round(servicesTotal * 100) / 100,
      subtotalBeforePromo: Math.round(subtotalBeforePromo * 100) / 100,
      promoDiscountSavings,
      subtotalAfterPromo: Math.round(subtotalAfterPromo * 100) / 100,
      taxRate: taxRate * 100,
      taxAmount,
      grandTotal,
    },
  };
}

module.exports = {
  calculateQuote,
  AGE_BANDS,
  GROUP_TIERS,
  AVAILABLE_SERVICES,
  getAgeBand,
};
