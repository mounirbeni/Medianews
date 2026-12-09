'use strict';
// express-rate-limit store backed by Postgres, so limits hold across serverless instances
const { q } = require('../db');

class PgStore {
  constructor(prefix) { this.prefix = prefix; this.localKeys = false; }
  init(options) { this.windowMs = options.windowMs; }
  async increment(key) {
    const k = `${this.prefix}:${key}`;
    const now = Date.now();
    const reset = now + this.windowMs;
    const row = await q.get(`INSERT INTO rate_limits(key, hits, reset_at) VALUES (?, 1, ?)
      ON CONFLICT (key) DO UPDATE SET
        hits = CASE WHEN rate_limits.reset_at <= ? THEN 1 ELSE rate_limits.hits + 1 END,
        reset_at = CASE WHEN rate_limits.reset_at <= ? THEN EXCLUDED.reset_at ELSE rate_limits.reset_at END
      RETURNING hits, reset_at`, k, reset, now, now);
    if (Math.random() < 0.02) q.run('DELETE FROM rate_limits WHERE reset_at < ?', now).catch(() => {});
    return { totalHits: Number(row.hits), resetTime: new Date(Number(row.reset_at)) };
  }
  async decrement(key) { await q.run('UPDATE rate_limits SET hits = GREATEST(hits - 1, 0) WHERE key = ?', `${this.prefix}:${key}`); }
  async resetKey(key) { await q.run('DELETE FROM rate_limits WHERE key = ?', `${this.prefix}:${key}`); }
}

module.exports = { PgStore };
