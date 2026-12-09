'use strict';
// Per-request context. Demo content (is_demo = 1) is hidden from readers everywhere;
// it shows only inside the newsroom (/admin) and in the staff-only demo view.
const { AsyncLocalStorage } = require('node:async_hooks');

const als = new AsyncLocalStorage();
const run = (store, fn) => als.run(store, fn);
const showDemo = () => Boolean(als.getStore()?.showDemo);
// SQL condition: article visible to the current reader
const pub = (alias = 'a') => (showDemo() ? `${alias}.status = 'published'` : `${alias}.status = 'published' AND ${alias}.is_demo = 0`);
// Feeds, sitemaps and notifications never include demo content
const pubStrict = (alias = 'a') => `${alias}.status = 'published' AND ${alias}.is_demo = 0`;

module.exports = { run, showDemo, pub, pubStrict };
