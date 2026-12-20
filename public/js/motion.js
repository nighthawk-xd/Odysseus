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
// A deliberate hold confirms on release. Short taps and keyboard activation use the native confirmation.
for (const form of document.querySelectorAll('form[onsubmit*="confirm"]')) {
  const b = form.querySelector('button[type=submit], button:not([type])');
  if (!b || b.name || form.closest('.cancel-action')) continue;
  let start = 0, held = false;
  const reset = () => { start = 0; held = false; b.classList.remove('holding'); };
  b.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    reset(); start = performance.now(); b.classList.add('holding');
  });
  b.addEventListener('pointerup', () => { held = start > 0 && performance.now() - start >= 900; b.classList.remove('holding'); });
  b.addEventListener('pointerleave', reset);
  b.addEventListener('pointercancel', reset);
  b.addEventListener('click', e => {
    if (e.detail && held) { e.preventDefault(); reset(); HTMLFormElement.prototype.submit.call(form); }
  });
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
