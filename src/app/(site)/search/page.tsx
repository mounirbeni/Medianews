import type { Metadata } from 'next';
import ArticleCard from '@/components/ArticleCard';
import { search } from '@/lib/articles';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Search', robots: { index: false } };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const term = String((await searchParams).q || '').trim().slice(0, 100);
  const results = term.length >= 2 ? await search(term) : [];
  return (
    <div className="container-x max-w-[860px] pt-10 sm:pt-14">
      <h1 className="text-4xl font-extrabold tracking-[-0.03em] text-white">Search</h1>
      <form action="/search" role="search" className="mt-6 flex gap-2">
        <label htmlFor="q" className="sr-only">Search stories</label>
        <input id="q" name="q" type="search" defaultValue={term} autoFocus={!term} placeholder="AI, React, cybersecurity…" className="input flex-1 !py-3 !text-base" />
        <button className="btn-primary">Search</button>
      </form>
      {term.length >= 2 && (
        <p className="mt-6 text-sm text-slate-500" role="status">
          {results.length} result{results.length === 1 ? '' : 's'} for <span className="font-semibold text-white">“{term}”</span>
        </p>
      )}
      <div className="mt-2">
        {results.map((a) => <ArticleCard key={a.id} a={a} variant="row" />)}
      </div>
    </div>
  );
}
