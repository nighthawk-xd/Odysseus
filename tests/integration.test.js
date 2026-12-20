process.env.JWT_SECRET = 'integration-test-only';
const request = require('supertest');
const app = require('../src/server');
const { Cruise } = require('../src/models');

afterEach(() => jest.restoreAllMocks());

test('renders the EJS login page', async () => {
  await request(app).get('/login').expect(200).expect(/<form/i);
});

test('serves the active cruise catalog', async () => {
  jest.spyOn(require('../src/models').Booking,'find').mockReturnValue({lean: async () => []});
  const catalog = [new Cruise({title:'Test Voyage',totalCapacity:10,cabinTypes:[{id:'balcony',name:'Balcony'}]})];
  const find = jest.spyOn(Cruise, 'find').mockResolvedValue(catalog);
  const { body } = await request(app).get('/api/cruises').expect(200);
  expect(body).toMatchObject({ success:true, count:1, data:[{title:'Test Voyage',capacityLeft:10}] });
  expect(find).toHaveBeenCalledWith({ status: 'active' });
});

test('demo admin login is unavailable', async () => {
  await request(app).get('/demo-login/admin').expect(404);
});
