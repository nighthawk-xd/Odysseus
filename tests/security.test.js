process.env.JWT_SECRET = require('node:crypto').randomUUID();
const request = require('supertest');
const app = require('../src/server');
const { checkDatabase } = require('../src/config/db');
const { Cruise, Booking } = require('../src/models');

afterEach(() => jest.restoreAllMocks());

test('browser headers restrict active content and cross-origin access', async () => {
  const {headers} = await request(app).get('/login').set('Origin','https://outside.example').expect(200);
  expect(headers['x-powered-by']).toBeUndefined();
  expect(headers['access-control-allow-origin']).toBeUndefined();
  expect(headers['x-frame-options']).toBe('DENY');
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['content-security-policy']).toContain("script-src-attr 'none'");
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
  await request(app).post('/logout').set('Origin','https://outside.example').expect(403);
  await request(app).post('/logout').set('Sec-Fetch-Site','same-site').expect(403);
  await request(app).post('/logout').set('Referer','https://outside.example/page').expect(403);
});

test('private files are outside the static asset allowlist', async () => {
  for (const path of ['/.env','/.git/config','/database.sqlite','/package.json','/src/server.js','/security-scan.cjs']) {
    await request(app).get(path).expect(404);
  }
  await request(app).get('/js/app.js').expect(200);
});

test('registration cannot grant roles and writes require scalar validated fields', async () => {
  const password = require('node:crypto').randomUUID();
  const data = {name:'Traveler', email:'person@example.test',password,confirmPassword:password};
  for (const role of ['admin','owner']) await request(app).post('/register').send({...data,role}).expect(400);
  await request(app).post('/login').send({email:{},password}).expect(400);
  await request(app).post('/register').send({...data,password:'x'.repeat(73),confirmPassword:'x'.repeat(73)}).expect(400);
  await request(app).post('/login').send({email:data.email,password,redirectUrl:'//outside.example'}).expect(400);
  await request(app).post('/login').send({email:'a'.repeat(34000)}).expect(413);
});

test('private API operations require sign-in and catalog responses omit owner and internal fields', async () => {
  const cruiseId = 'a'.repeat(24);
  await request(app).post('/api/promos/validate').send({code:'TEST'}).expect(401);
  await request(app).post('/api/quotes/calculate').send({cruiseId,passengers:[{age:26}]}).expect(401);
  jest.spyOn(Cruise,'findOne').mockResolvedValue({_id:cruiseId,title:'Island',ownerId:'private',
    archiveReason:'private',totalCapacity:5,cabinTypes:[{id:'balcony',capacity:2,_id:'private'}]});
  jest.spyOn(Booking,'find').mockReturnValue({lean:async () => []});
  const result = await request(app).get('/api/cruises/'+cruiseId).expect(200);
  expect(result.body.data.title).toBe('Island');
  expect(result.text).not.toContain('private');
});

test('production rejects unauthenticated databases, plaintext connections and demo identities', () => {
  expect(() => checkDatabase('mongodb://127.0.0.1/test',true)).toThrow();
  expect(() => checkDatabase('mongodb://127.0.0.1/test?tls=true',true)).toThrow();
  expect(() => checkDatabase('mongodb://127.0.0.1/test',false)).not.toThrow();
  const mode = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = 'production';
    expect(require('../src/config/demo')('ADMIN@odysseus.com')).toBe(true);
  } finally { process.env.NODE_ENV = mode; }
});
