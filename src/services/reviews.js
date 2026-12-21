const {Booking,Review} = require('../models');
const sampleReviews = require('./sampleReviews');
const published = {bookingId:{$type:'objectId'},kind:{$in:['booking','voyage']}};
const paid = {paymentStatus:{$in:['paid','demo_paid']},status:{$in:['confirmed','completed']}};

function returned(cruise) {
  return +(cruise.returnDate || new Date(+cruise.departureDate + cruise.nights * 86400000)) <= Date.now();
}

async function summaries(cruises) {
  const groups = await Review.aggregate([
    {$match:{...published,cruiseId:{$in:cruises.map(c=>c._id)}}},
    {$group:{_id:{cruise:'$cruiseId',kind:'$kind'},average:{$avg:'$rating'},count:{$sum:1}}}
  ]);
  const byId = new Map();
  for (const row of groups) {
    const id = String(row._id.cruise);
    const entry = byId.get(id) || {};
    entry[row._id.kind] = {average:row.average.toFixed(1),count:row.count};
    byId.set(id,entry);
  }
  for (const cruise of cruises) {
    const stats = byId.get(cruise.id) || {};
    if (!stats.voyage && !stats.booking) {
      const samples = sampleReviews(cruise);
      if (samples.length) stats.sample = {
        average:(samples.reduce((sum,r)=>sum+r.rating,0)/samples.length).toFixed(1),
        count:samples.length
      };
    }
    cruise.reviewStats = stats;
  }
}

function sortByRating(cruises,sort) {
  if (!['rating-desc','rating-asc'].includes(sort)) return;
  const direction = sort === 'rating-desc' ? -1 : 1;
  const displayed = ({reviewStats:s}) => s.voyage || s.booking || s.sample;
  cruises.sort((a,b)=>{
    const left = displayed(a), right = displayed(b);
    if (!left || !right) return Number(Boolean(right))-Number(Boolean(left));
    return direction*(left.average-right.average) || right.count-left.count || a.id.localeCompare(b.id);
  });
}

async function forListing(cruise,user,page) {
  const scope = {...published,cruiseId:cruise._id};
  const customer = user?.role === 'customer';
  const [items,booking,own] = await Promise.all([
    Review.find(scope,'kind rating comment createdAt cabinExperienced').sort({createdAt:-1,_id:-1}).skip((page-1)*10).limit(11).lean(),
    customer && Booking.exists({...paid,userId:user._id,cruiseId:cruise._id}),
    customer ? Review.find({...scope,userId:user._id},'kind').lean() : []
  ]);
  const kinds = booking ? (returned(cruise) ? ['voyage','booking'] : ['booking']) : [];
  const results = cruise.reviewStats?.sample && !items.length
    ? sampleReviews(cruise).slice((page-1)*10,page*10+1) : items;
  return {page,more:results.length>10,items:results.slice(0,10),own,
    eligible:kinds.filter(kind=>!own.some(r=>r.kind===kind))};
}

async function submit(req,res,next) {
  const {cruiseId,kind,rating,comment} = req.body;
  const booking = await Booking.findOne({...paid,userId:req.user._id,cruiseId})
    .populate('cruiseId','status departureDate returnDate nights');
  if (!booking || booking.cruiseId?.status !== 'active' ||
      (kind === 'voyage' && !returned(booking.cruiseId))) return res.sendStatus(403);
  try {
    await Review.create({cruiseId,kind,rating:Number(rating),comment,userId:req.user._id,
      bookingId:booking._id,cabinExperienced:booking.cabinType.name});
  } catch (error) {
    if (error.code !== 11000) throw error;
    return res.status(409).render('error',{title:'Already reviewed',message:'You have already posted this type of review for this sailing.'});
  }
  res.redirect(303,'/cruises/'+cruiseId+'#reviews');
}

async function remove(req,res) {
  const review = await Review.findOneAndDelete({_id:req.body.reviewId,userId:req.user._id});
  if (!review) return res.sendStatus(404);
  res.redirect(303,'/cruises/'+review.cruiseId+'#reviews');
}

module.exports = {summaries,sortByRating,forListing,submit,remove};
