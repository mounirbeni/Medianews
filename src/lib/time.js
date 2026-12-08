'use strict';
// Morocco timezone helpers (Africa/Casablanca, DST/Ramadan aware via ICU)
const TZ = 'Africa/Casablanca';

const fmt = (opts) => new Intl.DateTimeFormat('ar-MA', { timeZone: TZ, numberingSystem: 'latn', ...opts });
const fDateTime = fmt({ day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
const fDate = fmt({ day: 'numeric', month: 'long', year: 'numeric' });
const fLongDate = fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const fTime = fmt({ hour: '2-digit', minute: '2-digit', hour12: false });
const fMonth = fmt({ month: 'long', year: 'numeric' });
const parts = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });

const d = (v) => (v instanceof Date ? v : new Date(v));
const valid = (v) => v && !isNaN(d(v));

function localParts(v) {
  const o = {};
  for (const p of parts.formatToParts(d(v))) o[p.type] = p.value;
  if (o.hour === '24') o.hour = '00';
  return o;
}

// "YYYY-MM-DDTHH:mm" (Morocco local) for datetime-local inputs
function toLocalInput(v) {
  if (!valid(v)) return '';
  const p = localParts(v);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
// Local Morocco calendar date "YYYY-MM-DD"
function localDate(v) { const p = localParts(v); return `${p.year}-${p.month}-${p.day}`; }

function offsetMs(date) {
  const p = localParts(date);
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

// Parse a Morocco-local "YYYY-MM-DDTHH:mm" (or date only) into a UTC ISO string
function fromLocalInput(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?$/.exec(String(s || '').trim());
  if (!m) return null;
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0));
  let t = guess - offsetMs(new Date(guess));
  t = guess - offsetMs(new Date(t));
  return new Date(t).toISOString();
}

// UTC range [start, end) of a Morocco local day/month/year
function localRange(y, m, day) {
  const pad = (n) => String(n).padStart(2, '0');
  let start, end;
  if (day) { start = `${y}-${pad(m)}-${pad(day)}`; const n = new Date(Date.UTC(y, m - 1, day + 1)); end = n.toISOString().slice(0, 10); }
  else if (m) { start = `${y}-${pad(m)}-01`; end = m === 12 ? `${y + 1}-01-01` : `${y}-${pad(m + 1)}-01`; }
  else { start = `${y}-01-01`; end = `${y + 1}-01-01`; }
  return [fromLocalInput(start), fromLocalInput(end)];
}

module.exports = {
  TZ,
  dateTime: (v) => (valid(v) ? fDateTime.format(d(v)) : ''),
  date: (v) => (valid(v) ? fDate.format(d(v)) : ''),
  longDate: (v) => (valid(v) ? fLongDate.format(d(v)) : ''),
  time: (v) => (valid(v) ? fTime.format(d(v)) : ''),
  month: (v) => (valid(v) ? fMonth.format(d(v)) : ''),
  monthName: (m) => fmt({ month: 'long' }).format(new Date(Date.UTC(2024, m - 1, 15))),
  toLocalInput, fromLocalInput, localDate, localRange, localParts,
  iso: (v) => (valid(v) ? d(v).toISOString() : ''),
};
