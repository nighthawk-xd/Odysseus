process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'isolated-inventory-test';
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../src/server');
const { Booking, Cruise, Quote, User } = require('../src/models');

test('demo OTP, wallet spending and refunds', async t => {
  const db = 'odysseus_pay_' + randomUUID().replaceAll('-', '');
  await mongoose.connect('mongodb://127.0.0.1:27017/' + db, { serverSelectionTimeoutMS: 3000 });
  t.after(async () => {
    try {
      if (mongoose.connection.name === db) await mongoose.connection.dropDatabase();
    } finally {
      await mongoose.disconnect();
    }
  });
  await Booking.createIndexes();
  const users = await User.create(Array.from({length:3}, (_,i) => ({
    name:'Test traveler', email:'test'+i+'@example.com', password:'TestOnly!', role:i ? 'customer' : 'owner'
  })));
  const [owner, ...customers] = users;
  const tokens = new Map();
  for (const user of users) {
    const login = await request(app).post('/login').type('form')
      .send({email:user.email,password:'TestOnly!'}).expect(302);
    const access = login.headers['set-cookie'].find(line=>line.startsWith('access_token='));
    tokens.set(user.id, access.split(';')[0].slice('access_token='.length));
  }
  const auth = user => 'Bearer ' + tokens.get(user.id);
  const sailing = await Cruise.create({
    title:'Test sailing', cruiseLine:'Test', ship:'Test ship', destination:'Test port',
    departureDate:new Date(Date.now()+172800000), nights:2, basePrice:100,
    totalCapacity:2, ownerId:owner._id, cabinTypes:[{id:'oceanview',name:'Ocean view',capacity:2,maxGuests:2}]
  });
  const quotes = size => Promise.all(customers.map(user => Quote.create({
    userId:user._id, cruiseId:sailing._id, cabinType:{id:'oceanview',name:'Ocean view'},
    passengers:Array.from({length:size}, () => ({name:'Guest',age:30})),
    pricing:{baseGrossTotal:100*size,grandTotal:112*size}
  })));
  const Payment = require('../src/models/DemoPayment');
  const inventory = require('../src/services/inventory');
  const [customer, stranger] = customers;
  const post = (path, data, user = customer) => request(app).post('/booking/' + path)
    .set('Authorization', auth(user)).type('form').send(data);
  const get = (path, user = customer) => request(app).get(path).set('Authorization', auth(user));
  async function challenge(path, data) {
    const result = await post(path, data).expect(303);
    const url = result.headers.location;
    await get(url, stranger).expect(409);
    const page = await get(url).expect(200).expect('X-Robots-Tag','noindex');
    const code = page.text.match(/Demo OTP <strong>(\d{6})/)[1];
    return { challengeId:url.split('/').pop(), code };
  }

  const topup = { amount:'112.25', method:'upi' };
  await post('wallet', { ...topup, amount:'-1' }).expect(400);
  await post('wallet', { ...topup, amount:'0.001' }).expect(400);
  await post('wallet', { ...topup, method:'wallet' }).expect(400);
  const expired = await challenge('wallet', topup);
  await Payment.updateOne({ _id:expired.challengeId }, { expiresAt:new Date(0) });
  await post('checkout', expired).expect(409);
  const attempts = await challenge('wallet', topup);
  for (let i=1; i<=5; i++) {
    await post('checkout', { ...attempts, code:'000000' }).expect(i===5 ? 409 : 400);
  }
  await post('checkout', attempts).expect(409);
  const first = await challenge('wallet', topup);
  await post('resend', { challengeId:first.challengeId }).expect(303);
  await post('checkout', first).expect(400);
  const payment = await Payment.findById(first.challengeId);
  const credit = { ...first, code:payment.code };
  await post('checkout', credit, stranger).expect(409);
  const results = await Promise.all([post('checkout',credit), post('checkout',credit)]);
  assert.deepEqual(results.map(r=>r.status).sort(), [303,409]);
  await get('/booking/wallet').expect(200).expect(/<strong>\$112\.25<\/strong>/);
  await get('/booking/wallet', stranger).expect(200).expect(/<strong>\$0\.00<\/strong>/);

  const [invalid] = await quotes(1);
  await Quote.updateOne({_id:invalid.id},{$set:{'pricing.grandTotal':1}});
  await post('pay',{quoteId:invalid.id,method:'card'}).expect(409);
  const [changed] = await quotes(1);
  const check = await challenge('pay',{quoteId:changed.id,method:'card'});
  await Quote.updateOne({_id:changed.id},{$set:{'pricing.baseGrossTotal':1}});
  await post('checkout',check).expect(409);
  assert.equal(await Booking.countDocuments({quoteId:changed.id}),0);

  const [soldOut] = await quotes(1);
  const pending = await challenge('pay', { quoteId:soldOut.id, method:'wallet' });
  assert.equal(await inventory.setCapacity(sailing.id, owner.id, 0),303);
  await post('checkout', pending).expect(409).expect(/Check availability/);
  await get('/booking/wallet').expect(/<strong>\$112\.25<\/strong>/);
  assert.equal(await inventory.setCapacity(sailing.id, owner.id, 2),303);

  const [a] = await quotes(1);
  const [b] = await quotes(1);
  await post('checkout', { quoteId:a.id }).expect(400);
  await post('pay', { quoteId:a.id, method:'upi' }, stranger).expect(404);
  await post('pay', { quoteId:a.id, method:'card', amount:'1' }).expect(400);
  const spend = quote => challenge('pay', { quoteId:quote.id, method:'wallet' });
  const codes = await Promise.all([spend(a), spend(b)]);
  await Promise.all(codes.map(data=>post('checkout',data)));
  assert.equal(await Booking.countDocuments(), 1);
  const booking = await Booking.findOne();
  assert.equal(booking.paymentDetails.amountCents,11200);
  await get('/booking/wallet').expect(/<strong>\$0\.25<\/strong>/);
  assert.equal(await inventory.deleteBooking(booking.bookingRef, owner.id, 'Repairs'),303);
  await get('/booking/wallet').expect(/<strong>\$112\.25<\/strong>/).expect(/Refund ODY/);

  for (const method of ['card', 'upi', 'wallet']) {
    const [quote] = await quotes(1);
    await post('checkout',await challenge('pay',{ quoteId:quote.id, method })).expect(303);
    const { bookingRef } = await Booking.findOne({ quoteId:quote.id });
    const action = 'cancel/' + bookingRef;
    const preview = { expectedCents:'5600' };
    await get('/dashboard/customer').expect(/Wallet refund \(50%\)/);
    await get('/booking/confirmation/' + bookingRef).expect(/Confirm cancellation/);
    await post(action, preview, stranger).expect(409);
    await post(action, { expectedCents:'10080' }).expect(409);
    const responses = await Promise.all([post(action,preview),post(action,preview)]);
    assert.deepEqual(responses.map(r=>r.status).sort(), [303,409]);
    await get('/booking/confirmation/' + bookingRef).expect(/Cancelled by you/).expect(/\$56.00.*refunded to your wallet/);
    assert.equal((await Cruise.findById(sailing.id)).capacityLeft,2);
    assert.equal((await Booking.findOne({ bookingRef })).walletRefundCents,5600);
  }
  await get('/booking/wallet').expect(/<strong>\$168\.25<\/strong>/);

  const [c] = await quotes(1);
  await post('checkout',await spend(c)).expect(303);
  const [d] = await quotes(1);
  await post('checkout',await challenge('pay',{ quoteId:d.id, method:'upi' })).expect(303);
  assert.equal(await inventory.archiveSailing(sailing.id, owner, 'Weather'),303);
  assert.equal(await Booking.countDocuments({paymentStatus:'demo_refunded'}),6);
  await get('/booking/wallet').expect(/<strong>\$168\.25<\/strong>/);
});
