const {createHmac} = require('node:crypto');
const mongoose = require('mongoose');

// Share fixed one-minute counters across Vercel instances. Store no raw addresses.
const Counter = mongoose.model('RequestCounter',new mongoose.Schema({
  _id:String,
  hits:Number,
  expiresAt:{type:Date,expires:0}
},{versionKey:false}));

class RateStore {
  constructor(scope) { this.prefix = scope + ':'; }
  init({windowMs}) { this.windowMs = windowMs; }
  slot(key) {
    const end = (Math.floor(Date.now()/this.windowMs)+1)*this.windowMs;
    const digest = createHmac('sha256',process.env.JWT_SECRET).update(key).digest('hex');
    return {_id:this.prefix+end+':'+digest,expiresAt:new Date(end)};
  }
  async increment(key) {
    const {_id,expiresAt} = this.slot(key);
    const row = await Counter.findOneAndUpdate({_id},{$inc:{hits:1},$setOnInsert:{expiresAt}},
      {upsert:true,returnDocument:'after'}).lean();
    return {totalHits:row.hits,resetTime:expiresAt};
  }
  async decrement(key) {
    await Counter.updateOne({_id:this.slot(key)._id,hits:{$gt:0}},{$inc:{hits:-1}});
  }
  async resetKey(key) {
    await Counter.deleteOne({_id:this.slot(key)._id});
  }
}

module.exports = RateStore;
