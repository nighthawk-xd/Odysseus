// Run with npm run test:inventory against a local MongoDB 6+ instance.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'isolated-inventory-test';
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../src/server');
const { Booking, Cruise, Quote, User } = require('../src/models');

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
  const submit = async (quote, client = request(app)) => {
    const token = auth(customers.find(u=>u._id.equals(quote.userId)));
    const result = await client.post('/booking/pay').set('Authorization',token)
      .type('form').send({quoteId:quote.id,method:'card'}).expect(303);
    const challengeId = result.headers.location.split('/').pop();
    const { code } = await require('../src/models/DemoPayment').findById(challengeId);
    return client.post('/booking/checkout').set('Authorization',token).type('form').send({challengeId,code});
  };
  const decide = (b,decision) => request(app).post('/dashboard/owner/decision')
    .set('Authorization',auth(owner)).type('form').send({bookingRef:b.bookingRef,decision,reason:'Maintenance'});
  const remaining = async n => {
    const {body} = await request(app).get('/api/cruises/'+sailing.id).expect(200);
    assert.equal(body.data.capacityLeft,n);
    assert.equal((await Cruise.findById(sailing.id)).capacityLeft,n);
  };
  const race = async (list,winners) => {
    const results = await Promise.all(list.map(q=>submit(q)));
    assert.deepEqual(results.map(r=>r.status).sort(),list.map((_,i)=> i < winners ? 303 : 409));
    return Booking.find({status:'confirmed'});
  };

  const pairs = await quotes(2);
  const [booking] = await race(pairs,1);
  assert.equal(booking.holdUntil,undefined);
  assert.equal(booking.paymentStatus,'demo_paid');
  assert.equal(await Booking.countDocuments(),1);
  assert.deepEqual([...booking.seatNumbers],[1,2]);
  assert.equal(booking.cabinType.cabinNumber,'OCEANVIEW-001');
  await remaining(0);
  const customer = customers.find(u=>u._id.equals(booking.userId));
  const ticket = '/booking/confirmation/'+booking.bookingRef;
  await request(app).get(ticket).set('Authorization',auth(customer))
    .expect(200).expect(/Cruise ticket/).expect(/OCEANVIEW-001/).expect(/Seat 2/);
  await request(app).get(ticket).set('Authorization',auth(customers.find(u=>u!==customer))).expect(404);
  await request(app).get('/dashboard/owner').set('Authorization',auth(owner))
    .expect(200).expect(/2 confirmed/).expect(/Cancel booking/).expect(res=>assert.doesNotMatch(res.text,/Approve|Reject/));
  await request(app).post('/dashboard/owner/capacity').set('Authorization',auth(owner))
    .type('form').send({cruiseId:sailing.id,totalCapacity:1}).expect(409);
  await decide(booking,'approve').expect(400);
  await decide(booking,'reject').expect(400);
  await decide(booking,'delete').expect(303);
  await remaining(2);

  const singles = await quotes(1);
  const confirmed = await race(singles,2);
  assert.equal((await submit(pairs.find(q=>!q._id.equals(booking.quoteId)))).status,409);
  assert.equal(confirmed.length,2);
  assert.equal(new Set(confirmed.flatMap(b=>b.seatNumbers)).size,2);
  assert.equal(new Set(confirmed.map(b=>b.cabinType.cabinNumber)).size,2);
  await remaining(0);
  await decide(confirmed[0],'delete').expect(303);
  await remaining(1);
  await decide(confirmed[1],'delete').expect(303);
  await remaining(2);

  const [quote] = await quotes(2);
  await race([quote,quote],2);
  assert.equal(await Booking.countDocuments({quoteId:quote.id}),1);
  assert.equal(await Booking.countDocuments({status:'requested'}),0);
  await remaining(0);
  const client = request.agent(app);
  const token = auth(customers[0]);
  assert.equal((await submit(quote,client)).headers.location,'/thank-you');
  await client.get('/thank-you').set('Authorization',token).expect(200)
    .expect(/Cruise ticket/).expect(/Seat 1/).expect(/Demo payment complete/);
  await client.get('/dashboard/customer').set('Authorization',token)
    .expect(200).expect(/View ticket/);
});
