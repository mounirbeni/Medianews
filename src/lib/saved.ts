'use client';

export interface SavedItem { slug: string; title: string; excerpt: string; cover: number | null; category: string | null; date: string | null }

const KEY = 'mbn_saved';
const EVT = 'mbn-saved-change';

export function readSaved(): SavedItem[] {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; }
}

function write(items: SavedItem[]) {
  localStorage.setItem(KEY, JSON.stringify(items.slice(0, 200)));
  window.dispatchEvent(new Event(EVT));
}

export const isSaved = (slug: string) => readSaved().some((s) => s.slug === slug);

export function toggleSaved(item: SavedItem) {
  const all = readSaved();
  const next = all.some((s) => s.slug === item.slug) ? all.filter((s) => s.slug !== item.slug) : [item, ...all];
  write(next);
  return next.some((s) => s.slug === item.slug);
}

export function removeSaved(slug: string) {
  write(readSaved().filter((s) => s.slug !== slug));
}

export function onSavedChange(fn: () => void) {
  window.addEventListener(EVT, fn);
  window.addEventListener('storage', fn);
  return () => { window.removeEventListener(EVT, fn); window.removeEventListener('storage', fn); };
}
