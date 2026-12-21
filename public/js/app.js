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
  const tabs = filters.querySelectorAll('[data-group]');
  const trips = document.querySelectorAll('[data-trip]');
  const reset = filters.querySelector('[data-reset]');
  function filterTrips(group = filters.querySelector('[aria-pressed=true]').dataset.group) {
    const term = search.value.trim().toLowerCase();
    for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.group === group));
    let count = 0;
    for (const trip of trips) {
      trip.hidden = !trip.dataset.trip.toLowerCase().includes(term) || (group && trip.dataset.status !== group);
      if (!trip.hidden) count++;
    }
    reset.hidden = !term && !group;
    filters.querySelector('[role=status]').textContent = count ? count + ' of ' + trips.length + ' shown' : 'No matching trips';
  }
  for (const tab of tabs) tab.addEventListener('click', () => filterTrips(tab.dataset.group));
  reset.addEventListener('click', () => {
    search.value = '';
    filterTrips('');
    search.focus();
  });
  filters.hidden = false;
  search.addEventListener('input', () => filterTrips());
  window.addEventListener('pageshow', () => filterTrips());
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

document.querySelector('[data-print]')?.addEventListener('click', () => window.print());
for (const button of document.querySelectorAll('button[data-modal]')) {
  button.addEventListener('click', () => {
    document.getElementById(button.dataset.modal).style.display = button.dataset.display;
  });
}
