'use strict';
// Small in-process TTL cache for data shown on every page (settings, menus, breaking news).
// Cleared on any staff write; other serverless instances converge within the TTL.
const { showDemo } = require('./ctx');
const store = new Map();

async function memo(key, ttlSec, fn) {
  if (showDemo()) key += '|demo';
  const hit = store.get(key);
  if (hit && hit.exp > Date.now()) return hit.val;
  const val = await fn();
  store.set(key, { val, exp: Date.now() + ttlSec * 1000 });
  return val;
}

const clear = () => store.clear();

module.exports = { memo, clear };
