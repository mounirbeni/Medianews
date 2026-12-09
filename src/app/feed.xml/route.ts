import { latest } from '@/lib/articles';
import { SITE_NAME, SITE_TAGLINE, SITE_URL, articleUrl } from '@/lib/format';

export const dynamic = 'force-dynamic';

const esc = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!);

export async function GET() {
  const items = await latest(30);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>${esc(SITE_NAME)}</title>
<link>${SITE_URL}</link>
<description>${esc(SITE_TAGLINE)}</description>
<language>en</language>
<atom:link href="${SITE_URL}/feed.xml" rel="self" type="application/rss+xml"/>
${items.map((a) => `<item>
<title>${esc(a.title)}</title>
<link>${SITE_URL}${articleUrl(a.slug)}</link>
<guid isPermaLink="true">${SITE_URL}${articleUrl(a.slug)}</guid>
<pubDate>${new Date(a.published_at!).toUTCString()}</pubDate>
${a.category_name ? `<category>${esc(a.category_name)}</category>` : ''}
<description>${esc(a.excerpt)}</description>
</item>`).join('\n')}
</channel>
</rss>`;
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, s-maxage=300' } });
}
