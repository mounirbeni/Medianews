import Link from 'next/link';
import { notFound } from 'next/navigation';
import AdminBar from '../../AdminBar';
import ArticleForm, { type FormArticle } from '../../ArticleForm';
import { requireUser } from '@/lib/auth';
import { q1 } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default async function EditArticle({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const user = await requireUser();
  const id = Number((await params).id);
  const a = Number.isInteger(id) ? await q1<FormArticle>(
    `SELECT a.id, a.slug, a.title, a.excerpt, a.body_md, c.slug AS category_slug, a.cover_id, a.cover_alt, a.author, a.source_name,
     a.source_url, a.tags, a.status, a.featured FROM news.articles a LEFT JOIN news.categories c ON c.id = a.category_id WHERE a.id = $1`, [id]) : null;
  if (!a) notFound();
  return (
    <>
      <AdminBar email={user.email} />
      <div className="container-x py-10">
        <Link href="/admin" className="text-sm text-slate-400 hover:text-white">← All articles</Link>
        <h1 className="mb-8 mt-3 text-3xl font-extrabold tracking-[-0.02em] text-white">Edit article</h1>
        <ArticleForm a={a} saved={!!(await searchParams).saved} />
      </div>
    </>
  );
}
