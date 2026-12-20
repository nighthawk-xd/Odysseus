'use strict';
const motion = matchMedia('(prefers-reduced-motion: no-preference)');
const fine = matchMedia('(pointer: fine)');
const accountMenu = document.querySelector('.account-menu');
if (accountMenu) {
  const closeOutside = event => {
    if (!accountMenu.contains(event.target) || (event.type === 'click' && event.target.closest('a'))) accountMenu.open = false;
  };
  document.addEventListener('click', closeOutside);
  document.addEventListener('focusin', closeOutside);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && accountMenu.open) {
      accountMenu.open = false;
      accountMenu.querySelector('summary').focus();
    }
  });
}
const menu = document.querySelector('#menu-trigger');
menu.hidden = false;
function closeMenu() { menu.setAttribute('aria-expanded', 'false'); }
menu.addEventListener('click', () => menu.setAttribute('aria-expanded', String(menu.getAttribute('aria-expanded') !== 'true')));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') { closeMenu(); menu.focus(); }
});
document.addEventListener('click', e => { if (!menu.parentElement.contains(e.target)) closeMenu(); });

for (const button of document.querySelectorAll('[data-save]')) {
  const key = 'odysseus:saved:' + button.dataset.save;
  try {
    button.setAttribute('aria-pressed', String(localStorage.getItem(key) === 'yes'));
    button.hidden = false;
    button.onclick = () => {
      const saved = button.getAttribute('aria-pressed') !== 'true';
      if (saved) localStorage.setItem(key, 'yes'); else localStorage.removeItem(key);
      button.setAttribute('aria-pressed', String(saved));
    };
  } catch { button.hidden = true; }
}
for (const img of document.querySelectorAll('.cruise-card-img')) {
  if (!img.complete) {
    const ready = () => img.parentElement.classList.remove('await-image');
    img.parentElement.classList.add('await-image');
    img.addEventListener('load', ready, {once:true});
    img.addEventListener('error', ready, {once:true});
  }
}
for (const item of document.querySelectorAll('.hero-section button,.cruise-card')) {
  item.addEventListener('pointermove', e => {
    if (!fine.matches || !motion.matches) return;
    const rect = item.getBoundingClientRect();
    if (item.matches('button')) item.style.translate = ((e.clientX - rect.left - rect.width / 2) * .06) + 'px 0';
    else item.style.rotate = Math.max(-1.2, Math.min(1.2, e.movementX * .12)) + 'deg';
  });
  item.addEventListener('pointerleave', () => { item.style.translate = ''; item.style.rotate = ''; });
}
document.addEventListener('submit', event => {
  const button = event.submitter;
  if (event.defaultPrevented || !button) return;
  button.classList.add('working');
  button.setAttribute('aria-busy','true');
});
window.addEventListener('pageshow', () => document.querySelectorAll('.working').forEach(b => {
  b.classList.remove('working'); b.removeAttribute('aria-busy');
}));
// Cancellation is committed once the same pointer or key has held for 1.5 seconds.
for (const button of document.querySelectorAll('.hold-confirm')) {
  const form = button.form;
  const duration = 1500;
  let source = null, start, frame, submitted = false;

  let level = 0;

  function draw(value) {
    level = value;
    if (!motion.matches || value === 0 || value === 100) {
      const edge = Math.floor(value / 25) * 25;
      button.style.setProperty('--wave', 'inset(0 ' + (100 - edge) + '% 0 0)');
      button.style.removeProperty('--ripple');
      return;
    }

    // Taper both waves at the ends so only a completed hold fills the button.
    const phase = performance.now() / 210;
    const amplitude = Math.min(1, value / 10, (100 - value) / 10);
    function wave(offset, shift) {
      const points = ['0 0'];
      for (let y = 0; y <= 100; y += 4) {
        const angle = y * Math.PI / 50 + phase + shift;
        const x = amplitude * (offset + 7 * Math.sin(angle) + 2 * Math.sin(2 * angle - phase));
        points.push('calc(' + value + '% + ' + x.toFixed(2) + 'px) ' + y + '%');
      }
      return 'polygon(' + points.join(',') + ',0 100%)';
    }
    button.style.setProperty('--wave', wave(0, 0));
    button.style.setProperty('--ripple', wave(7, 1.6));
  }

  function reset() {
    cancelAnimationFrame(frame);
    source = null;
    submitted = false;
    button.removeAttribute('aria-busy');
    draw(0);
  }

  function abort() {
    if (source === null) return;
    source = null;
    cancelAnimationFrame(frame);
    if (!motion.matches || !level) return reset();

    // Release cancels immediately. Only the visual fill continues draining.
    const from = level;
    const released = performance.now();
    function drain() {
      const remaining = Math.max(0, 1 - (performance.now() - released) / 280);
      draw(from * remaining ** 2);
      if (remaining > 0) frame = requestAnimationFrame(drain);
    }
    frame = requestAnimationFrame(drain);
  }

  function tick() {
    if (source === null) return;
    const elapsed = performance.now() - start;
    if (elapsed < duration) {
      const t = elapsed / duration;
      draw(100 * (t - 0.06 * Math.sin(2 * Math.PI * t)));
      frame = requestAnimationFrame(tick);
      return;
    }
    source = null;
    draw(100);
    button.setAttribute('aria-busy', 'true');
    submitted = true;
    form.requestSubmit();
  }

  function begin(input) {
    if (submitted || source !== null || !form.reportValidity()) return;
    cancelAnimationFrame(frame);
    draw(0);
    source = input;
    start = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function release(input) {
    if (source !== input) return;
    if (performance.now() - start >= duration) tick();
    else abort();
  }

  form.addEventListener('submit', event => {
    if (!submitted) event.preventDefault();
  });
  form.addEventListener('input', abort);
  form.addEventListener('invalid', reset, true);
  button.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    button.setPointerCapture(event.pointerId);
    begin(event.pointerId);
  });
  button.addEventListener('pointermove', event => {
    if (source !== event.pointerId) return;
    const rect = button.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) abort();
  });
  button.addEventListener('pointerup', event => release(event.pointerId));
  button.addEventListener('pointercancel', abort);
  button.addEventListener('lostpointercapture', abort);
  button.addEventListener('contextmenu', event => event.preventDefault());
  button.addEventListener('keydown', event => {
    if (event.key === 'Escape') abort();
    if (![' ', 'Enter'].includes(event.key)) return;
    event.preventDefault();
    if (!event.repeat) begin(event.key);
  });
  button.addEventListener('keyup', event => release(event.key));
  button.addEventListener('blur', abort);
  button.closest('details')?.addEventListener('toggle', event => {
    if (!event.target.open) abort();
  });
  window.addEventListener('blur', abort);
  document.addEventListener('visibilitychange', abort);
  window.addEventListener('pageshow', reset);
  button.disabled = false;
}

