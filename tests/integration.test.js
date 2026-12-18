process.env.JWT_SECRET = 'integration-test-only';
const request = require('supertest');
const app = require('../src/server');
const { Cruise } = require('../src/models');

afterEach(() => jest.restoreAllMocks());

test('renders the EJS login page', async () => {
  await request(app).get('/login').expect(200).expect(/<form/i);
});

test('serves the active cruise catalog', async () => {
  const catalog = [{ title: 'Test Voyage' }];
  const find = jest.spyOn(Cruise, 'find').mockResolvedValue(catalog);
  await request(app).get('/api/cruises').expect(200, { success: true, count: 1, data: catalog });
  expect(find).toHaveBeenCalledWith({ status: 'active' });
});

test('demo admin login is unavailable', async () => {
  await request(app).get('/demo-login/admin').expect(404);
});
