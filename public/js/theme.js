/* Applies the saved light/dark choice before first paint */
(function () { try { var t = localStorage.getItem('mbn_theme'); if (t === 'dark' || t === 'light') document.documentElement.setAttribute('data-theme', t); } catch (e) { /* ignore */ } })();
