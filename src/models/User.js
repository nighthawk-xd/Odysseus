const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const Session = require('./Session');

const UserSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  username: {type:String, lowercase:true, trim:true, unique:true, sparse:true},
  temporaryPasswordUntil: Date,
  resetHash: {type:String, select:false, unique:true, sparse:true},
  resetExpiresAt: {type:Date, select:false},
  accountBusyUntil: { type: Date, select: false },
  authVersion: { type: Number, default: 0 },
  password: {
    select: false,
    type: String,
    required: true,
  },
  role: {
    type: String,
    enum: ['customer', 'owner', 'admin'],
    default: 'customer',
  },
  phone: {
    type: String,
    default: '',
  },
  avatar: {
    type: String,
    default: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
  },
  companyName: {
    type: String,
    default: '',
  },
  bio: {
    type: String,
    default: '',
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// Hash password before saving
UserSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  if (!this.isNew) {
    this.set('temporaryPasswordUntil', undefined);
    this.set('resetHash', undefined);
    this.set('resetExpiresAt', undefined);
    this.markModified('resetHash');
    this.markModified('resetExpiresAt');
    this.authVersion += 1;
    this.$locals.passwordChanged = true;
    this.increment();
  }
  if (Buffer.byteLength(this.password) > 72) throw Error('Password exceeds bcrypt limit');
  this.password = await bcrypt.hash(this.password, 12);
});

// The version changes in the same write as the password. Even a session
// created concurrently with the change must pass the version check.
UserSchema.post('save', async function () {
  if (!this.$locals.passwordChanged) return;
  await Session.deleteMany({ userId: this._id, authVersion: { $lt: this.authVersion } });
  this.$locals.passwordChanged = false;
});

// Compare password method
UserSchema.methods.comparePassword = async function (candidatePassword) {
  if (typeof candidatePassword !== 'string' || Buffer.byteLength(candidatePassword) > 72) return false;
  return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('User', UserSchema);
