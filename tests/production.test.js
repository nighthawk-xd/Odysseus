process.env.NODE_ENV = 'production';
process.env.SITE_URL = 'https://cruises.example';
process.env.JWT_SECRET = require('node:crypto').randomBytes(32).toString('hex');
process.env.TRUST_PROXY = 'loopback';
const request = require('supertest');
const app = require('../src/server');

test('production enforces HTTPS and same-origin browser writes behind a trusted proxy', async () => {
  await request(app).get('/login').expect(308).expect('Location','https://cruises.example/login');
  const https = { 'X-Forwarded-Proto': 'https', Host:'cruises.example' };
  await request(app).get('/login').set(https).expect(200)
    .expect('Strict-Transport-Security',/max-age=31536000/)
    .expect('Content-Security-Policy',/upgrade-insecure-requests/);
  await request(app).post('/logout').set(https).expect(403);
  await request(app).post('/logout').set(https).set('Origin','https://other.example').expect(403);
  const result = await request(app).post('/logout').set(https).set('Origin',process.env.SITE_URL).expect(303);
  expect(result.headers['set-cookie'].every(c => c.includes('Secure') && c.includes('HttpOnly'))).toBe(true);
});
