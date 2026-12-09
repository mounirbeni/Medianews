import Link from 'next/link';
import AdminBar from '../AdminBar';
import ArticleForm from '../ArticleForm';
import { requireUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function NewArticle() {
  const user = await requireUser();
  return (
    <>
      <AdminBar email={user.email} />
      <div className="container-x py-10">
        <Link href="/admin" className="text-sm text-slate-400 hover:text-white">← All articles</Link>
        <h1 className="mb-8 mt-3 text-3xl font-extrabold tracking-[-0.02em] text-white">New article</h1>
        <ArticleForm a={{}} />
      </div>
    </>
  );
}
