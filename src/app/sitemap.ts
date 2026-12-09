import type { MetadataRoute } from 'next';
import { allPublishedForSitemap } from '@/lib/articles';
import { CATEGORIES } from '@/lib/categories';
import { SITE_URL, articleUrl } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const items = await allPublishedForSitemap();
  return [
    { url: SITE_URL, changeFrequency: 'hourly', priority: 1 },
    ...CATEGORIES.map((c) => ({ url: `${SITE_URL}/category/${c.slug}`, changeFrequency: 'daily' as const, priority: 0.7 })),
    { url: `${SITE_URL}/about`, changeFrequency: 'monthly', priority: 0.3 },
    ...items.map((a) => ({ url: SITE_URL + articleUrl(a.slug), lastModified: new Date(a.updated_at), priority: 0.8 })),
  ];
}
