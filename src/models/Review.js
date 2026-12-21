const mongoose = require('mongoose');
const ReviewSchema = new mongoose.Schema({
  cruiseId:{type:mongoose.Schema.Types.ObjectId,ref:'Cruise',required:true},
  userId:{type:mongoose.Schema.Types.ObjectId,ref:'User',required:true},
  bookingId:{type:mongoose.Schema.Types.ObjectId,ref:'Booking',required:true},
  kind:{type:String,enum:['booking','voyage'],required:true},
  rating:{type:Number,min:1,max:5,validate:Number.isInteger,required:true},
  comment:{type:String,trim:true,minlength:10,maxlength:1200,required:true},
  cabinExperienced:{type:String,default:''},
  createdAt:{type:Date,default:Date.now}
});

// Keep legacy unverified documents outside the published review collection.
ReviewSchema.index({cruiseId:1,kind:1,userId:1},{
  unique:true,partialFilterExpression:{bookingId:{$exists:true}}
});
ReviewSchema.index({cruiseId:1,createdAt:-1});
module.exports = mongoose.model('Review',ReviewSchema);
