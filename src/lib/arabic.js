'use strict';
// Arabic normalization for full-text search (index & query use the same rules)
const PREFIXES = ['وبال', 'وال', 'فال', 'بال', 'كال', 'لل', 'ال'];

function normalizeArabic(s) {
  return String(s || '')
    .normalize('NFKC')
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .toLowerCase();
}

function stem(token) {
  for (const p of PREFIXES) {
    if (token.startsWith(p) && token.length - p.length >= 2) return token.slice(p.length);
  }
  return token;
}

function tokens(s) {
  return normalizeArabic(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

// Text stored in the FTS index: normalized tokens + stemmed forms
function indexText(s) {
  return tokens(s).map((t) => { const st = stem(t); return st !== t ? `${t} ${st}` : t; }).join(' ');
}

// FTS5 MATCH expression from free text (all terms required, prefix match)
function ftsQuery(q) {
  const ts = tokens(q).slice(0, 12);
  if (!ts.length) return null;
  return ts.map((t) => `"${stem(t).replace(/"/g, '')}"*`).join(' AND ');
}

module.exports = { normalizeArabic, indexText, ftsQuery, tokens };
