/* eslint-disable @next/next/no-img-element */
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { after } from 'next/server';
import ArticleCard from '@/components/ArticleCard';
import Cover from '@/components/Cover';
import SaveButton from '@/components/SaveButton';
import ShareBar from '@/components/ShareBar';
import ReadingProgress from '@/components/ReadingProgress';
import { bumpViews, getPublished, related } from '@/lib/articles';
import { SITE_NAME, SITE_URL, articleUrl, coverUrl, fmtDate } from '@/lib/format';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = await getPublished((await params).slug);
  if (!a) return { title: 'Not found' };
  const img = coverUrl(a.cover_id);
  return {
    title: a.title,
    description: a.excerpt,
    alternates: { canonical: articleUrl(a.slug) },
    openGraph: {
      type: 'article', title: a.title, description: a.excerpt, url: articleUrl(a.slug),
      publishedTime: a.published_at ?? undefined, modifiedTime: a.updated_at, section: a.category_name ?? undefined,
      tags: a.tags, images: img ? [{ url: img, width: 1600, height: 900, alt: a.cover_alt || a.title }] : undefined,
    },
    twitter: { card: 'summary_large_image', title: a.title, description: a.excerpt, images: img ? [img] : undefined },
  };
}

export default async function ArticlePage({ params }: Props) {
  const a = await getPublished((await params).slug);
  if (!a) notFound();
  after(() => bumpViews(a.id).catch(() => {}));
  const rel = await related(a, 3);
  const url = SITE_URL + articleUrl(a.slug);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: a.title,
    description: a.excerpt,
    datePublished: a.published_at,
    dateModified: a.updated_at,
    image: a.cover_id ? [SITE_URL + coverUrl(a.cover_id)] : undefined,
    author: { '@type': 'Organization', name: a.author },
    publisher: { '@type': 'Organization', name: SITE_NAME, logo: { '@type': 'ImageObject', url: SITE_URL + '/brand-icon.webp' } },
    mainEntityOfPage: url,
    articleSection: a.category_name,
    keywords: a.tags.join(', '),
  };

  return (
    <article className="pt-8 sm:pt-12">
      <ReadingProgress />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <header className="container-x max-w-[860px] space-y-5">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm text-slate-500">
          <Link href="/" className="hover:text-white">Home</Link>
          {a.category_slug && <><span aria-hidden>/</span><Link href={`/category/${a.category_slug}`} className="font-semibold text-primary-200 hover:text-white">{a.category_name}</Link></>}
        </nav>
        <h1 className="text-[2rem] font-extrabold leading-[1.08] tracking-[-0.03em] text-white sm:text-5xl">{a.title}</h1>
        <p className="text-lg leading-relaxed text-slate-400 sm:text-xl">{a.excerpt}</p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-y border-white/[0.06] py-4 text-sm text-slate-400">
          <img src="/brand-icon.webp" alt="" width={28} height={28} className="h-7 w-7" />
          <span className="font-semibold text-white">{a.author}</span>
          <span aria-hidden className="text-slate-600">·</span>
          <time dateTime={a.published_at ?? undefined}>{fmtDate(a.published_at)}</time>
          <span aria-hidden className="text-slate-600">·</span>
          <span>{a.reading_min} min read</span>
          <div className="flex w-full items-center justify-between gap-2 sm:ml-auto sm:w-auto sm:justify-end">
            <SaveButton item={{ slug: a.slug, title: a.title, excerpt: a.excerpt, cover: a.cover_id, category: a.category_name, date: a.published_at }} />
            <ShareBar url={url} title={a.title} />
          </div>
        </div>
      </header>

      {a.cover_id && (
        <figure className="container-x mt-8 max-w-[1040px]">
          <Cover id={a.cover_id} alt={a.cover_alt || a.title} className="aspect-[16/9] w-full rounded-3xl border border-white/[0.06]" priority />
          {a.cover_alt && <figcaption className="mt-3 text-center text-xs text-slate-500">{a.cover_alt}</figcaption>}
        </figure>
      )}

      <div className="container-x mt-10 max-w-[720px]">
        <div className="prose-news" dangerouslySetInnerHTML={{ __html: a.body_html }} />

        {a.source_url && (
          <aside className="glass-card mt-10 rounded-2xl p-5 text-sm">
            <p className="eyebrow mb-2">Source</p>
            <p className="text-slate-300">
              Reported by MBN News based on{' '}
              <a href={a.source_url} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary-200 underline underline-offset-4 hover:text-white">
                {a.source_name || new URL(a.source_url).hostname}
              </a>.
            </p>
          </aside>
        )}

        {a.tags.length > 0 && (
          <ul className="mt-8 flex flex-wrap gap-2" aria-label="Tags">
            {a.tags.map((t) => (
              <li key={t}><Link href={`/tag/${encodeURIComponent(t)}`} className="chip hover:border-primary-400/60 hover:text-white">#{t}</Link></li>
            ))}
          </ul>
        )}
      </div>

      {rel.length > 0 && (
        <section aria-labelledby="related" className="container-x mt-20">
          <div className="mb-6 space-y-2">
            <span className="section-label">Keep reading</span>
            <h2 id="related" className="text-2xl font-bold tracking-[-0.015em] text-white">Related stories</h2>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {rel.map((r) => <ArticleCard key={r.id} a={r} />)}
          </div>
        </section>
      )}
    </article>
  );
}
