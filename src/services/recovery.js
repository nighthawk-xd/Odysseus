const { createHash, randomBytes } = require('node:crypto');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Session = require('../models/Session');
const { origin } = require('../config/pages');
const blockedDemo = require('../config/demo');

const digest = token => createHash('sha256').update(token).digest('hex');

// The operator CLI verifies recipients separately. Public requests use the restricted filter below.
async function issue(email, restrictions = {}) {
  const base = origin();
  if (blockedDemo(email)) return null;
  const token = randomBytes(32).toString('base64url');
  const user = await User.findOneAndUpdate({...restrictions, email:email.trim().toLowerCase()}, {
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

function configured() {
  return Boolean(process.env.STAFF_RECOVERY_HASH && process.env.RESEND_API_KEY && process.env.RESET_FROM);
}

async function requestStaffReset(email, code) {
  if (!configured() || !await bcrypt.compare(code, process.env.STAFF_RECOVERY_HASH)) return;
  const recipient = email.trim().toLowerCase();
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+[.][a-z]{2,}$/i.test(recipient)) return;
  // Atomically preserve any unexpired link, including one issued by an operator.
  const link = await issue(recipient, {
    role: {$in:['admin','owner']},
    $or: [{resetExpiresAt:null}, {resetExpiresAt:{$lte:new Date()}}]
  });
  if (!link) return;
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method:'POST', signal:AbortSignal.timeout(8000),
      headers:{Authorization:'Bearer ' + process.env.RESEND_API_KEY,'Content-Type':'application/json'},
      body:JSON.stringify({
        from:process.env.RESET_FROM, to:[recipient], subject:'Reset your Odysseus password',
        text:'Use this private link within 15 minutes to choose a new password. It works once.\n\n' +
          link + '\n\nIf you did not request this, ignore this email.'
      })
    });
    if (!response.ok) throw Error('Delivery rejected');
  } catch {
    console.error('Staff recovery email delivery failed.');
    await User.updateOne({resetHash:digest(new URL(link).hash.slice(1))},
      {$unset:{resetHash:1,resetExpiresAt:1}});
  }
}

module.exports = {issue,consume,configured,requestStaffReset};
