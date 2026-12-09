import type { Metadata } from 'next';
import Link from 'next/link';
import InstallCard from '@/components/InstallCard';
import { q } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Sections', alternates: { canonical: '/sections' } };

const ICONS: Record<string, string> = {
  ai: 'M12 3v3M12 18v3M3 12h3M18 12h3M7 7h10v10H7zM10 10h4v4h-4z',
  web: 'M3 5h18v14H3zM3 9h18M8 13l-2 2 2 2M16 13l2 2-2 2',
  apps: 'M7 2h10a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM11 18h2',
  digital: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  security: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  startups: 'M5 19c2-6 6-11 14-14-1 8-6 12-12 14zM9 15l-3 3',
};

export default async function Sections() {
  const cats = await q<{ slug: string; name: string; description: string; n: string }>(
    `SELECT c.slug, c.name, c.description, count(a.id)::text n FROM news.categories c
     LEFT JOIN news.articles a ON a.category_id = c.id AND a.status = 'published' AND a.published_at <= now()
     GROUP BY c.id ORDER BY c.sort`);
  return (
    <div className="container-x max-w-[860px] pt-6 sm:pt-12">
      <h1 className="text-3xl font-extrabold tracking-[-0.03em] text-white sm:text-4xl">Sections</h1>
      <ul className="mt-6 grid gap-3 sm:grid-cols-2">
        {cats.map((c) => (
          <li key={c.slug}>
            <Link href={`/category/${c.slug}`} className="glass-card card-hover flex items-start gap-4 rounded-2xl p-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-primary-500/25 bg-primary-500/10 text-primary-200">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={ICONS[c.slug]} /></svg>
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-2 font-bold text-white">{c.name}<span className="font-mono text-xs font-medium text-slate-500">{c.n}</span></span>
                <span className="mt-0.5 block text-sm leading-snug text-slate-400">{c.description}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <InstallCard />

      <ul className="mt-8 divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/[0.06] text-[15px]">
        {[['/about', 'About & editorial standards'], ['/#newsletter', 'Newsletter'], ['/feed.xml', 'RSS feed'], ['https://mbndev.ma', 'Need a website or app? MBN DEV']].map(([href, label]) => (
          <li key={href}>
            <a href={href} className="flex items-center justify-between bg-surface/60 px-4 py-3.5 text-slate-200 hover:text-white">
              {label}<span aria-hidden className="text-slate-500">›</span>
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-center text-xs text-slate-500">© {new Date().getFullYear()} MBN News · A publication by MBN DEV</p>
    </div>
  );
}
