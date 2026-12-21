process.env.JWT_SECRET = 'api-test-only';
const request = require('supertest');
const app = require('../src/server');
const { Cruise } = require('../src/models');
const id = 'aaaaaaaaaaaaaaaaaaaaaaaa';

afterEach(() => jest.restoreAllMocks());

test('valid quote uses a listed cabin on an active voyage', async () => {
  jest.spyOn(require('../src/models').Booking,'find').mockReturnValue({lean: async () => []});
  const find = jest.spyOn(Cruise,'findOne').mockResolvedValue({status:'active',totalCapacity:10,departureDate:new Date(Date.now()+86400000),
    basePrice:1000, nights:3, cabinTypes:[{id:'balcony',name:'Balcony',priceMultiplier:1,capacity:2,maxGuests:4}]
  });
  jest.spyOn(require('../src/services/sessions'),'authenticate').mockResolvedValue({_id:id, role:'customer'});
  const { body } = await request(app).post('/api/quotes/calculate')
    .send({cruiseId:id,passengers:[{age:32},{age:0}],services:[]}).expect(200);
  expect(find).toHaveBeenCalledWith({_id:id,status:'active'});
  expect(body.quote.pricing.grandTotal).toBe(1120);
});

test('invalid passenger and duplicate services are rejected before lookup', async () => {
  const find = jest.spyOn(Cruise,'findOne');
  for (const override of [{passengers:[{age:-1}]},{services:['wifi','wifi']}]) {
    await request(app).post('/api/quotes/calculate')
      .send({cruiseId:id,passengers:[{age:30}],...override}).expect(400).expect('Content-Type',/json/);
  }
  expect(find).not.toHaveBeenCalled();
});

test('repeated promo submissions return the API rate-limit response', async () => {
  let response;
  for (let i=0;i<31;i++) response=await request(app).post('/api/promos/validate').send({code:''});
  expect(response.status).toBe(429);
  expect(response.body.success).toBe(false);
  expect(Number(response.headers['retry-after'])).toBeGreaterThan(0);
  expect(Number(response.headers['retry-after'])).toBeLessThanOrEqual(60);
});

