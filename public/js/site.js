(function () {
  'use strict';
  var toggle = document.querySelector('.nav-toggle');
  var nav = document.getElementById('mainnav');
  if (toggle && nav) toggle.addEventListener('click', function () {
    var open = nav.classList.toggle('is-open');
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  var status = document.querySelector('.copy-status');
  document.querySelectorAll('[data-copy]').forEach(function (b) {
    b.addEventListener('click', function () {
      var url = b.getAttribute('data-copy');
      var done = function () { if (status) status.textContent = 'تم نسخ الرابط ✓'; };
      if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, function () { window.prompt('انسخ الرابط:', url); });
      else { window.prompt('انسخ الرابط:', url); }
    });
  });
  document.querySelectorAll('.js-native-share').forEach(function (b) {
    if (!navigator.share) return;
    b.hidden = false;
    b.addEventListener('click', function () { navigator.share({ title: b.dataset.title, url: b.dataset.url }).catch(function () {}); });
  });

  var cookie = document.getElementById('cookie');
  try {
    if (cookie && !localStorage.getItem('mbn_cookie_ok')) {
      cookie.hidden = false;
      document.getElementById('cookie-ok').addEventListener('click', function () { localStorage.setItem('mbn_cookie_ok', '1'); cookie.hidden = true; });
    }
  } catch (e) { /* storage unavailable */ }

  // Region → city dependent select
  var rs = document.getElementById('region-select');
  var cs = document.getElementById('city-select');
  if (rs && cs && rs.dataset.cities) {
    var data = JSON.parse(rs.dataset.cities);
    var fill = function (keep) {
      var r = data.find(function (x) { return x.slug === rs.value; });
      var cur = keep ? cs.value : '';
      cs.innerHTML = '<option value="">كل المدن</option>';
      (r ? r.cities : []).forEach(function (c) {
        var o = document.createElement('option'); o.value = c[0]; o.textContent = c[1]; if (c[0] === cur) o.selected = true; cs.appendChild(o);
      });
    };
    rs.addEventListener('change', function () { fill(false); });
    if (cs.options.length <= 1) fill(true);
  }
  // Mobile app bar: "sections" opens the main menu
  document.querySelectorAll('.js-sections').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!nav) return;
      var open = nav.classList.toggle('is-open');
      if (toggle) toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      b.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  // Progressive Web App: offline support + install prompt
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(function () {}); });
  }
  var box = document.getElementById('install');
  var deferred = null;
  var dismissed = false;
  try { dismissed = localStorage.getItem('mbn_install_x') === '1'; } catch (e) { /* ignore */ }
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferred = e;
    if (box && !dismissed) box.hidden = false;
  });
  if (box) {
    document.getElementById('install-ok').addEventListener('click', function () {
      box.hidden = true;
      if (deferred) { deferred.prompt(); deferred.userChoice.finally(function () { deferred = null; }); }
    });
    document.getElementById('install-x').addEventListener('click', function () {
      box.hidden = true;
      try { localStorage.setItem('mbn_install_x', '1'); } catch (e) { /* ignore */ }
    });
  }
  window.addEventListener('appinstalled', function () { if (box) box.hidden = true; });
})();
