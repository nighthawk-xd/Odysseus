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
