'use strict';
const config = require('../config');
const articles = require('./articles');
const cdn = require('../lib/cdn');
const cache = require('../lib/cache');

async function tick() {
  try {
    const n = await articles.runScheduler();
    if (n) { console.log(`[scheduler] published ${n} scheduled item(s)`); cache.clear(); await cdn.purge(); }
    return n;
  } catch (e) { console.error('[scheduler]', e); return 0; }
}

// Long-running server: periodic timer
let timer = null;
function start() {
  tick();
  timer = setInterval(tick, config.schedulerIntervalSec * 1000);
  timer.unref();
}
const stop = () => timer && clearInterval(timer);

// Serverless: run at most every N seconds, triggered by incoming requests (plus Vercel Cron)
let last = 0;
let running = null;
function lazy(req, res, next) {
  const now = Date.now();
  if (!running && now - last > config.schedulerIntervalSec * 1000) {
    last = now;
    running = tick().finally(() => { running = null; });
  }
  if (running) return running.then(() => next(), () => next());
  next();
}

module.exports = { start, stop, tick, lazy };
