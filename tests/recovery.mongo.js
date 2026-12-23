const test = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const mongoose = require('mongoose');
const request = require('supertest');
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = randomUUID();
process.env.SITE_URL = 'https://cruises.example';
const app = require('../src/server');
const recovery = require('../src/services/recovery');
const User = require('../src/models/User');

test('reset links expire, are single use, and revoke existing sessions', async t => {
  const db = 'recovery_test_' + randomUUID().replaceAll('-', '');
  await mongoose.connect('mongodb://127.0.0.1:27017/' + db, {serverSelectionTimeoutMS:3000});
  t.after(async () => {
    try {
      if (mongoose.connection.name === db) await mongoose.connection.dropDatabase();
    } finally { await mongoose.disconnect(); }
  });
  await User.createIndexes();
  const email = 'recovery@example.test';
  const password = randomUUID();
  const user = await User.create({name:'Recovery',email,password});
  const agent = request.agent(app);
  await agent.post('/login').send({email,password}).expect(302);
  const nextPassword = randomUUID();
  const getToken = async () => {
    const url = new URL(await recovery.issue(email));
    assert.equal(url.origin + url.pathname,'https://cruises.example/reset-password');
    assert.equal(url.search,'');
    return url.hash.slice(1);
  };
  const submit = token => request(app).post('/reset-password').send({
    token,newPassword:nextPassword,confirmPassword:nextPassword
  });
  const first = await getToken();
  const stored = await User.collection.findOne({_id:user._id});
  assert.equal(stored.resetHash.length,64);
  assert.ok(!JSON.stringify(stored).includes(first));
  const remaining = stored.resetExpiresAt - Date.now();
  assert.ok(remaining <= 900000 && remaining > 890000);
  await User.updateOne({_id:user._id},{$set:{resetExpiresAt:new Date(0)}});
  await submit(first).expect(400);
  const superseded = await getToken();
  const valid = await getToken();
  await submit(superseded).expect(400);
  const results = await Promise.all([submit(valid),submit(valid)]);
  assert.deepEqual(results.map(r=>r.status).sort(),[303,400]);
  await submit(valid).expect(400);
  await agent.get('/account').set('Accept','application/json').expect(401);
  await agent.post('/login').send({email,password:nextPassword}).expect(302);
  const beforeChange = await getToken();
  const replacement = randomUUID();
  await agent.post('/account/password').send({currentPassword:nextPassword,newPassword:replacement,confirmPassword:replacement}).expect(303);
  await submit(beforeChange).expect(400);
});
