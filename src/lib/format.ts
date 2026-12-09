export const SITE_NAME = 'MBN News';
export const SITE_TAGLINE = 'Technology, AI and the digital world — clearly explained.';
export const SITE_URL = (process.env.SITE_URL || 'https://mbnnews.vercel.app').replace(/\/$/, '');

export function slugify(s: string) {
  const base = s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const cut = base.length > 72 ? base.slice(0, 72).replace(/-[^-]*$/, '') : base;
  return cut || 'article';
}

export function fmtDate(d: string | Date | null) {
  if (!d) return '';
  return new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function timeAgo(d: string | Date | null) {
  if (!d) return '';
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
  return fmtDate(d);
}

export const coverUrl = (id: number | null) => (id ? `/media/${id}` : null);
export const articleUrl = (slug: string) => `/news/${slug}`;
