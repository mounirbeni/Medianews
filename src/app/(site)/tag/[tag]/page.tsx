import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import ArticleCard from '@/components/ArticleCard';
import { byTag } from '@/lib/articles';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ tag: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tag = decodeURIComponent((await params).tag);
  return { title: `#${tag}`, alternates: { canonical: `/tag/${encodeURIComponent(tag)}` } };
}

export default async function TagPage({ params }: Props) {
  const tag = decodeURIComponent((await params).tag).toLowerCase();
  const items = await byTag(tag);
  if (!items.length) notFound();
  return (
    <div className="container-x pt-10 sm:pt-14">
      <header className="mb-10 space-y-3">
        <span className="section-label">Topic</span>
        <h1 className="text-4xl font-extrabold tracking-[-0.03em] text-white sm:text-5xl">#{tag}</h1>
      </header>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((a) => <ArticleCard key={a.id} a={a} />)}
      </div>
    </div>
  );
}
