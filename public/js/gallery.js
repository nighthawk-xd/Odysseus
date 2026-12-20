const gallery = document.querySelector('.voyage-gallery');
const frame = gallery.querySelector('.photo-view');
const thumbs = [...gallery.querySelectorAll('.photo-strip a')];
const viewer = gallery.querySelector('dialog');
const zoom = frame.querySelector('.photo-open');
const photo = zoom.querySelector('img');
const credit = frame.querySelector('.photo-credit');
let current = 0;

function showPhoto(index) {
  current = (index + thumbs.length) % thumbs.length;
  const chosen = thumbs[current];
  const { place, type, alt, by, link } = chosen.dataset;
  for (const thumb of thumbs) thumb.setAttribute('aria-current', String(thumb === chosen));
  photo.src = zoom.href = chosen.href;
  photo.alt = alt;
  frame.querySelector('strong').textContent = place;
  frame.querySelector('.photo-type').textContent = type;
  frame.querySelector('.photo-count').textContent = (current + 1) + ' / ' + thumbs.length;
  credit.hidden = !by;
  credit.href = link;
  credit.textContent = 'Photo by ' + by + ' on Unsplash';
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    photo.animate([{opacity:0.6}, {opacity:1}], {duration:200});
  }
}

thumbs.forEach((thumb, index) => thumb.addEventListener('click', event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  showPhoto(index);
}));

for (const button of frame.querySelectorAll('[data-step]')) {
  button.hidden = false;
  button.addEventListener('click', () => showPhoto(current + Number(button.dataset.step)));
}
gallery.addEventListener('keydown', event => {
  if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  showPhoto(current + (event.key === 'ArrowLeft' ? -1 : 1));
  if (thumbs.includes(event.target)) thumbs[current].focus();
});

let touch;
frame.addEventListener('touchstart', event => {
  touch = event.touches.length === 1 ? event.touches[0] : null;
}, {passive:true});
frame.addEventListener('touchend', event => {
  if (!touch) return;
  const end = event.changedTouches[0];
  const dx = end.clientX - touch.clientX;
  if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(end.clientY - touch.clientY)) {
    showPhoto(current + (dx < 0 ? 1 : -1));
  }
  touch = null;
});

zoom.addEventListener('click', event => {
  if (!viewer.showModal || event.metaKey || event.ctrlKey) return;
  event.preventDefault();
  if (viewer.open) return viewer.close();
  viewer.append(frame);
  zoom.setAttribute('aria-label','Close enlarged photo');
  viewer.showModal();
});
viewer.querySelector('.photo-close').addEventListener('click', () => viewer.close());
viewer.addEventListener('close', () => {
  gallery.prepend(frame);
  zoom.setAttribute('aria-label','Enlarge photo');
  zoom.focus({preventScroll:true});
});
