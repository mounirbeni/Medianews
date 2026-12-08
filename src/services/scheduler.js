'use strict';
const config = require('../config');
const articles = require('./articles');

let timer = null;
function start() {
  const tick = () => {
    try { const n = articles.runScheduler(); if (n) console.log(`[scheduler] published ${n} scheduled item(s)`); }
    catch (e) { console.error('[scheduler]', e); }
  };
  tick();
  timer = setInterval(tick, config.schedulerIntervalSec * 1000);
  timer.unref();
}
const stop = () => timer && clearInterval(timer);
module.exports = { start, stop };
