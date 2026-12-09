(function () {
  'use strict';
  var toggle = document.querySelector('.nav-toggle');
  var nav = document.getElementById('mainnav');
  if (toggle && nav) toggle.addEventListener('click', function () {
    var open = nav.classList.toggle('is-open');
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  // "More" sections menu (click / keyboard; Escape closes)
  var moreBtn = document.querySelector('.more-toggle');
  var moreMenu = document.getElementById('more-menu');
  if (moreBtn && moreMenu) {
    var setMore = function (open) { moreBtn.setAttribute('aria-expanded', open ? 'true' : 'false'); moreMenu.classList.toggle('is-open', open); };
    moreBtn.addEventListener('click', function (e) { e.stopPropagation(); setMore(moreBtn.getAttribute('aria-expanded') !== 'true'); });
    document.addEventListener('click', function (e) { if (!moreMenu.contains(e.target)) setMore(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (moreBtn.getAttribute('aria-expanded') === 'true') { setMore(false); moreBtn.focus(); }
      if (nav && nav.classList.contains('is-open') && toggle) { nav.classList.remove('is-open'); toggle.setAttribute('aria-expanded', 'false'); toggle.focus(); }
    });
  }

  // Forms: move focus to the first field that needs fixing; in-page links to a field focus it
  var invalid = document.querySelector('form [aria-invalid="true"]');
  if (invalid) invalid.focus();
  document.querySelectorAll('a[href^="#"]').forEach(function (a) {
    var target = document.getElementById(a.getAttribute('href').slice(1));
    if (target && /^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName)) a.addEventListener('click', function (e) { e.preventDefault(); target.focus(); target.select && target.select(); });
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


  // Light / dark theme toggle (choice remembered on this device)
  var root = document.documentElement;
  var isDark = function () {
    var t = root.getAttribute('data-theme');
    return t ? t === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  };
  document.querySelectorAll('.js-theme').forEach(function (b) {
    var sync = function () { b.setAttribute('aria-pressed', isDark() ? 'true' : 'false'); };
    sync();
    b.addEventListener('click', function () {
      var next = isDark() ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem('mbn_theme', next); } catch (e) { /* ignore */ }
      sync();
    });
  });

  // Header shadow once the page scrolls + reading progress on articles
  var head = document.querySelector('.masthead');
  var bar = document.querySelector('.read-progress span');
  var art = document.querySelector('.article__main') || document.querySelector('.article');
  var ticking = false;
  var onScroll = function () {
    ticking = false;
    if (head) head.classList.toggle('is-stuck', window.scrollY > 8);
    if (bar && art) {
      var r = art.getBoundingClientRect();
      var total = r.height - window.innerHeight;
      var p = total > 0 ? Math.min(1, Math.max(0, -r.top / total)) : 1;
      bar.style.transform = 'scaleX(' + p + ')';
    }
  };
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();

  // Readership counter: one beacon per article per browser session
  var viewed = document.querySelector('[data-view]');
  if (viewed) {
    var vid = viewed.getAttribute('data-view');
    var seen = false;
    try { seen = sessionStorage.getItem('mbn_v_' + vid) === '1'; sessionStorage.setItem('mbn_v_' + vid, '1'); } catch (e) { /* ignore */ }
    if (!seen) setTimeout(function () {
      if (navigator.sendBeacon) navigator.sendBeacon('/v/' + vid);
      else fetch('/v/' + vid, { method: 'POST', keepalive: true, credentials: 'same-origin' }).catch(function () {});
    }, 3000);
  }

  // Web Push: breaking news alerts
  var pushBtn = document.querySelector('.js-push');
  if (pushBtn && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) {
    var b64 = function (s) {
      var pad = '='.repeat((4 - s.length % 4) % 4);
      var raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
      var out = new Uint8Array(raw.length);
      for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
      return out;
    };
    var post = function (url, body) {
      return fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': document.body.getAttribute('data-csrf') || '' }, body: JSON.stringify(body) });
    };
    var setOn = function (on) {
      pushBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      pushBtn.setAttribute('aria-label', on ? 'إيقاف تنبيهات الأخبار العاجلة' : 'تفعيل تنبيهات الأخبار العاجلة');
      pushBtn.title = on ? 'التنبيهات مفعّلة — انقر للإيقاف' : 'تفعيل تنبيهات الأخبار العاجلة';
    };
    navigator.serviceWorker.ready.then(function (reg) {
      pushBtn.hidden = Notification.permission === 'denied';
      reg.pushManager.getSubscription().then(function (sub) { setOn(Boolean(sub)); });
      pushBtn.addEventListener('click', function () {
        pushBtn.disabled = true;
        reg.pushManager.getSubscription().then(function (sub) {
          if (sub) return sub.unsubscribe().then(function () { return post('/push/unsubscribe', { endpoint: sub.endpoint }); }).then(function () { setOn(false); });
          return Notification.requestPermission().then(function (perm) {
            if (perm !== 'granted') { pushBtn.hidden = perm === 'denied'; return; }
            return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(pushBtn.getAttribute('data-key')) })
              .then(function (s) { return post('/push/subscribe', s.toJSON()); })
              .then(function (r) { setOn(r.ok); });
          });
        }).catch(function () { setOn(false); }).finally(function () { pushBtn.disabled = false; });
      });
    });
  }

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
