// Fictional round trips for the demo catalog. A dash marks a day at sea.
const routes = [
  ['Caribbean', 'San Juan', 'Serenade of the Seas', [
    ['Antigua and the Virgin Islands', 590, 'St Thomas|Tortola|Antigua|-'],
    ['Southern Caribbean to Barbados', 940, 'St Kitts|Dominica|Barbados|St Lucia|Martinique|-'],
    ['Aruba, Bonaire and Curacao', 1080, '-|Aruba|Curacao|Bonaire|-|St Croix'],
    ['Leeward Islands Explorer', 735, 'St Croix|St Maarten|Antigua|St Kitts|-'],
    ['Grenada and the Windward Islands', 1290, '-|Martinique|St Lucia|Grenada|Barbados|-|Dominica|Antigua|Tortola']
  ]],
  ['Bahamas', 'Miami', 'Freedom of the Seas', [
    ['Nassau Weekend', 319, 'Nassau|-'],
    ['Bimini and Grand Bahama', 389, 'Bimini|Freeport|-'],
    ['Key West to Nassau', 459, 'Key West|-|Nassau'],
    ['Berry Islands and Bimini', 549, 'CocoCay|Nassau|-|Bimini'],
    ['Grand Bahama and the Florida Keys', 649, 'Freeport|Nassau|-|Key West|-']
  ]],
  ['Alaska', 'Vancouver', 'Radiance of the Seas', [
    ['Ketchikan and Juneau', 829, '-|Ketchikan|Juneau|-|-'],
    ['Glacier Bay and Skagway', 1199, '-|Juneau|Skagway|Glacier Bay|Ketchikan|-'],
    ['Sitka and Icy Strait Point', 1140, '-|Sitka|Icy Strait Point|Juneau|Ketchikan|-'],
    ['Hubbard Glacier Passage', 1450, '-|Ketchikan|Juneau|-|Hubbard Glacier|Sitka|-|-'],
    ['Alaska to Prince Rupert', 1580, '-|Ketchikan|Juneau|Skagway|Glacier Bay|Icy Strait Point|Sitka|-|Prince Rupert|-']
  ]],
  ['Mediterranean', 'Barcelona', 'Celebrity Ascent', [
    ['Mallorca and Menorca', 490, 'Palma|Mahon|-'],
    ['Italian Riviera and Provence', 870, 'Marseille|Cannes|Genoa|La Spezia|-'],
    ['Corsica and Sardinia', 969, '-|Ajaccio|Olbia|Cagliari|-|Palma'],
    ['Valencia and the Balearics', 579, 'Valencia|Ibiza|Palma|-'],
    ['Sicily, Malta and Naples', 1490, '-|Naples|Messina|Valletta|-|Palermo|Cagliari|-|Palma']
  ]],
  ['Northern Europe', 'Southampton', 'Celebrity Apex', [
    ['Bruges and Rotterdam', 420, 'Zeebrugge|Rotterdam|-'],
    ['Norway via Bergen and Flam', 1099, '-|Stavanger|Bergen|Flam|-|-'],
    ['Copenhagen and the Skagerrak', 1229, '-|Rotterdam|-|Copenhagen|Skagen|Kristiansand|-'],
    ['Scottish Isles and the Irish Sea', 1349, '-|Kirkwall|Stornoway|Greenock|Belfast|Liverpool|-'],
    ['Iceland and the Faroe Islands', 1875, '-|-|Torshavn|-|Akureyri|Isafjordur|Reykjavik|-|-|Belfast|-']
  ]],
  ['Greek Isles', 'Piraeus', 'Celebrity Infinity', [
    ['Santorini and Mykonos', 485, 'Mykonos|Santorini|-'],
    ['Rhodes and Crete', 649, 'Rhodes|Heraklion|Chania|-'],
    ['Cyclades to Kusadasi', 855, 'Mykonos|Kusadasi|Patmos|Santorini|-'],
    ['Corfu and the Ionian Coast', 1175, '-|Corfu|Kotor|Dubrovnik|-|Kefalonia|Katakolon|-'],
    ['Aegean Passage to Istanbul', 1395, '-|Istanbul|-|Kusadasi|Rhodes|Heraklion|Santorini|Mykonos|-']
  ]]
];

module.exports = function sailings(royalId, celebrityId, cabins, now = new Date()) {
  const day = 86400000;
  const spring = Date.UTC(now.getUTCFullYear() + (now.getUTCMonth() >= 4 ? 1 : 0), 4, 1, 12);
  return routes.flatMap(([destination, port, ship, trips], fleet) =>
    trips.map(([name, basePrice, stops], index) => {
      const ports = [port, ...stops.split('|'), port];
      const nights = ports.length - 1;
      const start = fleet < 2 ? now.getTime() + 7 * day : Math.max(spring, now.getTime() + 7 * day);
      const departureDate = new Date(start + (fleet * 2 + index * 16) * day);
      const isRoyal = fleet < 3;
      return {
        title: nights + '-Night ' + name, destination, ship, nights, basePrice,
        ownerId: isRoyal ? royalId : celebrityId,
        cruiseLine: isRoyal ? 'Royal Caribbean' : 'Celebrity Cruises',
        departureDate, returnDate: new Date(+departureDate + nights * day),
        departurePort: port, arrivalPort: port, totalCapacity: 120 + fleet * 10,
        rating: 0, reviewCount: 0, badge: '', cabinTypes: cabins,
        overview: 'Round trip from ' + port + ' aboard ' + ship + '.',
        amenities: ['Dining room', 'Pool deck', 'Fitness center', 'Evening shows'],
        itinerary: ports.map((stop, i) => ({
          day: i + 1, port: stop === '-' ? 'At sea' : stop,
          arrival: i && stop !== '-' ? '08:00 AM' : '',
          departure: i < nights && stop !== '-' ? '06:00 PM' : '',
          highlight: !i ? 'Board in ' + port : i === nights ? 'Disembark in ' + port :
            stop === '-' ? 'Full day on board' : /Glacier/.test(stop) ? 'Scenic cruising' : 'Port call'
        }))
      };
    })
  );
};
