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
  document.querySelectorAll('.js-push').forEach(function (pushBtn) {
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
  });

  // Progressive Web App: offline support + install prompt
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(function () {}); });
  }

  // ---------- App shell (phone) ----------
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
  };
  var esc = function (t) { var d = document.createElement('div'); d.textContent = t == null ? '' : String(t); return d.innerHTML; };

  // Theme choice on «المزيد»: auto (system) / light / dark
  var tc = document.getElementById('theme-choice');
  if (tc) {
    var cur = 'auto'; try { cur = localStorage.getItem('mbn_theme') || 'auto'; } catch (e) { /* ignore */ }
    var r0 = tc.querySelector('input[value="' + cur + '"]'); if (r0) r0.checked = true;
    tc.addEventListener('change', function (e) {
      var v = e.target.value;
      try { if (v === 'auto') localStorage.removeItem('mbn_theme'); else localStorage.setItem('mbn_theme', v); } catch (err) { /* ignore */ }
      if (v === 'auto') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', v);
    });
  }

  // Install (optional, from «المزيد»)
  var deferred = null;
  var ib = document.getElementById('install-btn');
  var standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  var st = document.getElementById('app-state');
  if (standalone && st) st.textContent = 'أنت تستعمل تطبيق MBNNEWS المثبّت.';
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; if (ib) ib.hidden = false; });
  if (ib) ib.addEventListener('click', function () {
    if (!deferred) return;
    deferred.prompt(); deferred.userChoice.finally(function () { deferred = null; ib.hidden = true; });
  });
  window.addEventListener('appinstalled', function () { if (ib) ib.hidden = true; if (st) st.textContent = 'تم تثبيت التطبيق.'; });

  // Saved articles (device only, no account)
  var SAVED = 'mbn_saved';
  var saved = function () { return store.get(SAVED, []); };
  var syncs = [];
  document.querySelectorAll('.save-btn').forEach(function (b) {
    var item = { url: b.getAttribute('data-url'), title: b.getAttribute('data-title'), img: b.getAttribute('data-img') || '', section: b.getAttribute('data-section') || '', date: b.getAttribute('data-date') || '' };
    var sync = function () {
      var on = saved().some(function (x) { return x.url === item.url; });
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.querySelector('span').textContent = on ? 'محفوظ' : 'حفظ';
    };
    syncs.push(sync); sync();
    b.addEventListener('click', function () {
      var list = saved(); var i = list.findIndex(function (x) { return x.url === item.url; });
      if (i >= 0) list.splice(i, 1); else { item.at = Date.now(); list.unshift(item); fetch(item.url, { credentials: 'same-origin' }).catch(function () {}); }
      store.set(SAVED, list.slice(0, 200)); syncs.forEach(function (f) { f(); });
    });
  });
  var renderList = function (ul, items, removable) {
    ul.innerHTML = items.map(function (x, i) {
      return '<li>' + (x.img ? '<img src="' + esc(x.img) + '" alt="" loading="lazy">' : '') + '<div class="si"><a href="' + esc(x.url) + '">' + esc(x.title) + '</a><small>' + esc([x.section, x.date].filter(Boolean).join(' · ')) + '</small></div>' +
        (removable ? '<button type="button" data-i="' + i + '" aria-label="إزالة «' + esc(x.title) + '» من المحفوظات">إزالة</button>' : '') + '</li>';
    }).join('');
  };
  var sl = document.getElementById('saved-list');
  if (sl) {
    var draw = function () { var l = saved(); renderList(sl, l, true); document.getElementById('saved-empty').hidden = l.length > 0; };
    draw();
    sl.addEventListener('click', function (e) {
      var i = e.target.getAttribute && e.target.getAttribute('data-i'); if (i == null) return;
      var l = saved(); l.splice(Number(i), 1); store.set(SAVED, l); draw();
      var next = sl.querySelector('button') || document.querySelector('#saved-empty a'); if (next) next.focus();
    });
  }

  // Offline page: list articles really available on this device
  var ol = document.getElementById('offline-list');
  if (ol && 'caches' in window) {
    caches.keys().then(function (names) { var n = names.filter(function (k) { return k.indexOf('mbn-pages') === 0; })[0]; return n ? caches.open(n).then(function (c) { return c.keys(); }) : []; }).then(function (reqs) {
      var have = reqs.map(function (r) { return new URL(r.url).pathname; });
      var items = saved().filter(function (x) { return have.indexOf(x.url) >= 0; });
      var seen = items.map(function (x) { return x.url; });
      have.forEach(function (p) { if (p.indexOf('/news/') === 0 && seen.indexOf(p) < 0) { seen.push(p); items.push({ url: p, title: decodeURIComponent(p.replace(/^\/news\/\d+-/, '')).replace(/-/g, ' ') }); } });
      ['/', '/latest', '/saved'].forEach(function (p) { if (have.indexOf(p) >= 0) items.push({ url: p, title: { '/': 'الصفحة الرئيسية', '/latest': 'آخر الأخبار', '/saved': 'المحفوظات' }[p] }); });
      if (items.length) { renderList(ol, items, false); document.getElementById('offline-box').hidden = false; }
    }).catch(function () {});
  }
  var rb = document.getElementById('retry-btn'); if (rb) rb.addEventListener('click', function () { location.reload(); });

  // Wide tables scroll inside their own box
  document.querySelectorAll('.prose table').forEach(function (t) {
    if (t.parentNode.classList.contains('table-wrap')) return;
    var w = document.createElement('div'); w.className = 'table-wrap'; w.tabIndex = 0; w.setAttribute('role', 'region'); w.setAttribute('aria-label', 'جدول (اسحب أفقيًا)');
    t.parentNode.insertBefore(w, t); w.appendChild(t);
  });

  // Bottom bar steps aside while typing or in fullscreen video
  var body = document.body;
  var isField = function (el) { return el && (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || (el.tagName === 'INPUT' && !/^(checkbox|radio|submit|button|hidden)$/.test(el.type))); };
  if (isField(document.activeElement)) body.classList.add('kb-open');
  document.addEventListener('focusin', function (e) { if (isField(e.target)) body.classList.add('kb-open'); });
  document.addEventListener('focusout', function () { setTimeout(function () { if (!isField(document.activeElement)) body.classList.remove('kb-open'); }, 50); });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', function () { body.classList.toggle('kb-open', window.visualViewport.height < window.innerHeight * 0.75 || isField(document.activeElement)); });
  var fs = function () { body.classList.toggle('fs', Boolean(document.fullscreenElement || document.webkitFullscreenElement)); };
  document.addEventListener('fullscreenchange', fs); document.addEventListener('webkitfullscreenchange', fs);

  // iOS home-screen app bug (black-translucent + viewport-fit=cover): fixed bottom:0 sits above the real
  // screen bottom by about the status-bar height. Measure the real gap and pull the bottom bar down by it.
  var fixGap = function () {
    var gap = 0;
    if (standalone && /iPhone|iPad|iPod/.test(navigator.userAgent) && !body.classList.contains('kb-open')) {
      var portrait = window.innerHeight >= window.innerWidth;
      var sh = portrait ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
      gap = Math.round(sh - window.innerHeight);
      if (gap < 0 || gap > 80) gap = 0;
    }
    root.style.setProperty('--bar-gap', gap + 'px');
  };
  fixGap();
  window.addEventListener('resize', fixGap);
  window.addEventListener('orientationchange', function () { setTimeout(fixGap, 300); });
  window.addEventListener('pageshow', fixGap);

  // Keep scroll position (and filters, which live in the URL) when coming back from an article
  try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) { /* ignore */ }
  var key = 'mbn_scroll:' + location.pathname + location.search;
  var nav0 = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
  var back = nav0 ? nav0.type === 'back_forward' : (performance.navigation && performance.navigation.type === 2);
  var y = Number(sessionStorage.getItem(key) || 0);
  if (back && y) { window.scrollTo(0, y); window.addEventListener('load', function () { window.scrollTo(0, y); }); }
  var saveY = function () { try { sessionStorage.setItem(key, String(window.scrollY)); } catch (e) { /* ignore */ } };
  window.addEventListener('pagehide', saveY);
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('a[href]')) saveY(); });
  window.addEventListener('pageshow', function (e) { if (e.persisted) { body.classList.remove('kb-open'); } });
})();
