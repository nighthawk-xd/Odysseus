// Fragments stay out of HTTP requests and referrer headers.
(() => {
  const token = location.hash.slice(1);
  history.replaceState(null, '', '/reset-password');
  const form = document.getElementById('password-reset');
  if (!/^[\w-]{43}$/.test(token)) return;
  form.elements.token.value = token;
  form.hidden = false;
  document.getElementById('reset-help').hidden = true;
})();
