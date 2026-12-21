const test = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const mongoose = require('mongoose');
const request = require('supertest');
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = randomUUID();
const app = require('../src/server');
const {User,Cruise,Booking,Review} = require('../src/models');

test('reviews require a matching booking and distinguish booking feedback from completed travel',async t=>{
  const db = 'reviews_test_' + randomUUID().replaceAll('-','');
  await mongoose.connect('mongodb://127.0.0.1:27017/'+db,{serverSelectionTimeoutMS:3000});
  t.after(async()=>{
    try { if (mongoose.connection.name===db) await mongoose.connection.dropDatabase(); }
    finally { await mongoose.disconnect(); }
  });
  await Review.createIndexes();
  const password = randomUUID();
  const [customer,other,owner,admin] = await User.create(['customer','customer','owner','admin'].map((role,i)=>({
    name:'Test account',email:i+'@example.test',role,password
  })));
  const login = async user=>{
    const agent = request.agent(app);
    await agent.post('/login').send({email:user.email,password}).expect(302);
    return agent;
  };
  const cruise = await Cruise.create({title:'Test sailing',cruiseLine:'Test',ship:'Ship',destination:'Port',
    departureDate:new Date(Date.now()+86400000),nights:2,basePrice:100});
  const path='/cruises/reviews';
  const detail='/cruises/'+cruise.id;
  const review={cruiseId:cruise.id,kind:'booking',rating:4,comment:'<b>Test input only</b>'};
  for (const page of ['/', '/cruises', detail]) {
    await request(app).get(page).expect(200).expect(/No reviews\s*</).expect(res=>assert.doesNotMatch(res.text,/class="stars"/));
  }
  await request(app).post(path).send(review).expect(401);
  for(const user of [owner,admin]) await (await login(user)).post(path).send(review).expect(403);
  const agent=await login(customer);
  const stranger=await login(other);
  await agent.post(path).send(review).expect(403);
  const booking=await Booking.create({userId:customer.id,cruiseId:cruise.id,bookingRef:'ODY-TEST01',
    status:'confirmed',paymentStatus:'demo_paid',customerDetails:{firstName:'Test',email:customer.email},
    cabinType:{name:'Ocean view'},pricingBreakdown:{baseGrossTotal:100,grandTotal:112}});
  const noEditor = res=>assert.doesNotMatch(res.text,/action="\/cruises\/reviews"/);
  await request(app).get(detail).expect(200).expect(noEditor);
  await stranger.get(detail).expect(200).expect(noEditor);
  await stranger.post(path).send(review).expect(403);
  await agent.get(detail).expect(200).expect(/Review your booking experience/).expect(/class="rating-picker"/)
    .expect(res=>assert.equal(res.text.match(/name="rating"/g).length,5));
  const otherSailing = await Cruise.create({title:'Other sailing',cruiseLine:'Test',ship:'Ship',destination:'Port',
    departureDate:new Date(Date.now()+86400000),nights:2,basePrice:100});
  await agent.get('/cruises/'+otherSailing.id).expect(200).expect(noEditor);
  await agent.post(path).send({...review,cruiseId:otherSailing.id}).expect(403);
  await agent.post(path).send({...review,rating:6}).expect(400);
  await agent.post(path).send({...review,kind:'voyage'}).expect(403);
  await agent.post(path).send(review).expect(303);
  await agent.post(path).send(review).expect(409);
  const entry=await Review.findOne();
  await request(app).get(detail).expect(200).expect(/&lt;b&gt;Test input only/).expect(/Booking experience/)
    .expect(res=>assert.doesNotMatch(res.text,/0@example.test|ODY-TEST01|Remove my review/));
  await request(app).get('/cruises').expect(200).expect(/4.0\/5 · 1 booking review/);
  await stranger.post(path+'/remove').send({reviewId:entry.id}).expect(404);
  await Cruise.updateOne({_id:cruise.id},{$set:{departureDate:new Date(Date.now()-4*86400000)}});
  await agent.post(path).send({...review,kind:'voyage'}).expect(303);
  await request(app).get('/cruises').expect(200).expect(/4.0\/5 · 1 cruise review/);
  await agent.post(path+'/remove').send({reviewId:entry.id}).expect(303);
  await Booking.updateOne({_id:booking.id},{$set:{status:'cancelled'}});
  await agent.get(detail).expect(200).expect(noEditor);
  await agent.post(path).send(review).expect(403);
});
