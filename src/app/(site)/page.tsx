import Link from 'next/link';
import ArticleCard from '@/components/ArticleCard';
import CategoryRail from '@/components/CategoryRail';
import Newsletter from '@/components/Newsletter';
import { byCategory, featured, latest, listCategories, popular } from '@/lib/articles';
import { articleUrl } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const [lead] = await featured(1);
  const exclude = lead ? [lead.id] : [];
  const [top, cats, trending] = await Promise.all([latest(4, 0, exclude), listCategories(), popular(5)]);
  const seen = new Set([...exclude, ...top.map((a) => a.id)]);
  const more = await latest(8, 0, [...seen]);
  const sections = (
    await Promise.all(cats.map(async (c) => ({ c, items: (await byCategory(c.id, 4)) })))
  ).filter((s) => s.items.length >= 2);

  const today = new Date();
  const todayLabel = today.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Casablanca' });

  if (!lead) {
    return (
      <div className="container-x py-24 text-center">
        <h1 className="text-3xl font-extrabold text-white">MBN News is warming up.</h1>
        <p className="mt-3 text-slate-400">The first stories will be published shortly.</p>
      </div>
    );
  }

  return (
    <div className="container-x space-y-14 pt-5 sm:pt-8 lg:space-y-16">
      <div className="space-y-4">
        <h1 className="sr-only">MBN News — technology, AI and digital news</h1>
        <div className="flex items-center justify-between gap-4 text-xs">
          <p className="flex items-center gap-2.5 font-mono uppercase tracking-[0.16em] text-slate-400">
            <span className="live-dot" aria-hidden />
            <span className="text-primary-200">Live</span>
            <span aria-hidden className="text-slate-600">/</span>
            <time dateTime={today.toISOString()}>{todayLabel}</time>
          </p>
          <p className="hidden font-mono uppercase tracking-[0.16em] text-slate-500 sm:block">Tech · AI · Digital</p>
        </div>
        <CategoryRail />
      </div>

      <section aria-labelledby="top-stories" className="grid gap-6 lg:grid-cols-[1.55fr_1fr]">
        <h2 id="top-stories" className="sr-only">Top stories</h2>
        <ArticleCard a={lead} variant="lead" priority />
        <div className="glass-card rounded-3xl px-5 sm:px-6">
          <p className="eyebrow pt-5">Top stories</p>
          {top.map((a) => <ArticleCard key={a.id} a={a} variant="mini" />)}
        </div>
      </section>

      {more.length > 0 && (
        <section aria-labelledby="latest">
          <div className="mb-6 flex items-end justify-between gap-4">
            <div className="space-y-2">
              <span className="section-label">Latest</span>
              <h2 id="latest" className="text-2xl font-bold tracking-[-0.015em] text-white sm:text-3xl">Fresh from the newsroom</h2>
            </div>
          </div>
          <div className="hidden gap-5 sm:grid sm:grid-cols-2 lg:grid-cols-4">
            {more.map((a) => <ArticleCard key={a.id} a={a} />)}
          </div>
          <div className="glass-card rounded-2xl px-4 sm:hidden">
            {more.map((a) => <ArticleCard key={a.id} a={a} variant="mini" />)}
          </div>
        </section>
      )}

      <div className="grid gap-12 lg:grid-cols-[1fr_320px]">
        <div className="space-y-14">
          {sections.map(({ c, items }) => (
            <section key={c.id} aria-labelledby={`sec-${c.slug}`}>
              <div className="mb-5 flex items-end justify-between gap-4 border-b border-white/[0.06] pb-3">
                <h2 id={`sec-${c.slug}`} className="flex items-center gap-3 text-xl font-bold tracking-[-0.015em] text-white sm:text-2xl">
                  <span aria-hidden className="section-bar" />
                  <Link href={`/category/${c.slug}`} className="hover:text-primary-100">{c.name}</Link>
                </h2>
                <Link href={`/category/${c.slug}`} className="group inline-flex items-center gap-1 rounded-full border border-white/[0.08] px-3 py-1 text-xs font-semibold text-primary-200 transition hover:border-primary-500/50 hover:text-white">
                  See all <span aria-hidden className="transition group-hover:translate-x-0.5">→</span>
                </Link>
              </div>
              <div className="grid gap-6 md:grid-cols-[1.05fr_1fr]">
                <ArticleCard a={items[0]} />
                <div className="-my-4">
                  {items.slice(1).map((a) => <ArticleCard key={a.id} a={a} variant="mini" />)}
                </div>
              </div>
            </section>
          ))}
        </div>

        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          <section aria-labelledby="trending" className="glass-card rounded-2xl p-6">
            <h2 id="trending" className="eyebrow mb-5 flex items-center gap-2"><span className="live-dot" aria-hidden /> Most read</h2>
            <ol className="space-y-5">
              {trending.map((a, i) => (
                <li key={a.id} className="flex gap-4">
                  <span className="font-mono text-2xl font-medium leading-none text-primary-500/80 tabular-nums">{String(i + 1).padStart(2, '0')}</span>
                  <Link href={articleUrl(a.slug)} className="text-[15px] font-semibold leading-snug text-white hover:text-primary-100">{a.title}</Link>
                </li>
              ))}
            </ol>
          </section>
          <section className="relative overflow-hidden rounded-2xl border border-primary-500/25 bg-hero-gradient p-6">
            <div aria-hidden className="pointer-events-none absolute -bottom-16 -right-16 h-48 w-48 rounded-full" style={{ background: 'radial-gradient(circle, rgba(124,58,237,0.35) 0%, transparent 70%)' }} />
            <p className="eyebrow">From MBN DEV</p>
            <h2 className="mt-3 text-xl font-bold leading-snug text-white">Need a website or an app that performs?</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">Custom websites, e-commerce stores and web apps — built to elevate your business.</p>
            <a href="https://mbndev.ma" target="_blank" rel="noopener" className="btn-primary mt-5">Visit MBN DEV</a>
          </section>
        </aside>
      </div>

      <Newsletter />
    </div>
  );
}
