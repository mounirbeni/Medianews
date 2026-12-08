(function () {
  'use strict';
  var CSRF = document.body.dataset.csrf;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  // Mobile nav
  var tg = $('.nav-toggle'), nav = $('#adminnav');
  if (tg && nav) tg.addEventListener('click', function () { var o = nav.classList.toggle('is-open'); tg.setAttribute('aria-expanded', o); });

  // Confirmations
  $$('form[data-confirm]').forEach(function (f) {
    f.addEventListener('submit', function (e) { var m = f.dataset.confirm; if (m && !window.confirm(m)) e.preventDefault(); });
  });

  // Unsaved changes warning
  var dirty = false;
  $$('form[data-dirty-check]').forEach(function (f) {
    f.addEventListener('input', function () { dirty = true; });
    f.addEventListener('submit', function () { dirty = false; });
  });
  $$('[form="article-form"]').forEach(function (el) { el.addEventListener('change', function () { dirty = true; }); });
  $$('button[form]').forEach(function (b) { b.addEventListener('click', function () { dirty = false; }); });
  window.addEventListener('beforeunload', function (e) { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

  // Type-dependent fields
  var typeSel = $('#type');
  var applyTypes = function () {
    if (!typeSel) return;
    $$('[data-show-types]').forEach(function (el) { el.hidden = el.dataset.showTypes.split(',').indexOf(typeSel.value) === -1; });
  };
  if (typeSel) { typeSel.addEventListener('change', applyTypes); applyTypes(); }

  // ---------- Media picker ----------
  var picker = $('#picker');
  var pickerState = { kind: 'image', page: 1, q: '', onPick: null, multi: false };
  function loadPicker(reset) {
    if (!picker) return;
    if (reset) { pickerState.page = 1; $('[data-picker-grid]', picker).innerHTML = ''; }
    var kinds = pickerState.kind.split(',');
    var url = '/admin/media/picker.json?page=' + pickerState.page + '&q=' + encodeURIComponent(pickerState.q) + (kinds.length === 1 ? '&kind=' + kinds[0] : '');
    fetch(url, { headers: { Accept: 'application/json' }, credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (data) {
      var grid = $('[data-picker-grid]', picker);
      data.items.filter(function (m) { return kinds.indexOf(m.kind) !== -1; }).forEach(function (m) {
        var b = document.createElement('button'); b.type = 'button';
        b.innerHTML = (m.thumb ? '<img src="' + esc(m.thumb) + '" alt="">' : '<div class="filetype">' + esc(m.kind) + '</div>') + '<span>' + esc(m.title) + '</span>';
        b.addEventListener('click', function () { pickerState.onPick(m); if (!pickerState.multi) picker.close(); else b.style.borderColor = '#0b6b3a'; });
        grid.appendChild(b);
      });
      if (!grid.children.length) grid.innerHTML = '<p class="muted">لا توجد ملفات. ارفع ملفًا جديدًا.</p>';
      $('[data-picker-more]', picker).hidden = data.page >= data.pages;
    });
  }
  function openPicker(kind, onPick, multi) {
    if (!picker) return;
    pickerState.kind = kind; pickerState.onPick = onPick; pickerState.multi = !!multi; pickerState.q = '';
    $('[data-picker-q]', picker).value = '';
    loadPicker(true);
    picker.showModal();
  }
  if (picker) {
    $('[data-close]', picker).addEventListener('click', function () { picker.close(); });
    $('[data-picker-more]', picker).addEventListener('click', function () { pickerState.page++; loadPicker(false); });
    var t;
    $('[data-picker-q]', picker).addEventListener('input', function (e) { clearTimeout(t); t = setTimeout(function () { pickerState.q = e.target.value; loadPicker(true); }, 300); });
    $('[data-picker-upload]', picker).addEventListener('change', function (e) {
      var files = e.target.files; if (!files.length) return;
      var fd = new FormData(); Array.prototype.forEach.call(files, function (f) { fd.append('files', f); });
      var st = $('.picker__status', picker); st.textContent = 'جارٍ الرفع…';
      fetch('/admin/media/upload', { method: 'POST', body: fd, headers: { 'X-CSRF-Token': CSRF, Accept: 'application/json' }, credentials: 'same-origin' })
        .then(function (r) { return r.json(); }).then(function (res) {
          st.textContent = res.errors && res.errors.length ? res.errors.join(' — ') : 'تم الرفع ✓ (أكمل النص البديل والمصدر من المكتبة)';
          loadPicker(true);
        }).catch(function () { st.textContent = 'فشل الرفع'; });
      e.target.value = '';
    });
  }

  // Single media fields
  $$('.mediafield').forEach(function (mf) {
    var input = $('input[type=hidden]', mf), prev = $('.mediafield__preview', mf);
    $('[data-pick]', mf).addEventListener('click', function () {
      openPicker(mf.dataset.kind, function (m) {
        input.value = m.id; dirty = true;
        prev.innerHTML = (m.thumb ? '<img src="' + esc(m.thumb) + '" alt="">' : '') + '<span>' + esc(m.title) + '</span>';
      });
    });
    $('[data-clear]', mf).addEventListener('click', function () { input.value = ''; prev.innerHTML = '<span class="muted">لا شيء</span>'; dirty = true; });
  });

  // Gallery
  $$('[data-gallery]').forEach(function (g) {
    var list = $('.gallerypick__list', g);
    var add = function (m) {
      if ($('li[data-id="' + m.id + '"]', list)) return;
      var li = document.createElement('li'); li.dataset.id = m.id; li.draggable = true;
      li.innerHTML = '<input type="hidden" name="gallery" value="' + m.id + '"><img src="' + esc(m.thumb) + '" alt=""><button type="button" data-remove aria-label="إزالة">×</button>';
      list.appendChild(li); dirty = true;
    };
    $('[data-gallery-add]', g).addEventListener('click', function () { openPicker('image', add, true); });
    list.addEventListener('click', function (e) { if (e.target.matches('[data-remove]')) { e.target.closest('li').remove(); dirty = true; } });
    var dragged = null;
    list.addEventListener('dragstart', function (e) { dragged = e.target.closest('li'); });
    list.addEventListener('dragover', function (e) { e.preventDefault(); var over = e.target.closest('li'); if (over && dragged && over !== dragged) list.insertBefore(dragged, over.nextSibling === dragged ? over : over.nextSibling); });
    $$('li', list).forEach(function (li) { li.draggable = true; });
  });

  // ---------- Rich text editor ----------
  $$('[data-rte]').forEach(function (rte) {
    var area = $('.rte__area', rte), src = $('.rte__src', rte), bar = $('.rte__bar', rte);
    var form = rte.closest('form');
    area.innerHTML = src.value;
    var sourceMode = false;
    var sync = function () { if (!sourceMode) src.value = area.innerHTML; };
    area.addEventListener('input', function () { sync(); dirty = true; });
    if (form) form.addEventListener('submit', sync);
    $$('button[form="' + (form && form.id) + '"]').forEach(function (b) { b.addEventListener('click', sync); });
    try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch (e) { /* noop */ }
    var savedRange = null;
    var save = function () { var s = window.getSelection(); if (s.rangeCount && area.contains(s.anchorNode)) savedRange = s.getRangeAt(0).cloneRange(); };
    var restore = function () { area.focus(); if (savedRange) { var s = window.getSelection(); s.removeAllRanges(); s.addRange(savedRange); } };
    area.addEventListener('keyup', save); area.addEventListener('mouseup', save); area.addEventListener('blur', save);
    var insert = function (html) { restore(); document.execCommand('insertHTML', false, html); sync(); dirty = true; };

    bar.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.cmd) {
        if (sourceMode) return;
        restore();
        document.execCommand(b.dataset.cmd, false, b.dataset.val ? '<' + b.dataset.val + '>' : null);
        sync(); dirty = true; return;
      }
      var act = b.dataset.act;
      if (act === 'source') {
        sourceMode = !sourceMode;
        if (sourceMode) { src.value = area.innerHTML; src.hidden = false; area.hidden = true; }
        else { area.innerHTML = src.value; src.hidden = true; area.hidden = false; }
        b.setAttribute('aria-pressed', sourceMode); return;
      }
      if (sourceMode) return;
      if (act === 'link') {
        var url = window.prompt('أدخل الرابط (https://… أو /مسار-داخلي):');
        if (url && /^(https?:\/\/|\/|mailto:)/.test(url)) { restore(); document.execCommand('createLink', false, url); sync(); }
      } else if (act === 'table') {
        var rows = parseInt(window.prompt('عدد الصفوف:', '3'), 10) || 0, cols = parseInt(window.prompt('عدد الأعمدة:', '3'), 10) || 0;
        if (rows > 0 && cols > 0 && rows < 50 && cols < 12) {
          var h = '<table><thead><tr>' + new Array(cols + 1).join('<th>عنوان</th>') + '</tr></thead><tbody>';
          for (var i = 0; i < rows - 1; i++) h += '<tr>' + new Array(cols + 1).join('<td>&nbsp;</td>') + '</tr>';
          insert(h + '</tbody></table><p></p>');
        }
      } else if (act === 'image') {
        save();
        openPicker('image', function (m) {
          var cap = m.caption || '', credit = [m.source, m.rights].filter(Boolean).join(' / ');
          insert('<figure class="image" data-media-id="' + m.id + '"><img src="' + esc(m.url) + '" srcset="' + esc(m.srcset) + '" sizes="(max-width: 900px) 100vw, 760px" alt="' + esc(m.alt || '') + '" width="' + (m.width || '') + '" height="' + (m.height || '') + '"><figcaption>' + esc(cap) + (credit ? ' (' + esc(credit) + ')' : '') + '</figcaption></figure><p></p>');
        });
      } else if (act === 'media') {
        save();
        openPicker('video,audio,document', function (m) {
          if (m.kind === 'video') insert('<figure class="media"><video controls preload="metadata" src="' + esc(m.url) + '"></video><figcaption>' + esc(m.title) + '</figcaption></figure><p></p>');
          else if (m.kind === 'audio') insert('<figure class="media"><audio controls preload="metadata" src="' + esc(m.url) + '"></audio><figcaption>' + esc(m.title) + '</figcaption></figure><p></p>');
          else insert('<p><a href="' + esc(m.url) + '">📄 ' + esc(m.title) + '</a></p>');
        });
      } else if (act === 'embed') {
        var u = window.prompt('رابط فيديو YouTube أو Vimeo أو Dailymotion:');
        if (!u) return;
        var id, emb = null;
        if ((id = /(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{6,})/.exec(u))) emb = 'https://www.youtube-nocookie.com/embed/' + id[1];
        else if ((id = /vimeo\.com\/(?:video\/)?(\d+)/.exec(u))) emb = 'https://player.vimeo.com/video/' + id[1];
        else if ((id = /dailymotion\.com\/(?:embed\/)?video\/(\w+)/.exec(u))) emb = 'https://www.dailymotion.com/embed/video/' + id[1];
        if (!emb) { window.alert('رابط غير مدعوم.'); return; }
        insert('<div class="embed"><iframe src="' + emb + '" title="فيديو مضمّن" width="560" height="315" allowfullscreen loading="lazy"></iframe></div><p></p>');
      }
    });
  });
})();
