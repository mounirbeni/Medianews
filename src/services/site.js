'use strict';
const { pub, showDemo } = require('../lib/ctx');
const { q } = require('../db');
const articles = require('./articles');
const { nowIso } = require('../lib/util');
const { memo } = require('../lib/cache');

const DEFAULT_SETTINGS = {
  site_tagline: 'جريدة إلكترونية مغربية مستقلة',
  site_description: 'MBNNEWS — أخبار المغرب والجهات والعالم: سياسة، اقتصاد، مجتمع، رياضة، ثقافة، علوم، بيئة ورأي.',
  contact_email: '',
  contact_phone: '',
  address: 'الرباط، المغرب',
  social_facebook: '', social_x: '', social_youtube: '', social_instagram: '',
  footer_note: 'جميع الحقوق محفوظة',
  newsletter_enabled: '1',
  cookie_banner: '1',
  newsletter_frequency: '',
  home_lead_mode: 'auto',
};

const settings = () => memo('settings', 60, loadSettings);
async function loadSettings() {
  const s = { ...DEFAULT_SETTINGS };
  for (const r of await q.all('SELECT key, value FROM settings')) s[r.key] = r.value;
  return s;
}
const setSetting = (k, v) => q.run('INSERT INTO settings(key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', k, v);

async function sectionsTree({ menuOnly = false } = {}) {
  const all = (await memo('sections', 60, () => q.all('SELECT * FROM sections WHERE active = 1 ORDER BY position, id'))).map((x) => ({ ...x }));
  const top = all.filter((s) => !s.parent_id && (!menuOnly || s.in_menu));
  for (const t of top) t.children = all.filter((s) => s.parent_id === t.id);
  return top;
}

const activeBreaking = () => memo('breaking', 15, loadBreaking);
async function loadBreaking() {
  const now = nowIso();
  return await q.all(`SELECT * FROM breaking_news WHERE active = 1 AND (starts_at IS NULL OR starts_at <= ?) AND (ends_at IS NULL OR ends_at > ?)
    ORDER BY created_at DESC LIMIT 5`, now, now);
}

const menu = (name) => memo(`menu:${name}`, 60, () => q.all('SELECT * FROM menu_items WHERE menu = ? ORDER BY position, id', name));
const footerPages = () => memo('footerPages', 60, () => q.all('SELECT slug, title FROM pages WHERE in_footer = 1 ORDER BY position, id'));
const hasContent = () => memo('hasContent', 30, () => q.get(`SELECT 1 FROM articles a WHERE ${pub()} LIMIT 1`).then(Boolean));
const hasDemo = () => memo('hasDemo', 60, () => q.get('SELECT 1 FROM articles WHERE is_demo = 1 LIMIT 1').then(Boolean));

async function blockItems(block, used) {
  const manual = (await q.all(`${articles.CARD_SELECT} JOIN home_block_items hi ON hi.article_id = a.id
    WHERE hi.block_id = ? AND ${pub()} ORDER BY hi.position LIMIT ?`, block.id, block.item_limit)).map(articles.card);
  block.manual = manual.length;
  if (manual.length >= block.item_limit || block.kind === 'hero' && manual.length) return manual;
  const f = { exclude: [...used, ...manual.map((m) => m.id)] };
  if (block.kind === 'minute') f.types = ['brief'];
  if (block.kind === 'explain') f.types = ['explainer'];
  if (block.kind === 'media') f.types = articles.MEDIA_TYPES;
  if (block.kind === 'type' && block.content_type) f.types = block.content_type.split(',');
  if (block.kind === 'section') { if (!block.section_id) return manual; f.sectionId = block.section_id; }
  return [...manual, ...await articles.latest(block.item_limit - manual.length, f)];
}

// Homepage: ordered blocks controlled by editors
async function homepage(leadMode = 'auto') {
  const blocks = await q.all(`SELECT b.*, s.name AS section_name, s.slug AS section_slug FROM home_blocks b
    LEFT JOIN sections s ON s.id = b.section_id WHERE b.active = 1 ORDER BY b.position, b.id`);
  const used = [];
  for (const b of blocks) {
    if (b.kind === 'regions') {
      b.regions = await q.all('SELECT * FROM regions ORDER BY position, id');
      b.items = (await q.all(`${articles.CARD_SELECT} WHERE ${pub()} AND (a.id IN (SELECT article_id FROM article_regions) OR a.id IN (SELECT article_id FROM article_cities))
        ORDER BY a.published_at DESC LIMIT ?`, b.item_limit)).map(articles.card);
      continue;
    }
    if (b.kind === 'dossiers') {
      b.dossiers = await q.all(`SELECT d.*, m.filename AS img_file, m.variants AS img_variants, m.alt AS img_alt FROM dossiers d LEFT JOIN media m ON m.id = d.image_id
        WHERE d.published = 1 AND d.on_home = 1${showDemo() ? '' : ' AND d.is_demo = 0'} ORDER BY d.status = 'open' DESC, d.position, d.updated_at DESC LIMIT ?`, b.item_limit);
      continue;
    }
    b.items = await blockItems(b, b.kind === 'latest' ? [] : used);
    if (b.kind === 'hero') {
      // One lead story: the editor's pick, else (mode "auto") the latest story with an image
      const lead = b.manual ? b.items[0] : leadMode === 'latest' ? null : (b.items.find((i) => i.image) || b.items[0]);
      b.items = lead ? [lead] : [];
    }
    if (b.kind !== 'latest') used.push(...b.items.map((i) => i.id));
  }
  return blocks;
}

module.exports = { hasContent, hasDemo, settings, setSetting, sectionsTree, activeBreaking, menu, footerPages, homepage, DEFAULT_SETTINGS };
