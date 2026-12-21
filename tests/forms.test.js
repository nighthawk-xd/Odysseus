process.env.JWT_SECRET = 'form-test-only';
const request = require('supertest');
const app = require('../src/server');
const { Cruise, Quote } = require('../src/models');
const id = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const input = {cruiseId:id,cabinTypeId:'balcony',passengerCount:'1',passengerNames:'Example Guest',passengerAges:'30',company_website:''};
afterEach(() => jest.restoreAllMocks());
test('rejects a populated honeypot, invalid ages and unknown fields before writing', async () => {
  const find = jest.spyOn(Cruise,'findById');
  for (const fields of [{company_website:'filled'},{passengerAges:'-1'},{unexpected:'x'}]) {
    await request(app).post('/booking/quote').type('form').send({...input,...fields}).expect(400);
  }
  expect(find).not.toHaveBeenCalled();
});
test('valid quote redirects to a one-use noindex receipt', async () => {
  jest.spyOn(require('../src/models').Booking,'find').mockReturnValue({lean: async () => []});
  const cruise = {_id:id,status:'active',totalCapacity:10,departureDate:new Date(Date.now()+86400000),title:'Test voyage',basePrice:1000,nights:3,cabinTypes:[{id:'balcony',name:'Balcony',priceMultiplier:1,capacity:2,maxGuests:4}]};
  jest.spyOn(Cruise,'findById').mockResolvedValue(cruise);
  jest.spyOn(require('../src/models').User, 'updateOne').mockResolvedValue({matchedCount:1});
  let saved;
  jest.spyOn(Quote,'create').mockImplementation(async row => (saved={...row,_id:id,cruiseId:cruise}));
  jest.spyOn(require('../src/services/sessions'),'authenticate').mockResolvedValue({_id:id,name:'Example Guest',role:'customer'});
  const token = 'test-access';
  const lookup = jest.spyOn(Quote,'findOne').mockImplementation(()=>({populate:async()=>saved}));
  const client=request.agent(app);
  await client.post('/booking/quote').set('Authorization','Bearer '+token).type('form').send(input).expect(303).expect('Location','/thank-you');
  const receipt=await client.get('/thank-you').set('Authorization','Bearer '+token).expect(200).expect('X-Robots-Tag','noindex');
  expect(receipt.text).toContain('Your quote is ready.');
  expect(receipt.text).toContain('Example Guest');
  expect(lookup).toHaveBeenCalledWith(expect.objectContaining({userId:id}));
  await client.get('/thank-you').expect(303).expect('Location','/');
});
test('limits repeated authentication submissions',async()=>{
  let response;
  for(let i=0;i<16;i++) response=await request(app).post('/login').type('form').send({email:'invalid'});
  expect(response.status).toBe(429);
  expect(Number(response.headers['retry-after'])).toBeGreaterThan(0);
  expect(Number(response.headers['retry-after'])).toBeLessThanOrEqual(60);
});
test('production redirects HTTP to the configured HTTPS origin',async()=>{
  const env=process.env.NODE_ENV, url=process.env.SITE_URL;
  try {
    process.env.NODE_ENV='production';process.env.SITE_URL='https://odysseus.example';
    await request(app).get('/privacy?q=test').set('Host','other.example').expect(308).expect('Location','https://odysseus.example/privacy?q=test');
  } finally { process.env.NODE_ENV=env;if(url)process.env.SITE_URL=url;else delete process.env.SITE_URL; }
});

test('guests must sign in to open a sailing or submit a reservation', async () => {
  await request(app).get('/booking/quote/'+id+'?cabin=interior').expect(302)
    .expect('Location','/login?redirect='+encodeURIComponent('/booking/quote/'+id+'?cabin=interior'));
  await request(app).post('/booking/quote').type('form').send(input).expect(401);
  await request(app).post('/booking/checkout').type('form').send({challengeId:id,code:'123456'}).expect(401);
  await request(app).get('/booking/checkout/'+id).set('Accept','application/json').expect(401);
});

test('only owners can submit valid capacity changes and reservation decisions', async () => {
  const owner = '/dashboard/owner/';
  const decision = {bookingRef:'ODY-ABC123',decision:'delete',reason:'Maintenance'};
  await request(app).post(owner+'decision').send(decision).expect(401);
  await request(app).post(owner+'decision').send({...decision,decision:'paid'}).expect(400);
  await request(app).post(owner+'capacity').send({cruiseId:id,totalCapacity:-2}).expect(400);
  jest.spyOn(require('../src/services/sessions'),'authenticate').mockResolvedValue({_id:id,name:'Example Guest',role:'customer'});
  const token = 'test-access';
  await request(app).post(owner+'capacity').set('Authorization','Bearer '+token)
    .send({cruiseId:id,totalCapacity:0}).expect(403);
  await request(app).post(owner+'decision').set('Authorization','Bearer '+token)
    .send(decision).expect(403);
});

test('the cabin picker shows guest limits and disables sold-out cabins', async () => {
  const cruise = new Cruise({
    _id:id, title:'Test cruise', basePrice:500, totalCapacity:6,
    departureDate:new Date(Date.now()+86400000),
    cabinTypes:[
      {id:'interior',name:'Interior',capacity:0,maxGuests:2},
      {id:'oceanview',name:'Ocean view',capacity:2,maxGuests:3}
    ]
  });
  jest.spyOn(Cruise,'findById').mockResolvedValue(cruise);
  jest.spyOn(require('../src/models').Booking,'find').mockReturnValue({lean:async()=>[]});
  jest.spyOn(require('../src/services/sessions'),'authenticate').mockResolvedValue({_id:id,name:'Example Guest',role:'customer'});
  const token = 'test-access';
  const page = await request(app).get('/booking/quote/'+id+'?cabin=oceanview')
    .set('Authorization','Bearer '+token).expect(200);
  expect(page.text).toMatch(/value="interior"[^>]*disabled/);
  expect(page.text).toMatch(/value="oceanview"[^>]*checked/);
  expect(page.text).toContain('per adult, up to 3 guests');
  expect(page.text).toContain('/images/cabins/oceanview.jpg');
  expect(page.text).toContain('Bed beside a large window overlooking the sea');
});

test('review validation uses the same trimmed length in the browser and on the server',async()=>{
  const rules = require('../public/js/form-rules');
  const path = '/cruises/reviews';
  const form = {cruiseId:id,kind:'booking',rating:'4',comment:'   loved it   '};
  const kind = rules.formKind('POST',path);
  expect(rules.invalidField(kind,form,path)).toBe('comment');
  expect(rules.invalidField(kind,{...form,comment:'Great trip'},path)).toBeUndefined();
  const page = await request(app).post(path).type('form').send(form).expect(400).expect('Content-Type',/html/);
  expect(page.text).toContain(rules.message(kind,'comment'));
  expect(page.text).not.toContain(form.comment);
  await request(app).post(path).set('Accept','application/json').send(form).expect(400)
    .expect({success:false,message:rules.message(kind,'comment')});
});
