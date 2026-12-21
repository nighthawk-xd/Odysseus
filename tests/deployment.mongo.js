const test = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const mongoose = require('mongoose');
const request = require('supertest');

test('Vercel cold starts, proxy, EJS, readiness, account and shared limits',async t=>{
  const db = 'deployment_test_' + randomUUID().replaceAll('-','');
  const host = 'preview.example.test';
  Object.assign(process.env,{
    VERCEL:'1',VERCEL_ENV:'preview',VERCEL_URL:host,VERCEL_PROJECT_PRODUCTION_URL:'live.example.test',
    SITE_URL:'https://live.example.test',JWT_SECRET:randomUUID(),NODE_ENV:'production'
  });
  const {siteURL} = require('../src/config/hosting');
  assert.equal(siteURL(),'https://'+host);
  // Replace the connector only in this isolated test process. Never read deployment credentials.
  require('../src/config/db');
  let opens = 0;
  require.cache[require.resolve('../src/config/db')].exports = async () => {
    opens++;
    if (opens === 1) throw Error('offline');
    return mongoose.connect('mongodb://127.0.0.1:27017/'+db,{serverSelectionTimeoutMS:3000});
  };
  t.after(async()=>{
    try { if (mongoose.connection.name === db) await mongoose.connection.dropDatabase(); }
    finally { await mongoose.disconnect(); }
  });
  const app = require('../src/server');
  const headers = {Host:host,'X-Forwarded-Proto':'https','X-Forwarded-For':'192.0.2.40'};
  const get = path => request(app).get(path).set(headers);
  await request(app).get('/').set('Host',host).expect(308).expect('Location','https://'+host+'/');
  await get('/health').expect(503);
  await Promise.all(Array.from({length:6},()=>get('/health').expect(200,{status:'OK'})));
  assert.equal(opens,2);
  const connection = mongoose.connection;
  Object.defineProperty(connection,'readyState',{configurable:true,get:()=>0});
  try {
    await get('/health').expect(200,{status:'OK'});
    const ping = t.mock.method(connection.db,'command',async()=>{throw Error('offline');});
    await get('/health').expect(503);
    ping.mock.restore();
  } finally { delete connection.readyState; }
  const cruise = await require('../src/models/Cruise').create({
    title:'Deployment test',ship:'Example',destination:'Alaska',cruiseLine:'Example',
    departureDate:new Date(Date.now()+86400000),nights:2,basePrice:150
  });
  for (const path of ['/','/cruises','/cruises/'+cruise.id]) {
    await get(path).expect(200).expect('X-Robots-Tag','noindex')
      .expect(/Deployment test/).expect(/No reviews/).expect(/site-foot/);
  }
  process.env.SHOW_FICTIONAL_REVIEWS = 'true';
  await get('/cruises').expect(200).expect(/Ratings and reviews here are fictional/);
  await get('/cruises/'+cruise.id).expect(200).expect(/names, ratings and comments are fictional/);
  delete process.env.SHOW_FICTIONAL_REVIEWS;
  await get('/sitemap.xml').expect(200).expect(/preview\.example\.test/);
  await get('/missing-page').expect(404);
  await get('/.env').expect(404);
  const password = randomUUID();
  const registered = await request(app).post('/register').set(headers).set('Origin',siteURL())
    .type('form').send({name:'Traveler',email:'preview@example.test',password,confirmPassword:password}).expect(303);
  const cookies = registered.headers['set-cookie'];
  assert.ok(cookies.every(c=>c.includes('Secure') && c.includes('HttpOnly')));
  const session = cookies.map(c=>c.split(';')[0]).join('; ');
  await get('/booking/wallet').set('Cookie',session).expect(200).expect(/Demo wallet/);
  await get('/dashboard/admin').set('Cookie',session).expect(403);
  const RateStore = require('../src/services/rateStore');
  const a = new RateStore('test'), b = new RateStore('test');
  for (const store of [a,b]) store.init({windowMs:60000});
  const key = randomUUID();
  const results = await Promise.all([a.increment(key),b.increment(key)]);
  assert.deepEqual(results.map(r=>r.totalHits).sort(),[1,2]);
  assert.equal(await mongoose.connection.db.collection('maintenance').countDocuments(),1);
  assert.equal(opens,2);
});
