const request = require('supertest');
process.env.JWT_SECRET = require('node:crypto').randomUUID();
const app = require('../src/server');
afterEach(()=>jest.restoreAllMocks());

test('security events report bursts without recording submitted values or raw addresses', async () => {
  const log = jest.spyOn(console,'warn').mockImplementation(()=>{});
  for (let i=0; i<5; i++) {
    await request(app).post('/login?unused=sensitive').send({email:'sensitive@',password:'sensitive'}).expect(400);
  }
  const events = log.mock.calls.map(([entry])=>JSON.parse(entry));
  expect(events.at(-1)).toMatchObject({category:'security',event:'invalid_request',count:5,severity:'alert'});
  expect(JSON.stringify(events)).not.toMatch(/sensitive|127\.0\.0\.1/);
});

test('rejects file uploads and isolates reset pages from caching and analytics', async () => {
  jest.spyOn(console,'warn').mockImplementation(()=>{});
  await request(app).post('/account').attach('file',Buffer.from('sample'),'notes.txt').expect(415);
  await request(app).post('/account').type('text/plain').send('sample').expect(415);
  await request(app).get('/reset-password').expect(200).expect('X-Robots-Tag','noindex')
    .expect('Cache-Control',/no-store/).expect('Referrer-Policy','no-referrer').expect(/data-measurement=""/);
});
