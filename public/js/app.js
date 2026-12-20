const travelers = document.querySelector('#passengerCountSelect');
if (travelers) {
  const cabins = document.querySelector('.cabin-choices');
  function updateTravelers() {
    const max = Number(cabins.querySelector('input:checked').dataset.limit);
    for (const option of travelers.options) option.disabled = Number(option.value) > max;
    if (Number(travelers.value) > max) travelers.value = String(max);
    document.querySelectorAll('.guest-row').forEach((row, index) => {
      row.hidden = row.disabled = index >= Number(travelers.value);
    });
  }
  cabins.addEventListener('change', updateTravelers);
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

const notices = document.querySelector('.cancel-flash');
if (notices) {
  const references = Array.from(notices.querySelectorAll('[data-cancellation]'), item => item.dataset.cancellation);
  notices.querySelector('[data-dismiss-notices]').addEventListener('click', () => notices.remove());
  // Do not consume a flash on a background tab or a prefetched page.
  function acknowledge() {
    if (document.visibilityState !== 'visible') return;
    document.removeEventListener('visibilitychange', acknowledge);
    fetch('/account/notices/read', {
      method:'POST', headers:{'Content-Type':'application/json'}, keepalive:true,
      body:JSON.stringify({references})
    }).catch(() => {}); // Leave unread on network failure.
  }
  document.addEventListener('visibilitychange', acknowledge);
  acknowledge();
  window.addEventListener('pageshow', event => { if (event.persisted) notices.remove(); });
}
