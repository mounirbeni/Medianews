import Link from 'next/link';
import AdminBar from './AdminBar';
import { requireUser } from '@/lib/auth';
import { q, q1 } from '@/lib/db';
import { articleUrl, fmtDate } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const user = await requireUser();
  const { deleted } = await searchParams;
  const [rows, stats] = await Promise.all([
    q<{ id: number; slug: string; title: string; status: string; featured: boolean; views: number; published_at: string | null; updated_at: string; category_name: string | null }>(
      `SELECT a.id, a.slug, a.title, a.status, a.featured, a.views, a.published_at, a.updated_at, c.name AS category_name
       FROM news.articles a LEFT JOIN news.categories c ON c.id = a.category_id ORDER BY a.updated_at DESC LIMIT 200`),
    q1<{ published: string; drafts: string; subs: string; views: string }>(
      `SELECT (SELECT count(*) FROM news.articles WHERE status='published')::text published,
              (SELECT count(*) FROM news.articles WHERE status='draft')::text drafts,
              (SELECT count(*) FROM news.subscribers)::text subs,
              (SELECT coalesce(sum(views),0) FROM news.articles)::text views`),
  ]);
  const cards = [
    ['Published', stats?.published], ['Drafts', stats?.drafts], ['Total views', stats?.views], ['Subscribers', stats?.subs],
  ];
  return (
    <>
      <AdminBar email={user.email} />
      <div className="container-x py-10">
        <div className="mb-8 flex items-center justify-between gap-4">
          <h1 className="text-3xl font-extrabold tracking-[-0.02em] text-white">Articles</h1>
          <Link href="/admin/new" className="btn-primary">+ New article</Link>
        </div>
        {deleted && <p role="status" className="mb-6 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">Article deleted.</p>}
        <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-4">
          {cards.map(([k, v]) => (
            <div key={k} className="glass-card rounded-2xl p-5">
              <p className="text-xs uppercase tracking-[0.1em] text-slate-500">{k}</p>
              <p className="mt-1 text-3xl font-extrabold tabular-nums text-white">{v}</p>
            </div>
          ))}
        </div>
        <div className="glass-card overflow-x-auto rounded-2xl">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-white/[0.06] text-left text-xs uppercase tracking-[0.08em] text-slate-500">
              <tr><th className="p-4">Title</th><th className="p-4">Section</th><th className="p-4">Status</th><th className="p-4">Published</th><th className="p-4 text-right">Views</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-white/[0.04] last:border-0 hover:bg-white/[0.02]">
                  <td className="p-4">
                    <Link href={`/admin/edit/${r.id}`} className="font-semibold text-white hover:text-primary-100">{r.title}</Link>
                    {r.featured && <span className="chip ml-2">Featured</span>}
                    {r.status === 'published' && <Link href={articleUrl(r.slug)} target="_blank" className="ml-2 text-xs text-slate-500 hover:text-white">View ↗</Link>}
                  </td>
                  <td className="p-4 text-slate-400">{r.category_name ?? '—'}</td>
                  <td className="p-4"><span className={r.status === 'published' ? 'text-emerald-400' : 'text-amber-400'}>{r.status}</span></td>
                  <td className="p-4 text-slate-400">{fmtDate(r.published_at)}</td>
                  <td className="p-4 text-right tabular-nums text-slate-300">{r.views}</td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={5} className="p-8 text-center text-slate-500">No articles yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
