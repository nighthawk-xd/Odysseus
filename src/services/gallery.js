const photos = require('../config/voyage-photos.json');
const routes = require('../config/voyage-routes.json');

function localPhoto(key) {
  const path = '/images/voyages/' + key;
  return { ...photos[key], src: path + '.jpg', thumb: path + '-sm.jpg' };
}

const examples = ['at-sea', 'promenade-deck', 'wake', 'outdoor-dining', 'on-board', 'sunset-at-sea'];

function gallery(cruise) {
  const keys = Object.hasOwn(routes, cruise.title) ? routes[cruise.title] : examples;
  const supplied = [];
  for (const [index, url] of (cruise.images || []).entries()) {
    const alt = cruise.imageDescriptions?.[index];
    // The original demo records had unrelated stock URLs without captions.
    if (!alt && (keys !== examples || url.startsWith('https://images.unsplash.com/'))) continue;
    try {
      const image = new URL(url);
      if (image.protocol !== 'https:' || image.username || image.password) continue;
      supplied.push({ src:image.href, thumb:image.href, place:cruise.ship, type:'Operator photo', alt:alt || '' });
    } catch { continue; }
  }
  return [...supplied, ...keys.map(localPhoto)].slice(0, 6);
}

module.exports = gallery;
