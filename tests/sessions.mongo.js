const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, createHash } = require('node:crypto');
const mongoose = require('mongoose');
const request = require('supertest');
const jwt = require('jsonwebtoken');
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = randomUUID();
const app = require('../src/server');
const Session = require('../src/models/Session');

function tokens(response) {
  const cookies = response.headers['set-cookie'];
  const read = name => {
    const header = cookies.find(line => line.startsWith(name + '='));
    assert.match(header, /HttpOnly/);
    assert.match(header, /SameSite=Lax/);
    return header.split(';')[0].slice(name.length + 1);
  };
  return { access:read('access_token'), refresh:read('refresh_token') };
}

const login = {email:'session@example.com', password:'TestPassword1!'};
const access = value => request(app).get('/dashboard/customer').set('Accept','application/json')
  .set('Authorization','Bearer ' + value);
const renew = value => request(app).post('/auth/refresh').set('Cookie','refresh_token=' + value);
const signIn = async () => tokens(await request(app).post('/login').type('form').send(login).expect(302));

test('access, automatic renewal, rotation, replay and revocation', async t => {
  const db = 'odysseus_sessions_' + randomUUID().replaceAll('-','');
  await mongoose.connect('mongodb://127.0.0.1:27017/' + db, {serverSelectionTimeoutMS:3000});
  t.after(async () => {
    try {
      if (mongoose.connection.name === db) await mongoose.connection.dropDatabase();
    } finally { await mongoose.disconnect(); }
  });
  await Session.init();
  const first = tokens(await request(app).post('/register').type('form')
    .send({...login,name:'Session test',confirmPassword:login.password}).expect(303));
  const a = jwt.decode(first.access);
  const r = jwt.decode(first.refresh);
  assert.equal(a.exp-a.iat,900);
  assert.equal(r.exp-r.iat,604800);
  const stored = await Session.collection.findOne({});
  assert.equal(stored.refreshHash,createHash('sha256').update(first.refresh).digest('hex'));
  assert.ok(!JSON.stringify(stored).includes(first.refresh));
  await access(first.access).expect(200);
  await access(first.refresh).expect(401);
  await access(jwt.sign({id:a.sub},process.env.JWT_SECRET)).expect(401);
  await renew(first.access).expect(401);
  await renew(first.refresh).set('Sec-Fetch-Site','cross-site').expect(403);

  const clock = t.mock.method(Date,'now',()=> (a.exp+1)*1000);
  await access(first.access).expect(401);
  const second = tokens(await request(app).get('/dashboard/customer')
    .set('Cookie','access_token='+first.access+'; refresh_token='+first.refresh).expect(200));
  clock.mock.restore();
  assert.notEqual(second.refresh,first.refresh);
  assert.equal(jwt.decode(second.refresh).exp,r.exp);
  const third = tokens(await renew(second.refresh).expect(204));
  await access(third.access).expect(200);
  const other = await signIn();
  await renew(first.refresh).expect(401);
  await access(third.access).expect(401);
  await renew(third.refresh).expect(401);
  await access(other.access).expect(200);

  await request(app).post('/logout').set('Cookie','refresh_token='+other.refresh).expect(303);
  await access(other.access).expect(401);
  await renew(other.refresh).expect(401);

  const raced = await signIn();
  const attempts = await Promise.all([renew(raced.refresh),renew(raced.refresh)]);
  assert.deepEqual(attempts.map(x=>x.status).sort(),[204,401]);
  const rotated = tokens(attempts.find(x=>x.status===204));
  await access(rotated.access).expect(401);
  await renew(rotated.refresh).expect(401);

  const deviceA = await signIn();
  const deviceB = await signIn();
  const change = currentPassword => request(app).post('/account/password')
    .set('Cookie','access_token='+deviceA.access).type('form')
    .send({currentPassword,newPassword:'ChangedPassword2!',confirmPassword:'ChangedPassword2!'});
  await change('Incorrect').expect(403);
  await access(deviceB.access).expect(200);
  await change(login.password).expect(303);
  await access(deviceA.access).expect(401);
  await access(deviceB.access).expect(401);
  assert.equal(await Session.countDocuments(),0);
  await renew(deviceB.refresh).expect(401);
  await request(app).post('/login').type('form').send(login).expect(200).expect(/Invalid email or password/);
  const final = tokens(await request(app).post('/login').type('form')
    .send({...login,password:'ChangedPassword2!'}).expect(302));
  await access(final.access).expect(200);
  await Session.updateOne({},{$set:{expiresAt:new Date(0)}});
  await access(final.access).expect(401);
  await renew(final.refresh).expect(401);
  const last = await request(app).post('/login').type('form')
    .send({...login,password:'ChangedPassword2!'}).expect(302);
  const active = tokens(last);
  const expired = t.mock.method(Date,'now',()=> (jwt.decode(active.refresh).exp+1)*1000);
  await renew(active.refresh).expect(401);
  expired.mock.restore();
});
