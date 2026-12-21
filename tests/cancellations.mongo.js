const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const request = require('supertest');
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = randomUUID();
const app = require('../src/server');
const { User, Booking, Cruise } = require('../src/models');

test('cancellation reasons reach only affected travelers and remain on their tickets', async t => {
  const db = 'odysseus_cancel_' + randomUUID().replaceAll('-', '');
  await mongoose.connect('mongodb://127.0.0.1:27017/' + db, {serverSelectionTimeoutMS:3000});
  t.after(async () => {
    try {
      if (mongoose.connection.name === db) await mongoose.connection.dropDatabase();
    } finally { await mongoose.disconnect(); }
  });
  const password = 'TemporaryPassword1!';
  const [owner,other,...customers] = await User.create(['owner','owner','customer','customer','customer']
    .map((role,i)=>({name:'Test user',email:'test'+i+'@example.com',role,password})));
  const signIn = async user => {
    const client = request.agent(app);
    await client.post('/login').type('form').send({email:user.email,password}).expect(302);
    return client;
  };
  const cruise = await Cruise.create({
    title:'Island cruise', departureDate:new Date(Date.now()+86400000), nights:3, ship:'Island ship',
    cruiseLine:'Line', destination:'Island', basePrice:100, ownerId:owner._id,
    totalCapacity:3, capacityLeft:0, cabinTypes:[{id:'balcony',name:'Balcony',capacity:3,maxGuests:2}]
  });
  const bookings = await Booking.create(customers.map((user,i)=>({
    userId:user._id, cruiseId:cruise._id, bookingRef:'ODY-TEST0'+i, status:'confirmed',
    cabinType:{id:'balcony',name:'Balcony',cabinNumber:'B'+i},seatNumbers:[i+1],
    customerDetails:{firstName:user.name,email:user.email}, passengers:[{name:'Guest',age:25}],
    pricingBreakdown:{baseGrossTotal:100,grandTotal:112}
  })));
  const operator = await signIn(owner);
  const outsider = await signIn(other);
  const cancel = (client,reason) => client.post('/dashboard/owner/decision').type('form')
    .send({bookingRef:bookings[0].bookingRef,decision:'delete',reason});
  const archive = (client,reason) => client.post('/cruises/delete/'+cruise.id).type('form').send({reason});
  await cancel(operator,'   ').expect(400);
  await archive(operator,'').expect(400);
  await archive(operator,'x'.repeat(501)).expect(400);
  await cancel(outsider,'Incorrect owner').expect(404);
  await archive(outsider,'Incorrect owner').expect(404);
  await cancel(operator,'Cabin <repair> needed').expect(303);
  assert.equal((await Cruise.findById(cruise.id)).capacityLeft,1);
  const traveler = await signIn(customers[0]);
  const second = await signIn(customers[1]);
  const read = client => client.post('/account/notices/read').send({references:[bookings[0].bookingRef]});
  await second.get('/dashboard/customer').expect(200).expect(res=>assert.doesNotMatch(res.text,/cancel-flash|repair/));
  await read(second).expect(204);
  await traveler.get('/dashboard/customer').expect(200).expect(/cancel-flash/).expect(/Cabin &lt;repair&gt; needed/);
  await read(traveler).expect(204);
  await traveler.get('/dashboard/customer').expect(200).expect(res=>assert.doesNotMatch(res.text,/cancel-flash/));
  await archive(operator,'Ship maintenance').expect(303);
  await archive(operator,'Wrong reason').expect(409);
  assert.equal(await Booking.countDocuments({status:'cancelled'}),3);
  assert.equal(await Booking.countDocuments({cancellationUnread:true}),2);
  const archived = await Cruise.findById(cruise.id).select('+archiveReason');
  assert.equal(archived.archiveReason,'Ship maintenance');
  assert.equal(archived.status,'archived');
  await traveler.get('/booking/confirmation/'+bookings[0].bookingRef)
    .expect(/Cabin &lt;repair&gt; needed/).expect(res=>assert.doesNotMatch(res.text,/Ship maintenance/));
  await second.get('/account').expect(/cancel-flash/).expect(/Ship maintenance/);
  const third = await signIn(customers[2]);
  await third.get('/dashboard/customer').expect(/cancelled your sailing/).expect(/Ship maintenance/);
  await third.get('/booking/confirmation/'+bookings[2].bookingRef).expect(/Cancelled ticket/).expect(/Ship maintenance/);
});
