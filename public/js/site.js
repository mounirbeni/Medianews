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
})();
