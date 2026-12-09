'use strict';
// Web Push notifications for breaking news (VAPID keys come from the environment)
const { q } = require('../db');
const config = require('../config');

const enabled = () => Boolean(config.vapid.publicKey && config.vapid.privateKey);
// web-push is an ES module: load it lazily, only when a notification is actually sent
let wp;
async function client() {
  if (!wp) {
    const m = await import('web-push');
    wp = m.default || m;
    wp.setVapidDetails(config.vapid.subject, config.vapid.publicKey, config.vapid.privateKey);
  }
  return wp;
}

function validSub(s) {
  return s && typeof s.endpoint === 'string' && /^https:\/\//.test(s.endpoint) && s.endpoint.length <= 1000
    && s.keys && typeof s.keys.p256dh === 'string' && typeof s.keys.auth === 'string'
    && s.keys.p256dh.length <= 200 && s.keys.auth.length <= 100;
}

async function subscribe(s) {
  await q.run(`INSERT INTO push_subscriptions(endpoint, p256dh, auth) VALUES (?,?,?)
    ON CONFLICT (endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, last_error = NULL`, s.endpoint, s.keys.p256dh, s.keys.auth);
}
const unsubscribe = (endpoint) => q.run('DELETE FROM push_subscriptions WHERE endpoint = ?', String(endpoint || ''));

// Sends to every subscriber; expired subscriptions (404/410) are removed. Returns counts.
async function broadcast(payload) {
  if (!enabled()) return { sent: 0, failed: 0, disabled: true };
  const subs = await q.all('SELECT id, endpoint, p256dh, auth FROM push_subscriptions');
  if (!subs.length) return { sent: 0, failed: 0 };
  const webpush = await client();
  const body = JSON.stringify(payload);
  let sent = 0; let failed = 0;
  for (let i = 0; i < subs.length; i += 50) {
    const batch = subs.slice(i, i + 50);
    const results = await Promise.allSettled(batch.map((s) => webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, { TTL: 3600, urgency: 'high' })));
    for (let j = 0; j < results.length; j++) {
      const r = results[j];
      if (r.status === 'fulfilled') { sent++; continue; }
      failed++;
      const code = r.reason && r.reason.statusCode;
      if (code === 404 || code === 410) await q.run('DELETE FROM push_subscriptions WHERE id = ?', batch[j].id);
      else await q.run('UPDATE push_subscriptions SET last_error = ? WHERE id = ?', String(code || r.reason?.message || 'error').slice(0, 200), batch[j].id);
    }
  }
  return { sent, failed };
}

module.exports = { enabled, validSub, subscribe, unsubscribe, broadcast };
