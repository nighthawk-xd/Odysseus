const { calculateQuote } = require('../src/services/pricingService');
const PromoCode = require('../src/models/PromoCode');
const cruise = { basePrice: 1000, nights: 3, cabinTypes: [{ id: 'balcony', priceMultiplier: 1 }] };

afterEach(() => jest.restoreAllMocks());

test.each([[0, 0], [4, 0], [5, 500], [11, 500], [12, 750], [17, 750], [18, 1000]])(
  'age %i has fare %i', async (age, fare) => {
    const result = await calculateQuote({ cruise, passengers: [{ age }] });
    expect(result.passengers[0].calculatedFare).toBe(fare);
  }
);

test('applies group savings, services, promotion and tax in order', async () => {
  const Booking = require('../src/models/Booking');
  jest.spyOn(Booking, 'findOne').mockReturnValue({sort:()=>({select:()=>({lean:async()=>null})})});
  jest.spyOn(Booking, 'countDocuments').mockResolvedValue(0);
  jest.spyOn(PromoCode, 'findOne').mockResolvedValue(new PromoCode({ code: 'SAVE', discountType: 'percentage', discountValue: 10 }));
  const { pricing } = await calculateQuote({
    cruise, passengers: [{ age: 30 }, { age: 30 }, { age: 6 }],
    serviceKeys: ['insurance', 'wifi'], promoCodeString: 'SAVE', userId:'customer'
  });
  expect(pricing).toMatchObject({ groupDiscountSavings: 125, servicesTotal: 375, promoDiscountSavings: 275, grandTotal: 2772 });
});
