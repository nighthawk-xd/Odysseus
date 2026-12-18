/* ==========================================================================
   ODYSSEUS LUXURY MARINE - CLIENT-SIDE INTERACTION ENGINE
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  // 1. Interactive Cabin Selector Cards
  const cabinCards = document.querySelectorAll('.cabin-option-card');
  cabinCards.forEach(card => {
    card.addEventListener('click', () => {
      cabinCards.forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      const radio = card.querySelector('input[type="radio"]');
      if (radio) {
        radio.checked = true;
      }
    });
  });

  // 2. Dynamic Passenger Count & Age Input Fields
  const passengerCountSelect = document.getElementById('passengerCountSelect');
  const passengerFieldsContainer = document.getElementById('passengerFieldsContainer');

  if (passengerCountSelect && passengerFieldsContainer) {
    passengerCountSelect.addEventListener('change', (e) => {
      const count = parseInt(e.target.value, 10) || 1;
      let html = '';
      for (let i = 1; i <= count; i++) {
        html += `
          <div class="passenger-item-row" style="background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08); border-radius: 8px; padding: 14px; margin-bottom: 12px; display: grid; grid-template-columns: 1fr 1fr 120px; gap: 14px; align-items: center;">
            <div>
              <label class="form-label" style="margin-bottom: 4px; font-size: 0.75rem;">Guest ${i} Full Name</label>
              <input type="text" name="passengerNames" class="form-control" placeholder="e.g., Alexander Vance" required />
            </div>
            <div>
              <label class="form-label" style="margin-bottom: 4px; font-size: 0.75rem;">Age Band / Category</label>
              <select class="form-control passenger-category-select" data-guest="${i}">
                <option value="30">Adult (18+ yrs - Standard Rate)</option>
                <option value="15">Teen (12-17 yrs - 25% Off)</option>
                <option value="8">Child (5-11 yrs - 50% Off)</option>
                <option value="2">Infant (0-4 yrs - 100% Free)</option>
              </select>
            </div>
            <div>
              <label class="form-label" style="margin-bottom: 4px; font-size: 0.75rem;">Age</label>
              <input type="number" name="passengerAges" class="form-control guest-age-input" value="30" min="0" max="120" required />
            </div>
          </div>
        `;
      }
      passengerFieldsContainer.innerHTML = html;

      // Bind category sync
      const catSelects = passengerFieldsContainer.querySelectorAll('.passenger-category-select');
      catSelects.forEach(select => {
        select.addEventListener('change', (ev) => {
          const row = ev.target.closest('.passenger-item-row');
          const ageInput = row.querySelector('.guest-age-input');
          if (ageInput) {
            ageInput.value = ev.target.value;
          }
        });
      });
    });
  }

  // 3. Live Simulated Credit Card Preview
  const cardNumberInput = document.getElementById('cardNumberInput');
  const cardNameInput = document.getElementById('cardNameInput');
  const cardExpiryInput = document.getElementById('cardExpiryInput');

  const cardDisplayNumber = document.getElementById('cardDisplayNumber');
  const cardDisplayName = document.getElementById('cardDisplayName');
  const cardDisplayExpiry = document.getElementById('cardDisplayExpiry');

  if (cardNumberInput && cardDisplayNumber) {
    cardNumberInput.addEventListener('input', (e) => {
      let val = e.target.value.replace(/\D/g, '').substring(0, 16);
      let formatted = val.match(/.{1,4}/g)?.join(' ') || '•••• •••• •••• ••••';
      e.target.value = val.match(/.{1,4}/g)?.join(' ') || val;
      cardDisplayNumber.textContent = formatted;
    });
  }

  if (cardNameInput && cardDisplayName) {
    cardNameInput.addEventListener('input', (e) => {
      cardDisplayName.textContent = e.target.value.toUpperCase() || 'CARDHOLDER NAME';
    });
  }

  if (cardExpiryInput && cardDisplayExpiry) {
    cardExpiryInput.addEventListener('input', (e) => {
      let val = e.target.value.replace(/\D/g, '').substring(0, 4);
      if (val.length >= 2) {
        val = val.substring(0, 2) + '/' + val.substring(2);
      }
      e.target.value = val;
      cardDisplayExpiry.textContent = val || 'MM/YY';
    });
  }

  // 4. One-Click Demo Card Autofill
  const autofillCardBtn = document.getElementById('autofillCardBtn');
  if (autofillCardBtn) {
    autofillCardBtn.addEventListener('click', (e) => {
      e.preventDefault();
      if (cardNumberInput) {
        cardNumberInput.value = '4242 4242 4242 4242';
        cardDisplayNumber.textContent = '4242 4242 4242 4242';
      }
      if (cardNameInput) {
        cardNameInput.value = 'Alexander Vance';
        cardDisplayName.textContent = 'ALEXANDER VANCE';
      }
      if (cardExpiryInput) {
        cardExpiryInput.value = '12/28';
        cardDisplayExpiry.textContent = '12/28';
      }
      const cvvInput = document.getElementById('cardCvvInput');
      if (cvvInput) cvvInput.value = '888';
    });
  }
});
