import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import ArticleCard from '@/components/ArticleCard';
import CategoryRail from '@/components/CategoryRail';
import { byCategory, countByCategory, getCategory } from '@/lib/articles';

export const dynamic = 'force-dynamic';
const PER_PAGE = 12;

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = await getCategory((await params).slug);
  if (!c) return {};
  return { title: c.name, description: c.description, alternates: { canonical: `/category/${c.slug}` } };
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const c = await getCategory((await params).slug);
  if (!c) notFound();
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const [items, total] = await Promise.all([byCategory(c.id, PER_PAGE, (page - 1) * PER_PAGE), countByCategory(c.id)]);
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));

  return (
    <div className="container-x pt-5 sm:pt-8 lg:pt-14">
      <CategoryRail active={c.slug} />
      <header className="mb-10 mt-8 max-w-2xl space-y-3 lg:mt-0">
        <span className="section-label">Section</span>
        <h1 className="text-4xl font-extrabold tracking-[-0.03em] text-white sm:text-5xl">{c.name}</h1>
        <p className="text-lg text-slate-400">{c.description}</p>
        <p className="font-mono text-xs uppercase tracking-[0.16em] text-slate-500">{total} stories</p>
      </header>
      {items.length ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((a, i) =>
            i === 0 && page === 1 ? (
              <div key={a.id} className="sm:col-span-2 lg:col-span-3"><ArticleCard a={a} variant="feature" priority /></div>
            ) : (
              <ArticleCard key={a.id} a={a} priority={i < 4} />
            ),
          )}
        </div>
      ) : (
        <p className="glass-card rounded-2xl p-8 text-slate-400">No stories in this section yet. Check back soon.</p>
      )}
      {pages > 1 && (
        <nav aria-label="Pagination" className="mt-10 flex items-center justify-center gap-3 text-sm">
          {page > 1 && <Link className="btn-ghost" href={`/category/${c.slug}?page=${page - 1}`}>← Newer</Link>}
          <span className="font-mono text-slate-500">{page} / {pages}</span>
          {page < pages && <Link className="btn-ghost" href={`/category/${c.slug}?page=${page + 1}`}>Older →</Link>}
        </nav>
      )}
    </div>
  );
}
