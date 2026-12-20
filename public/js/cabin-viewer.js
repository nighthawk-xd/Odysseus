const viewer = document.querySelector('.cabin-viewer');
const image = new Image();

// Keep the selected cabin and its preview visible when the previous photo collapses.
document.querySelector('.cabin-choices')?.addEventListener('change', event => {
  const label = event.target.closest('label');
  if (!label?.nextElementSibling?.matches('.cabin-photo')) return;
  const top = label.getBoundingClientRect().top;
  if (top < 90 || label.nextElementSibling.getBoundingClientRect().bottom > innerHeight) {
    label.scrollIntoView({ block:'start', behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }
});

for (const link of document.querySelectorAll('[data-cabin-view]')) {
  link.addEventListener('click', event => {
    if (!viewer.showModal || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    viewer.querySelector('h2').textContent = link.dataset.cabinView;
    viewer.querySelector('button').after(image);
    image.src = link.href;
    image.alt = link.querySelector('img').alt;
    viewer.showModal();
  });
}
viewer.querySelector('button').addEventListener('click', () => viewer.close());
viewer.addEventListener('click', event => {
  if (event.target === viewer) viewer.close();
});
