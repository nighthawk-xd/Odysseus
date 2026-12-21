const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const request = require('supertest');
const bcrypt = require('bcryptjs');
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = randomUUID();
const app = require('../src/server');
const User = require('../src/models/User');

test('admin changes require reauthentication and revoke the affected account sessions', async t => {
  const db = 'security_test_' + randomUUID().replaceAll('-', '');
  await mongoose.connect('mongodb://127.0.0.1:27017/' + db, {serverSelectionTimeoutMS:3000});
  t.after(async () => {
    try {
      if (mongoose.connection.name === db) await mongoose.connection.dropDatabase();
    } finally { await mongoose.disconnect(); }
  });
  const password = randomUUID();
  const admin = await User.create({name:'Administrator',email:'admin@example.test',role:'admin',password});
  const customer = await User.create({name:'<b>Traveler</b>',email:'user@example.test',password});
  const legacy = await bcrypt.hash(password, 10);
  await User.collection.updateOne({_id:customer._id}, {$set:{password:legacy}});
  const manager = request.agent(app);
  const traveler = request.agent(app);
  const login = (agent, user) => agent.post('/login').type('form').send({email:user.email,password}).expect(302);
  await login(manager, admin);
  await login(traveler, customer);
  assert.equal((await User.findById(customer._id)).password, undefined);
  assert.equal(bcrypt.getRounds((await User.findById(customer._id).select('+password')).password), 12);
  const cruise = await require('../src/models/Cruise').create({
    title:'Role test', cruiseLine:'Line', ship:'Ship', destination:'Alaska', basePrice:400,
    nights:3,departureDate:new Date(Date.now()+86400000),cabinTypes:[{id:'balcony',name:'Balcony'}]
  });
  const id = cruise.id;
  const staffOnly = async agent => {
    for (const url of ['/', '/cruises', '/cruises/'+id, '/account']) {
      await agent.get(url).expect(200).expect(res=>assert.doesNotMatch(res.text,
        /href="\/(booking\/|dashboard\/customer|cruises#saved)|data-save=|Choose a cabin|My trips/));
    }
    for (const path of ['/dashboard/customer','/booking/wallet','/booking/quote/'+id,
      '/booking/pay/'+id,'/booking/checkout/'+id,'/booking/confirmation/ODY-TEST00','/booking/verify/'+id]) {
      await agent.get(path).expect(403);
    }
    const payloads = {
      '/booking/quote':{cruiseId:id,cabinTypeId:'balcony',passengerCount:1,passengerNames:'Guest',passengerAges:30},
      '/booking/pay':{quoteId:id,method:'wallet'}, '/booking/wallet':{amount:100,method:'card'},
      '/booking/checkout':{challengeId:id,code:'123456'}, '/booking/resend':{challengeId:id},
      '/booking/cancel/ODY-TEST00':{expectedCents:'100'}, '/account/notices/read':{references:'ODY-TEST00'},
      '/api/quotes/calculate':{cruiseId:id,passengers:[{age:30}]}, '/api/promos/validate':{code:'TEST'}
    };
    for (const [path,data] of Object.entries(payloads)) await agent.post(path).send(data).expect(403);
  };
  await staffOnly(manager);
  await manager.get('/dashboard/owner').expect(403);
  await manager.post('/cruises/create').send({title:'Voyage',cruiseLine:'Line',ship:'Ship',destination:'Alaska',
    departurePort:'Port',departureDate:'2032-05-01',nights:3,basePrice:300,totalCapacity:100}).expect(403);
  await traveler.get('/cruises/'+id).expect(200).expect(/href="\/booking\/quote\//);
  await traveler.get('/booking/wallet').expect(200);
  await manager.get('/dashboard/admin').expect(200).expect(/&lt;b&gt;Traveler&lt;\/b&gt;/);
  await traveler.get('/dashboard/admin').expect(403);
  await traveler.get('/dashboard/owner').expect(403);
  const change = {userId:customer.id,role:'owner',currentPassword:password};
  const route = '/dashboard/admin/user-role';
  await traveler.post(route).send(change).expect(403);
  await manager.post(route).send({...change,userId:admin.id}).expect(403);
  await manager.post(route).send({...change,currentPassword:randomUUID()}).expect(403);
  assert.equal((await User.findById(customer._id)).role, 'customer');
  await manager.post(route).send(change).expect(303);
  await traveler.get('/dashboard/owner').set('Accept','application/json').expect(401);
  await login(traveler,customer);
  await traveler.get('/dashboard/owner').expect(200);
  await staffOnly(traveler);

  const owner = await User.create({username:'Owner1',name:'Fleet operator',role:'owner',
    email:'operator@example.test',password,temporaryPasswordUntil:new Date(Date.now()+600000)});
  const client = request.agent(app);
  const credentials = {email:'Owner1',password};
  await client.post('/login').type('form').send(credentials).expect(303).expect('Location','/account/password');
  await client.get('/dashboard/owner').expect(303).expect('Location','/account/password');
  await client.post('/account').send({name:'Changed'}).expect(403);
  await client.get('/account/password').expect(200).expect(/temporary password/);
  const replacement = randomUUID();
  await client.post('/account/password').send({currentPassword:password,newPassword:replacement,confirmPassword:replacement}).expect(303);
  assert.equal((await User.findById(owner.id)).temporaryPasswordUntil,undefined);
  await client.post('/login').send(credentials).expect(200).expect(/Invalid sign-in details/);
  await client.post('/login').send({...credentials,password:replacement}).expect(302).expect('Location','/dashboard/owner');
  await client.get('/dashboard/owner').expect(200);
  await User.updateOne({_id:owner.id},{temporaryPasswordUntil:new Date(0)});
  await client.get('/dashboard/owner').set('Accept','application/json').expect(401);
  await request(app).post('/login').send({...credentials,password:replacement}).expect(200).expect(/Invalid sign-in details/);
  await traveler.get('/dashboard/admin').expect(403);
});
