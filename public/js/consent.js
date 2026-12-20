(() => {
  const banner = document.getElementById('analytics-choice');
  const settings = document.getElementById('analytics-settings');
  if (!banner || !settings) return;
  const id = banner.dataset.measurement;
  const key = 'odysseus:analytics:v1';
  let choice;
  try { choice = localStorage.getItem(key); } catch {}
  let loaded = false;
  function load() {
    if (loaded || !id || banner.dataset.measure !== 'yes') return;
    loaded = true;
    window.dataLayer = window.dataLayer || [];
    function gtag() { window.dataLayer.push(arguments); }
    gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
    gtag('consent','update',{analytics_storage:'granted'});
    gtag('js',new Date());
    gtag('config',id,{send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false,
      page_location:location.origin + location.pathname,page_referrer:'',cookie_domain:location.hostname});
    gtag('event','page_view',{page_location:location.origin + location.pathname,page_title:document.title,page_referrer:''});
    const tag = document.createElement('script');
    tag.async = true; tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    document.head.appendChild(tag);
  }
  function set(value) {
    choice = value;
    try { localStorage.setItem(key,value); } catch {}
    banner.hidden = true;
    if (value === 'allow') { load(); return; }
    if (id) window['ga-disable-' + id] = true;
    for (const c of document.cookie.split(';')) {
      const name = c.split('=')[0].trim();
      if (/^_ga(?:_|$)/.test(name)) {
        document.cookie = name + '=; Max-Age=0; Path=/';
        document.cookie = name + '=; Max-Age=0; Path=/; Domain=' + location.hostname;
      }
    }
    if (loaded) location.reload();
  }
  settings.hidden = !id;
  settings.onclick = () => { banner.hidden = false; banner.querySelector('button').focus(); };
  banner.querySelector('[data-allow]').onclick = () => { window['ga-disable-' + id] = false; set('allow'); };
  banner.querySelector('[data-decline]').onclick = () => set('deny');
  if (choice === 'allow') load();
  else if (id && choice !== 'deny') banner.hidden = false;
})();
