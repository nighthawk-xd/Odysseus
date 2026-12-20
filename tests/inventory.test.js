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
