process.env.JWT_SECRET = 'integration-test-only';
const request = require('supertest');
const app = require('../src/server');
const { Cruise } = require('../src/models');

afterEach(() => jest.restoreAllMocks());

test('renders the EJS login page', async () => {
  await request(app).get('/login').expect(200).expect(/<form/i);
});

test('serves the active cruise catalog', async () => {
  jest.spyOn(require('../src/models').Booking,'find').mockReturnValue({lean: async () => []});
  const catalog = [new Cruise({title:'Test Voyage',totalCapacity:10,cabinTypes:[{id:'balcony',name:'Balcony'}]})];
  const find = jest.spyOn(Cruise, 'find').mockResolvedValue(catalog);
  const { body } = await request(app).get('/api/cruises').expect(200);
  expect(body).toMatchObject({ success:true, count:1, data:[{title:'Test Voyage',capacityLeft:10}] });
  expect(find).toHaveBeenCalledWith({ status: 'active' });
});

test('demo admin login is unavailable', async () => {
  await request(app).get('/demo-login/admin').expect(404);
});

test('only confirmed tickets offer printing and active seats', () => {
  const render = require('ejs').compile(require('fs').readFileSync(
    require('path').join(__dirname,'../src/views/confirmation.ejs'),'utf8'
  ));
  const booking = {
    bookingRef:'ODY-TEST01', status:'confirmed', paymentStatus:'pending',
    cabinType:{name:'Ocean view',cabinNumber:'OCEANVIEW-001'},
    passengers:[{name:'Test traveler'}], seatNumbers:[1], pricingBreakdown:{grandTotal:1000}
  };
  const data = {booking,cruise:{title:'Test cruise'},formatCurrency:String,formatDate:String};
  expect(render(data)).toContain('Print or save PDF');
  expect(render(data)).toContain('Seat 1');
  expect(render(data)).toContain('OCEANVIEW-001');
  booking.status = 'cancelled';
  booking.ownerCancelledAt = new Date();
  const cancelled = render(data);
  expect(cancelled).toContain('Cancelled ticket');
  expect(cancelled).not.toContain('Seat 1');
  expect(cancelled).not.toContain('window.print');
});

test('My trips orders departures by date and separates previous and cancelled trips', async () => {
  const { Booking } = require('../src/models');
  const { renderCustomerDashboard } = require('../src/controllers/dashboardController');
  const trip = (days, status = 'confirmed') => ({
    status, cruiseId: { departureDate: new Date(Date.now() + days * 86400000), nights: 3 }
  });
  const closest = trip(2);
  const bookings = [trip(20), trip(-10), trip(1, 'cancelled'), closest, trip(-1)];
  const find = jest.spyOn(Booking, 'find').mockReturnValue({
    populate: () => ({ sort: async () => bookings })
  });
  const render = jest.fn();
  await renderCustomerDashboard({ user: { _id:'traveler' }, query:{} }, { render });
  expect(find).toHaveBeenCalledWith({ userId:'traveler' });
  const { trips, nextTrip } = render.mock.calls[0][1];
  expect(trips.map(t => t.group)).toEqual(['Underway','Upcoming','Upcoming','Past','Cancelled']);
  expect(nextTrip.booking).toBe(closest);
  expect(trips[1]).toBe(nextTrip);
});
