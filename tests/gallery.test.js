const fs = require('node:fs');
const path = require('node:path');
const gallery = require('../src/services/gallery');
const routes = require('../src/config/voyage-routes.json');
const sailings = require('../src/seed/sailings');

test('each catalog route has six different local photos, with captions and credits', () => {
  const covers = new Set();
  for (const title of Object.keys(routes)) {
    const photos = gallery({ title });
    covers.add(photos[0].src);
    expect(photos).toHaveLength(6);
    expect(new Set(photos.map(p => p.src)).size).toBe(6);
    for (const photo of photos) {
      expect(photo.alt).toBeTruthy();
      expect(photo.by).toBeTruthy();
      expect(photo.link).toMatch(/^https:\/\/unsplash\.com\/photos\//);
      for (const url of [photo.src, photo.thumb]) {
        expect(fs.statSync(path.join(__dirname, '../public', url)).size).toBeGreaterThan(1000);
      }
    }
  }
  expect(covers.size).toBe(Object.keys(routes).length);
  for (const trip of sailings('owner1', 'owner2', [])) {
    expect(Object.hasOwn(routes, trip.title)).toBe(true);
  }
});

test('new listings keep valid operator photos and fill remaining slots with examples', () => {
  const photos = gallery({
    title:'New route', ship:'Test ship',
    images:['https://example.org/port.jpg','javascript:invalid'],
    imageDescriptions:['Harbor entrance', 'Invalid']
  });
  expect(photos).toHaveLength(6);
  expect(photos[0]).toMatchObject({ src:'https://example.org/port.jpg', alt:'Harbor entrance' });
  expect(photos.slice(1).every(photo => photo.type === 'Cruise example')).toBe(true);
});
