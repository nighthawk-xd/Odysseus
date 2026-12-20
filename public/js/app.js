const travelers = document.querySelector('#passengerCountSelect');
if (travelers) {
  function updateTravelers() {
    document.querySelectorAll('.guest-row').forEach((row, index) => {
      row.hidden = row.disabled = index >= Number(travelers.value);
    });
  }
  travelers.addEventListener('change', updateTravelers);
  window.addEventListener('pageshow', updateTravelers);
  updateTravelers();
}

const filters = document.querySelector('.trip-filters');
if (filters) {
  const search = filters.querySelector('#trip-search');
  const status = filters.querySelector('#trip-status');
  const trips = document.querySelectorAll('[data-trip]');
  function filterTrips() {
    const term = search.value.trim().toLowerCase();
    let count = 0;
    for (const trip of trips) {
      trip.hidden = !trip.dataset.trip.toLowerCase().includes(term)
        || !!(status.value && trip.dataset.status !== status.value);
      if (!trip.hidden) count++;
    }
    filters.querySelector('[role=status]').textContent = count ? count + ' of ' + trips.length + ' shown' : 'No matching trips';
  }
  filters.hidden = false;
  filters.addEventListener('input', filterTrips);
  window.addEventListener('pageshow', filterTrips);
  filterTrips();
}
