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
  const cruise = {_id:id,status:'active',title:'Test voyage',basePrice:1000,nights:3,cabinTypes:[{id:'balcony',name:'Balcony',priceMultiplier:1}]};
  jest.spyOn(Cruise,'findById').mockResolvedValue(cruise);
  let saved;
  jest.spyOn(Quote,'create').mockImplementation(async row => (saved={...row,_id:id,cruiseId:cruise}));
  jest.spyOn(Quote,'findById').mockImplementation(()=>({populate:async()=>saved}));
  const client=request.agent(app);
  await client.post('/booking/quote').type('form').send(input).expect(303).expect('Location','/thank-you');
  const receipt=await client.get('/thank-you').expect(200).expect('X-Robots-Tag','noindex');
  expect(receipt.text).toContain('Your quote is ready.');
  expect(receipt.text).toContain('Example Guest');
  await client.get('/thank-you').expect(303).expect('Location','/');
});
test('limits repeated authentication submissions',async()=>{
  let response;
  for(let i=0;i<16;i++) response=await request(app).post('/login').type('form').send({email:'invalid'});
  expect(response.status).toBe(429);
  expect(response.headers['retry-after']).toBe('60');
});
test('production redirects HTTP to the configured HTTPS origin',async()=>{
  const env=process.env.NODE_ENV, url=process.env.SITE_URL;
  try {
    process.env.NODE_ENV='production';process.env.SITE_URL='https://odysseus.example';
    await request(app).get('/privacy?q=test').set('Host','other.example').expect(308).expect('Location','https://odysseus.example/privacy?q=test');
  } finally { process.env.NODE_ENV=env;if(url)process.env.SITE_URL=url;else delete process.env.SITE_URL; }
});

