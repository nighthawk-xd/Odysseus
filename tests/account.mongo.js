const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const request = require('supertest');
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = randomUUID();
const app = require('../src/server');
const { User, Booking, Cruise, Quote } = require('../src/models');
const Session = require('../src/models/Session');

test('account pages, profile, session management and deletion', async t => {
  const db = 'odysseus_account_' + randomUUID().replaceAll('-', '');
  await mongoose.connect('mongodb://127.0.0.1:27017/' + db, { serverSelectionTimeoutMS:3000 });
  t.after(async () => {
    try {
      if (mongoose.connection.name === db) await mongoose.connection.dropDatabase();
    } finally { await mongoose.disconnect(); }
  });
  const password = 'TemporaryTest1!';
  const deletion = { currentPassword:password, confirmation:'DELETE' };
  const client = request.agent(app);
  const other = request.agent(app);
  const user = await User.create({name:'Account test',email:'test@example.com',password});
  const login = agent => agent.post('/login').type('form').send({email:user.email,password}).expect(302);
  await client.get('/account').expect(302).expect('Location','/login?redirect=%2Faccount');
  await login(client);
  await login(other);
  await client.get('/account').expect(200).expect(/My profile/).expect('X-Robots-Tag','noindex');
  await client.post('/account').type('form').send({name:'Updated',role:'admin'}).expect(400);
  await client.post('/account').type('form').send({name:'Updated',phone:'+1 555 123 4567'}).expect(303);
  await client.get('/account').expect(/Updated/).expect(/555 123/);
  await client.get('/account/password').expect(/currentPassword/);
  await client.get('/account/sessions').expect(/2 active sessions/);
  await client.post('/account/sessions').type('form').send({company_website:''}).expect(303);
  await other.get('/account').set('Accept','application/json').expect(401);
  await client.get('/account/sessions').expect(/1 active session/);
  await client.post('/account/delete').type('form').send({...deletion,confirmation:'no'}).expect(400);
  await client.post('/account/delete').type('form').send({...deletion,currentPassword:'wrong'}).expect(403);
  const sailing = await Cruise.create({
    ownerId:user._id, title:'Test', destination:'Test', ship:'Test', cruiseLine:'Test',
    basePrice:100, totalCapacity:10, nights:2, departureDate:new Date(Date.now()+86400000)
  });
  const remove = () => client.post('/account/delete').type('form').send(deletion);
  await remove().expect(409).expect(/Archive your active sailings/);
  await Cruise.updateOne({_id:sailing._id},{$set:{status:'archived'}});
  const trip = await Booking.create({
    userId:user._id, cruiseId:sailing._id, bookingRef:'ODY-TEST01', status:'confirmed',
    customerDetails:{firstName:'Sensitive',email:user.email}, passengers:[{name:'Passenger',age:37}],
    pricingBreakdown:{baseGrossTotal:100,grandTotal:112}
  });
  await remove().expect(409).expect(/ongoing trip/);
  await Booking.updateOne({_id:trip._id},{$set:{status:'cancelled'}});
  await User.updateOne({_id:user._id},{$set:{role:'admin'}});
  await remove().expect(409).expect(/another administrator/);
  await User.updateOne({_id:user._id},{$set:{role:'customer'}});
  await Quote.create({userId:user._id,cruiseId:sailing._id});
  await remove().expect(303);
  assert.equal(await User.countDocuments(),0);
  assert.equal(await Session.countDocuments(),0);
  assert.equal(await Quote.countDocuments(),0);
  assert.equal((await Cruise.findById(sailing._id)).ownerId,undefined);
  const history = await Booking.findById(trip._id);
  assert.equal(history.userId,undefined);
  assert.equal(history.passengers[0].name,'Guest');
  assert.ok(!JSON.stringify(history).includes(user.email));
  await client.get('/account').set('Accept','application/json').expect(401);
});
