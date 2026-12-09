import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { q1 } from '@/lib/db';
import { saveImage, upsertArticle, type ArticleInput } from '@/lib/editor';

/** JSON publishing endpoint for the newsroom (requires an editor session cookie). */
export async function POST(req: Request) {
  if (!(await currentUser())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  let body: ArticleInput & { cover_base64?: string; cover_mime?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  try {
    if (!body.id && body.source_url) {
      const dup = await q1<{ id: number; slug: string }>(`SELECT id, slug FROM news.articles WHERE source_url = $1 AND title = $2`, [body.source_url, body.title]);
      if (dup) return NextResponse.json({ ...dup, duplicate: true });
    }
    let coverId: number | undefined;
    if (body.cover_base64 && body.cover_mime) coverId = await saveImage(Buffer.from(body.cover_base64, 'base64'), body.cover_mime);
    const saved = await upsertArticle(body, coverId);
    return NextResponse.json(saved, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Failed' }, { status: 422 });
  }
}
