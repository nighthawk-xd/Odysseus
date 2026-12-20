const { allocate } = require('../src/services/inventory');

const sailing = () => ({
  status: 'active', departureDate: new Date(Date.now()+86400000), totalCapacity: 4,
  cabinTypes: [{id:'oceanview',capacity:2,maxGuests:3},{id:'suite',capacity:1,maxGuests:4}]
});
const booked = {seatNumbers:[1,2],cabinType:{id:'oceanview',cabinNumber:'OCEANVIEW-001'}};

test('one booking gets one cabin and one place per guest', () => {
  const cruise = sailing();
  expect(allocate(cruise,[booked],'oceanview',2)).toEqual({
    seatNumbers:[3,4], 'cabinType.cabinNumber':'OCEANVIEW-002'
  });
  expect(cruise.seatsLeft).toBe(2);
});

test('rejects full cabins, oversized groups and closed departures', () => {
  const cruise = sailing();
  expect(allocate(cruise,[],'oceanview',4)).toBeNull();
  expect(allocate(cruise,[booked],'suite',3)).toBeNull();
  cruise.cabinTypes[0].capacity = 1;
  expect(allocate(cruise,[booked],'oceanview',1)).toBeNull();
  cruise.status = 'archived';
  expect(allocate(cruise,[],'suite',1)).toBeNull();
  cruise.status = 'active';
  cruise.departureDate = new Date(0);
  expect(allocate(cruise,[],'suite',1)).toBeNull();
});

test('a released cabin and its seat numbers can be used again', () => {
  const remaining = { seatNumbers:[3,4], cabinType:{id:'oceanview',cabinNumber:'OCEANVIEW-002'} };
  expect(allocate(sailing(),[remaining],'oceanview',2)).toEqual({
    seatNumbers:[1,2], 'cabinType.cabinNumber':'OCEANVIEW-001'
  });
});

test('deleting a booking requires a confirmed unpaid reservation on the owner sailing', async () => {
  const { deleteBooking } = require('../src/services/inventory');
  const { Booking, Cruise } = require('../src/models');
  const sailingId = 'a'.repeat(24);
  const ownerId = 'b'.repeat(24);
  try {
    jest.spyOn(Booking,'findOne').mockResolvedValue({ _id:'booking', cruiseId:sailingId, status:'confirmed' });
    const scope = jest.spyOn(Cruise,'findOneAndUpdate').mockResolvedValue({ ...sailing(), _id:sailingId });
    jest.spyOn(Booking,'find').mockReturnValue({lean:async()=>[]});
    const update = jest.spyOn(Booking,'updateOne').mockResolvedValue({modifiedCount:0});
    const unlock = jest.spyOn(Cruise,'updateOne').mockResolvedValue({});
    expect(await deleteBooking('ODY-TEST01',ownerId,'Maintenance')).toBe(409);
    expect(scope.mock.calls[0][0]).toMatchObject({_id:sailingId,ownerId});
    expect(update).toHaveBeenCalledWith({
      _id:'booking', cruiseId:sailingId, status:'confirmed', paymentStatus:'pending'
    }, { $set:expect.objectContaining({status:'cancelled',ownerCancelledAt:expect.any(Date),cancellationReason:'Maintenance',cancellationUnread:true}) });
    expect(unlock).toHaveBeenCalledTimes(1);
    expect(unlock.mock.calls[0][1]).toEqual({$unset:{busyUntil:1}});
  } finally { jest.restoreAllMocks(); }
});

test('customer refunds use exact departure deadlines and round to cents', () => {
  const { customerRefund } = require('../src/services/inventory');
  const booking = { status:'confirmed', paymentStatus:'demo_paid', paymentDetails:{amountCents:10005} };
  const day = 86400000;
  const preview = ms => customerRefund(booking, { status:'active', departureDate:new Date(ms) }, new Date(0));
  expect(preview(5*day+1).cents).toBe(9005);
  expect(preview(5*day).cents).toBe(5003);
  expect(preview(day+1).percent).toBe(50);
  expect(preview(day).cents).toBe(1001);
  expect(preview(1).percent).toBe(10);
  expect(preview(0)).toBeNull();
  expect(preview(-day)).toBeNull();
});
