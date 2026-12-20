// Run with npm run test:inventory against a local MongoDB 6+ instance.
process.env.JWT_SECRET = 'isolated-inventory-test';
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const app = require('../src/server');
const { Booking, Cruise, Quote, User } = require('../src/models');
const inventory = require('../src/services/inventory');

test('concurrent checkout on a sailing with two places left', async t => {
  const db = 'odysseus_race_' + randomUUID().replaceAll('-', '');
  await mongoose.connect('mongodb://127.0.0.1:27017/' + db, { serverSelectionTimeoutMS: 3000 });
  t.after(async () => {
    try {
      if (mongoose.connection.name === db) await mongoose.connection.dropDatabase();
    } finally {
      await mongoose.disconnect();
    }
  });
  await Booking.createIndexes();
  const users = await User.create(Array.from({length:7}, (_,i) => ({
    name:'Test traveler', email:'test'+i+'@example.com', password:'TestOnly!', role:i ? 'customer' : 'owner'
  })));
  const [owner, ...customers] = users;
  const auth = user => 'Bearer ' + jwt.sign({id:user.id}, process.env.JWT_SECRET);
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
  const submit = quote => request(app).post('/booking/checkout')
    .set('Authorization',auth(customers.find(u=>u._id.equals(quote.userId)))).type('form').send({quoteId:quote.id});
  const decide = (b,decision) => request(app).post('/dashboard/owner/decision')
    .set('Authorization',auth(owner)).type('form').send({bookingRef:b.bookingRef,decision});
  const remaining = async n => {
    const {body} = await request(app).get('/api/cruises/'+sailing.id).expect(200);
    assert.equal(body.data.capacityLeft,n);
    assert.equal((await Cruise.findById(sailing.id)).capacityLeft,n);
  };
  const race = async (list,winners) => {
    const results = await Promise.all(list.map(submit));
    assert.deepEqual(results.map(r=>r.status).sort(),list.map((_,i)=> i < winners ? 303 : 409));
    return Booking.find({status:'requested'});
  };

  const pairs = await quotes(2);
  const [hold] = await race(pairs,1);
  assert.equal(hold.holdUntil > new Date(),true);
  assert.equal(await Booking.countDocuments(),1);
  assert.deepEqual([...hold.seatNumbers],[1,2]);
  await remaining(0);
  await request(app).get('/dashboard/owner').set('Authorization',auth(owner)).expect(200).expect(/2 on hold/);
  await request(app).post('/dashboard/owner/capacity').set('Authorization',auth(owner))
    .type('form').send({cruiseId:sailing.id,totalCapacity:1}).expect(409);
  await decide(hold,'approve').expect(303);
  await remaining(0);
  await decide(hold,'delete').expect(303);
  await remaining(2);

  const singles = await quotes(1);
  const held = await race(singles,2);
  await submit(pairs.find(q=>!q._id.equals(hold.quoteId))).expect(409).expect(/Check availability/);
  assert.equal(held.length,2);
  assert.equal(new Set(held.flatMap(b=>b.seatNumbers)).size,2);
  assert.equal(new Set(held.map(b=>b.cabinType.cabinNumber)).size,2);
  await remaining(0);
  await decide(held[0],'reject').expect(303);
  await remaining(1);
  await request(app).post('/booking/cancel/'+held[1].bookingRef)
    .set('Authorization',auth(customers.find(u=>u._id.equals(held[1].userId)))).type('form').send({company_website:''}).expect(303);
  await remaining(2);

  const [quote] = await quotes(2);
  await race([quote,quote],2);
  assert.equal(await Booking.countDocuments({quoteId:quote.id}),1);
  await Booking.updateOne({quoteId:quote.id},{$set:{holdUntil:new Date(0)}});
  await inventory.expireHolds();
  const expired = await Booking.findOne({quoteId:quote.id});
  assert.equal(expired.status,'expired');
  await decide(expired,'approve').expect(409);
  await remaining(2);
  await submit((await quotes(2))[0]).expect(303);
  await remaining(0);
});
