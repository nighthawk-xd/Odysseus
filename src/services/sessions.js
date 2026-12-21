const { createHash, randomUUID } = require('node:crypto');
const jwt = require('jsonwebtoken');
const Session = require('../models/Session');
const User = require('../models/User');
const blockedDemo = require('../config/demo');

const secret = process.env.JWT_SECRET;
if (!secret || (process.env.NODE_ENV === 'production' && (secret.trim().length < 32 || new Set(secret).size < 12 || /replace|change.me|example/i.test(secret)))) throw new Error('Set JWT_SECRET before starting the application.');
const issuer = 'odysseus';
const accessSeconds = 15 * 60;
const sessionSeconds = 7 * 24 * 60 * 60;
const now = () => Math.floor(Date.now() / 1000);
const hash = token => createHash('sha256').update(token).digest('hex');
const cookieOptions = () => ({
  httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/'
});

function sign(session, audience, exp) {
  return jwt.sign({ sid: String(session._id), exp }, secret, {
    algorithm: 'HS256', issuer, audience, subject: String(session.userId), jwtid: randomUUID()
  });
}

function verify(token, audience) {
  if (typeof token !== 'string' || token.length > 2048) return null;
  try {
    const payload = jwt.verify(token, secret, { algorithms: ['HS256'], issuer, audience });
    if (!Number.isInteger(payload.exp) || !/^[a-f0-9]{24}$/.test(payload.sid) ||
        !/^[a-f0-9]{24}$/.test(payload.sub)) return null;
    return payload;
  } catch { return null; }
}

function issue(res, session, refresh) {
  const exp = Math.min(now() + accessSeconds, session.expiresAt.getTime() / 1000);
  res.set('Cache-Control', 'private, no-store');
  res.cookie('access_token', sign(session, 'access', exp), {
    ...cookieOptions(), expires: new Date(exp * 1000)
  });
  res.cookie('refresh_token', refresh, { ...cookieOptions(), expires: session.expiresAt });
}

function clear(res) {
  res.set('Cache-Control', 'private, no-store');
  res.clearCookie('submission_receipt', {...cookieOptions(), path:'/thank-you'});
  for (const name of ['access_token', 'refresh_token', 'jwt_token']) {
    res.clearCookie(name, cookieOptions());
  }
}

async function start(user, req, res) {
  if (req.user) await revoke(req, res);
  const exp = now() + sessionSeconds;
  const session = new Session({
    userId: user._id, authVersion: user.authVersion, expiresAt: new Date(exp * 1000)
  });
  const refresh = sign(session, 'refresh', exp);
  session.refreshHash = hash(refresh);
  await session.save();
  issue(res, session, refresh);
}

async function sessionUser(session) {
  if (!session) return null;
  const user = await User.findById(session.userId).select('-password');
  if (!user || blockedDemo(user.email) || (user.temporaryPasswordUntil && user.temporaryPasswordUntil <= new Date()) || user.authVersion !== session.authVersion) {
    await Session.deleteOne({ _id: session._id });
    return null;
  }
  user.$locals.sessionId = session._id;
  return user;
}

async function authenticate(token) {
  const claims = verify(token, 'access');
  if (!claims) return null;
  const session = await Session.findOne({
    _id: claims.sid, userId: claims.sub, expiresAt: { $gt: new Date() }
  });
  return sessionUser(session);
}

async function rotate(token, res) {
  const claims = verify(token, 'refresh');
  if (!claims) return null;
  const scope = { _id: claims.sid, userId: claims.sub };
  const next = sign(scope, 'refresh', claims.exp);
  // Only one caller can consume a refresh token. A signed but superseded
  // token means the session may have been copied. Revoke the entire family.
  const session = await Session.findOneAndUpdate({
    ...scope, refreshHash: hash(token), expiresAt: { $gt: new Date() }
  }, { $set: { refreshHash: hash(next) } }, { returnDocument: 'after' });
  if (!session) {
    const removed = await Session.deleteOne(scope);
    if (removed.deletedCount && res.req) {
      require('../middleware/securityEvents').record('refresh_reuse',res.req,401,true);
    }
    return null;
  }
  const user = await sessionUser(session);
  if (user) issue(res, session, next);
  return user;
}

async function revoke(req, res) {
  const bearer = req.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
  const ids = [verify(bearer, 'access'), verify(req.cookies.access_token, 'access'),
    verify(req.cookies.refresh_token, 'refresh')]
    .filter(Boolean).map(claims => claims.sid);
  if (ids.length) await Session.deleteMany({ _id: { $in: ids } });
  clear(res);
}

module.exports = { start, authenticate, rotate, revoke, clear };
