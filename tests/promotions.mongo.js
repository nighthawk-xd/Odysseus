const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const request = require('supertest');
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = randomUUID();
const app = require('../src/server');
const { Booking, Cruise, Quote, User, PromoCode } = require('../src/models');
const Payment = require('../src/models/DemoPayment');
const { reconcile } = require('../src/services/promotions');

test('promo usage follows paid bookings and the last use is exclusive across sailings', async t => {
  const db = 'promo_test_' + randomUUID().replaceAll('-', '');
  await mongoose.connect('mongodb://127.0.0.1:27017/' + db, {serverSelectionTimeoutMS:3000});
  t.after(async () => {
    try {
      if (mongoose.connection.name === db) await mongoose.connection.dropDatabase();
    } finally { await mongoose.disconnect(); }
  });
  await Booking.createIndexes();
  const code = 'TEST90';
  const promo = await PromoCode.create({code, discountType:'percentage', discountValue:90,
    expirationDate:new Date(Date.now()+86400000), maxUses:2, minSpend:10});
  const count = async () => (await PromoCode.findById(promo.id)).usesCount;
  const participants = await Promise.all([0,1,2].map(async i => {
    const sailing = await Cruise.create({title:'Test',cruiseLine:'Test',ship:'Ship',destination:'Port',
      departureDate:new Date(Date.now()+172800000), nights:2, basePrice:100,
      totalCapacity:10,cabinTypes:[{id:'balcony',name:'Balcony',capacity:10}]});
    const password = randomUUID();
    const user = await User.create({name:'Guest',email:'promo'+i+'@example.test',password});
    const client = request.agent(app);
    await client.post('/login').send({email:user.email,password}).expect(302);
    const fare = {cruiseId:sailing.id,cabinTypeId:'balcony',passengerCount:1,
      passengerNames:'Traveler',passengerAges:32,promoCode:code.toLowerCase()};
    const quote = () => client.post('/booking/quote').type('form').send(fare);
    await quote().expect(303);
    const saved = await Quote.findOne({userId:user.id});
    assert.equal(saved.promoCode.code,code);
    const pay = await client.post('/booking/pay').send({quoteId:saved.id,method:'card'}).expect(303);
    const challengeId = pay.headers.location.split('/').pop();
    const payment = await Payment.findById(challengeId);
    const submit = value => client.post('/booking/checkout').send({challengeId,code:value});
    return {quote,client,submit:()=>submit(payment.code),wrong:()=>submit(payment.code==='000000'?'111111':'000000')};
  }));
  const [first, second, third] = participants;
  await first.wrong().expect(400);
  assert.equal(await count(),0);
  await first.submit().expect(303);
  await first.submit().expect(409);
  assert.equal(await count(),1);
  // Simulate a booking from before the usage counter fix.
  await Booking.updateOne({},{$unset:{'promoCode.redemption':1}});
  await PromoCode.updateOne({code},{$set:{usesCount:0}});
  await reconcile();
  await reconcile();
  assert.equal(await count(),1);
  await first.quote().expect(400).expect(/already used/);
  await first.client.post('/api/promos/validate').send({code,amount:100}).expect(400);
  const results = await Promise.all([second.submit(),third.submit()]);
  assert.deepEqual(results.map(r=>r.status).sort(),[303,409]);
  assert.match(results.find(r=>r.status===409).text,/usage limit/);
  assert.equal(await Booking.countDocuments(),2);
  assert.equal(await count(),2);
  await third.quote().expect(400).expect(/usage limit/);
});
