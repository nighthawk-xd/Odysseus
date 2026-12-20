process.env.JWT_SECRET = 'unit-test-secret';
process.env.SITE_URL = 'https://odysseus.example';
const request = require('supertest');
const app = require('../src/server');
const { Cruise } = require('../src/models');

afterEach(() => jest.restoreAllMocks());

test('missing pages offer working navigation and retain HTTP 404', async () => {
  const response = await request(app).get('/a-page-that-doesnt-exist').expect(404);
  expect(response.text).toContain('Page not found | Odysseus');
  expect(response.text).toContain('href="/cruises"');
  expect(response.headers['x-robots-tag']).toBe('noindex');
});

test('robots advertises the canonical sitemap and the sitemap includes active voyages', async () => {
  const find = jest.spyOn(Cruise, 'find').mockReturnValue({
    select: () => ({ lean: async () => [{ _id: 'aaaaaaaaaaaaaaaaaaaaaaaa' }] })
  });
  await request(app).get('/robots.txt').expect(200, 'User-agent: *\nAllow: /\nSitemap: https://odysseus.example/sitemap.xml\n');
  const { text } = await request(app).get('/sitemap.xml').expect(200).expect('Content-Type', /xml/);
  expect(find).toHaveBeenCalledWith({ status: 'active' });
  const urls = Array.from(text.matchAll(/<loc>(.*?)<\/loc>/g), match => match[1]);
  expect(urls).toEqual(['https://odysseus.example/privacy','https://odysseus.example/', 'https://odysseus.example/cruises', 'https://odysseus.example/cruises/aaaaaaaaaaaaaaaaaaaaaaaa']);
});

test('private pages have share metadata and the share image has the specified dimensions', async () => {
  const { text } = await request(app).get('/login').expect(200);
  expect(text).toContain('<title>Sign in | Odysseus</title>');
  expect(text).toContain('summary_large_image');
  for (const tag of ['title','description','type','url','image']) expect(text).toContain('property="og:' + tag + '"');
  const { body } = await request(app).get('/images/odysseus-share.png').expect(200).expect('Content-Type', /png/);
  expect([body.readUInt32BE(16), body.readUInt32BE(20)]).toEqual([1200,630]);
});

