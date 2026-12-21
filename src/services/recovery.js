const { createHash, randomBytes } = require('node:crypto');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Session = require('../models/Session');
const { origin } = require('../config/pages');
const blockedDemo = require('../config/demo');

const digest = token => createHash('sha256').update(token).digest('hex');

// No public issuance endpoint. A trusted operator verifies the recipient first.
async function issue(email) {
  const base = origin();
  if (blockedDemo(email)) return null;
  const token = randomBytes(32).toString('base64url');
  const user = await User.findOneAndUpdate({email:email.trim().toLowerCase()}, {
    $set:{resetHash:digest(token), resetExpiresAt:new Date(Date.now() + 15 * 60000)}
  });
  return user ? base + '/reset-password#' + token : null;
}

async function consume(token, password) {
  if (typeof token !== 'string' || !/^[\w-]{43}$/.test(token)) return false;
  const resetHash = digest(token);
  const target = await User.findOne({resetHash,resetExpiresAt:{$gt:new Date()}}).select('email authVersion');
  if (!target || blockedDemo(target.email)) return false;
  if (typeof password !== 'string' || password.length < 12 || Buffer.byteLength(password) > 72) return false;
  const hash = await bcrypt.hash(password,12);
  // Recheck expiry after hashing. Only one concurrent submission can win.
  const updated = await User.findOneAndUpdate({
    _id:target._id, resetHash, resetExpiresAt:{$gt:new Date()},
    $or:[{accountBusyUntil:null},{accountBusyUntil:{$lte:new Date()}}]
  }, {
    $set:{password:hash}, $unset:{resetHash:1,resetExpiresAt:1,temporaryPasswordUntil:1}, $inc:{authVersion:1,__v:1}
  }, {returnDocument:'after'});
  if (!updated) return false;
  await Session.deleteMany({userId:updated._id,authVersion:{$lt:updated.authVersion}});
  return true;
}

module.exports = {issue,consume};
