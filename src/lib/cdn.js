'use strict';
// Vercel CDN cache control: every anonymous public page is tagged, and any editorial
// change (publish, edit, unpublish, schedule run, settings...) deletes that tag so the
// next visitor gets a fresh page instead of a stale copy. Outside Vercel these are no-ops.
const { addCacheTag, dangerouslyDeleteByTag } = require('@vercel/functions');

const TAG = 'mbn-public';

function tag() {
  try { Promise.resolve(addCacheTag(TAG)).catch(() => {}); } catch { /* not on Vercel */ }
}

async function purge() {
  try { await dangerouslyDeleteByTag(TAG); } catch (e) { console.error('[cdn] purge failed', e.message); }
}

// Holds the response of a successful staff write until the CDN copy is gone
function purgeAfterWrite(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  const end = res.end;
  res.end = function (...args) {
    if (res.statusCode >= 400) return end.apply(res, args);
    purge().finally(() => end.apply(res, args));
    return res;
  };
  next();
}

module.exports = { TAG, tag, purge, purgeAfterWrite };
