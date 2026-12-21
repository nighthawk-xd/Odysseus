const {createHash} = require('node:crypto');

const names = 'Mira Daniel Asha Rosa Jay Hana Luca Dev Maya Noor Eva Marcus Priya Kim Leon Ben Nia Alina Sanjay Nina Eli Sara Jorge Tara Mia Finn Jules Leah Neil Isha Amir Owen Amara Tess Ravi Grace Theo Rhea Jo Pavel Anya Sami Kai Andrea Kiran Alex'.split(' ');
const topics = [
  ['We were on board in {port} before lunch.','We spent most of our first afternoon in line at {port}.'],
  ['Two suitcases fit under the bed with space to spare.','Our larger suitcase barely fit through the cabin door.'],
  ['We could walk into town from the pier at {stop}.','Getting into town at {stop} took longer than we expected.'],
  ['I slept straight through our first night on {ship}.','The doors along our hallway slammed late into the night.'],
  ['The crew remembered our tea order by day two.','We had to ask twice for tea most mornings.'],
  ['I would happily spend another {nights} nights on board.','For {nights} nights I wanted more variety at dinner.'],
  ['Watching the lights of {port} fade was my favorite part.','We missed the sailaway from {port} waiting for our bags.'],
  ['There was always a quiet place to read upstairs.','I struggled to find a quiet corner to read.'],
  ['Our cabin was ready when we got on board.','We waited nearly two hours for our cabin.'],
  ['The breakfast fruit was fresh every day.','The breakfast buffet ran low well before closing.'],
  ['Our kids loved the afternoon games.','Most activities were for older kids.'],
  ['We got a table for two every evening.','Dinner reservations filled up too quickly.'],
  ['Plenty of hanging space for two people.','There were six hangers between us.'],
  ['The view coming into {stop} was worth the early alarm.','I wish we had arrived at {stop} in daylight.'],
  ['The small band after dinner was excellent.','The music in the lounge made conversation difficult.'],
  ['The shower stayed hot even on busy mornings.','The shower temperature kept changing.'],
  ['Our bags reached the room before we did.','A luggage tag came off and we had to track down one bag.'],
  ['The walking tour in {stop} was a highlight.','The group in {stop} was too large to hear the guide.'],
  ['We found the lifts easy to use with a stroller.','The lifts were packed after dinner.'],
  ['There were fresh towels whenever we needed them.','We ran out of clean towels twice.'],
  ['Booking a cabin for two took a few minutes.','It took me a while to compare the cabin options.'],
  ['The daily schedule made planning easy.','Changes to the afternoon schedule were easy to miss.'],
  ['Our room stayed cool all night.','The fan rattled whenever we turned up the air conditioning.'],
  ['The vegetarian dinners were surprisingly varied.','The same vegetarian pasta came up three times.'],
  ['There was a socket on each side of the bed.','We ended up taking turns charging our phones.'],
  ['Getting off the ship with our own bags was quick.','The last morning felt rushed and the exits were crowded.'],
  ['I walked a few laps on deck every morning.','Part of the walking deck was closed for most of the trip.'],
  ['Our steward brought an extra blanket right away.','We waited until the second evening for an extra blanket.'],
  ['We had time for lunch and a long walk in {stop}.','Another hour ashore in {stop} would have helped.'],
  ['Signs made it easy to find our way around {ship}.','I kept getting turned around looking for the dining room.'],
  ['The coffee near the lounge was worth getting up for.','Coffee was lukewarm by the time it reached our table.'],
  ['We watched the sunset from the top deck most nights.','There were very few seats outside at sunset.'],
  ['The curtains blocked the early morning sun.','The gap in the curtains woke me up at sunrise.'],
  ['The chef took time to explain the menu to us.','We had trouble getting clear answers about ingredients.'],
  ['The evening shows ended just in time for a late dinner.','We had to choose between dinner and the evening show.'],
  ['Our cabin was close to the stairs and still quiet.','We could hear chairs moving on the deck above us.'],
  ['The staff helped us plan a day on our own in {stop}.','The port map for {stop} was missing street names.'],
  ['Lunch on deck was our little daily routine.','Finding a clean table at lunch took a while.'],
  ['I liked being able to check our bill each evening.','We spent the last morning sorting out a duplicate charge.'],
  ['The mattress was firm and comfortable.','The mattress dipped in the middle.'],
  ['We could send photos home every evening.','The connection dropped whenever I tried to send photos.'],
  ['The pace suited our first visit to {region}.','The itinerary through {region} felt rushed.']
];

// Repeatable, visibly disclosed examples. Never store these as customer feedback.
module.exports = function sampleReviews(cruise) {
  if (process.env.NODE_ENV !== 'development' && process.env.SHOW_FICTIONAL_REVIEWS !== 'true') return [];
  const seed = createHash('sha256').update('samples0' + cruise.id).digest();
  const count = 5 + seed.readUInt32LE() % (topics.length - 4);
  const mean = 2.7 + seed[4] / 255 * 2;
  let state = seed.readUInt32LE(5);
  function random() {
    state = (Math.imul(state,1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  function shuffle(list) {
    const copy = [...list];
    for (let i=copy.length-1; i>0; i--) {
      const j = Math.floor(random()*(i+1));
      [copy[i],copy[j]] = [copy[j],copy[i]];
    }
    return copy;
  }
  const guests = shuffle(names);
  const stops = (cruise.itinerary || []).map(day=>day.port).filter(port=>port &&
    !/at sea|cruising|sea day/i.test(port) && port !== cruise.departurePort);
  const pick = list => list?.[Math.floor(random()*list.length)];
  return shuffle(topics).slice(0,count).map(([positive,negative],index)=>{
    const rating = Math.max(1,Math.min(5,Math.round(mean + (random()+random()-1)*2.4)));
    const values = {port:cruise.departurePort, stop:pick(stops)||cruise.departurePort,
      region:cruise.destination, ship:cruise.ship, nights:cruise.nights};
    return {
      kind:'sample', rating, name:guests[index]+' '+String.fromCharCode(65+Math.floor(random()*26))+'.',
      cabinExperienced:pick(cruise.cabinTypes)?.name,
      comment:(rating>=4 ? positive : negative).replace(/\{(\w+)\}/g,(_,key)=>values[key])
    };
  });
};
