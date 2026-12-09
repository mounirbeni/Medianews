import { q1 } from '@/lib/db';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return new Response('Not found', { status: 404 });
  const m = await q1<{ mime: string; data: Buffer | Uint8Array }>(`SELECT mime, data FROM news.media WHERE id = $1`, [id]);
  if (!m) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(m.data), {
    headers: {
      'Content-Type': m.mime,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