const catalogSwitch = document.querySelector('.catalog-switch');
if (catalogSwitch && document.querySelector('[data-save]:not([hidden])')) {
  catalogSwitch.hidden = false;
  const [all, saved] = catalogSwitch.querySelectorAll('button');
  const results = document.querySelector('#results h2');
  const originalHeading = results?.textContent;
  const refresh = () => {
    const onlySaved = saved.getAttribute('aria-pressed') === 'true';
    let count = 0;
    document.querySelectorAll('.cruise-grid .cruise-card').forEach(card => {
      card.hidden = onlySaved && card.querySelector('[data-save]').getAttribute('aria-pressed') !== 'true';
      if (!card.hidden) count++;
    });
    document.querySelector('#saved-empty').hidden = count > 0;
    if (results) results.textContent = onlySaved ? 'Saved cruises (' + count + ')' : originalHeading;
  };
  for (const btn of [all, saved]) btn.onclick = () => {
    all.setAttribute('aria-pressed', String(btn === all));
    saved.setAttribute('aria-pressed', String(btn === saved));
    catalogSwitch.classList.toggle('saved-only', btn === saved);
    if (btn === all && location.hash === '#saved') history.replaceState(null, '', '#results');
    refresh();
  };
  function showSaved() {
    if (location.hash !== '#saved') return;
    saved.click();
    (results || catalogSwitch).scrollIntoView({block:'center'});
  }
  showSaved();
  window.addEventListener('hashchange', showSaved);
  document.querySelector('.cruise-grid').addEventListener('click', e => {
    if (e.target.closest('[data-save]')) refresh();
  });
}
