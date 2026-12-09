'use client';

/* eslint-disable @next/next/no-img-element */
import { useActionState, useState } from 'react';
import { CATEGORIES } from '@/lib/categories';
import { remove, save } from './actions';

export interface FormArticle {
  id?: number; slug?: string; title?: string; excerpt?: string; body_md?: string; category_slug?: string | null;
  cover_id?: number | null; cover_alt?: string; author?: string; source_name?: string; source_url?: string;
  tags?: string[]; status?: string; featured?: boolean;
}

export default function ArticleForm({ a, saved }: { a: FormArticle; saved?: boolean }) {
  const [state, action, pending] = useActionState(save, { error: '' });
  const [preview, setPreview] = useState<string | null>(a.cover_id ? `/media/${a.cover_id}` : null);
  const label = 'mb-1.5 block text-sm font-medium text-slate-300';

  return (
    <form action={action} className="grid gap-8 lg:grid-cols-[1fr_340px]">
      {a.id && <input type="hidden" name="id" value={a.id} />}
      <div className="space-y-5">
        {saved && !state.error && <p role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">Saved.</p>}
        {state.error && <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">{state.error}</p>}
        <div>
          <label htmlFor="title" className={label}>Headline</label>
          <input id="title" name="title" required defaultValue={a.title} className="input !text-lg !font-semibold" maxLength={160} />
        </div>
        <div>
          <label htmlFor="excerpt" className={label}>Summary <span className="text-slate-500">(shown on cards and search results)</span></label>
          <textarea id="excerpt" name="excerpt" required defaultValue={a.excerpt} rows={3} maxLength={320} className="input" />
        </div>
        <div>
          <label htmlFor="body_md" className={label}>Body <span className="text-slate-500">(Markdown: ## heading, **bold**, [link](https://…), - list)</span></label>
          <textarea id="body_md" name="body_md" defaultValue={a.body_md} rows={22} className="input font-mono !text-[13.5px] leading-relaxed" />
        </div>
      </div>

      <aside className="space-y-5">
        <div className="glass-card space-y-4 rounded-2xl p-5">
          <div>
            <label htmlFor="status" className={label}>Status</label>
            <select id="status" name="status" defaultValue={a.status || 'draft'} className="input">
              <option value="draft">Draft</option>
              <option value="published">Published</option>
            </select>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-300">
            <input type="checkbox" name="featured" defaultChecked={a.featured} className="h-4 w-4 accent-primary-500" /> Feature on home page
          </label>
          <button disabled={pending} className="btn-primary w-full disabled:opacity-60">{pending ? 'Saving…' : 'Save'}</button>
          {a.slug && a.status === 'published' && <a href={`/news/${a.slug}`} target="_blank" className="btn-ghost w-full">View live ↗</a>}
        </div>

        <div className="glass-card space-y-4 rounded-2xl p-5">
          <div>
            <label htmlFor="category" className={label}>Section</label>
            <select id="category" name="category" defaultValue={a.category_slug || 'ai'} className="input">
              {CATEGORIES.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="tags" className={label}>Tags <span className="text-slate-500">(comma separated)</span></label>
            <input id="tags" name="tags" defaultValue={a.tags?.join(', ')} className="input" />
          </div>
          <div>
            <label htmlFor="author" className={label}>Byline</label>
            <input id="author" name="author" defaultValue={a.author || 'MBN News Desk'} className="input" />
          </div>
          <div>
            <label htmlFor="slug" className={label}>URL slug</label>
            <input id="slug" name="slug" defaultValue={a.slug} placeholder="auto from headline" className="input font-mono !text-xs" />
          </div>
        </div>

        <div className="glass-card space-y-4 rounded-2xl p-5">
          <div>
            <label htmlFor="cover" className={label}>Cover image <span className="text-slate-500">(max 4 MB, stored in Neon)</span></label>
            {preview && <img src={preview} alt="" className="mb-3 aspect-[16/9] w-full rounded-xl border border-white/10 object-cover" />}
            <input id="cover" name="cover" type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" className="block w-full text-sm text-slate-400 file:mr-3 file:rounded-lg file:border-0 file:bg-primary-600 file:px-3 file:py-1.5 file:text-white"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) setPreview(URL.createObjectURL(f)); }} />
            {a.cover_id && <label className="mt-2 flex items-center gap-2 text-xs text-slate-400"><input type="checkbox" name="remove_cover" className="accent-primary-500" /> Remove current cover</label>}
          </div>
          <div>
            <label htmlFor="cover_alt" className={label}>Image description / credit</label>
            <input id="cover_alt" name="cover_alt" defaultValue={a.cover_alt} className="input" />
          </div>
        </div>

        <div className="glass-card space-y-4 rounded-2xl p-5">
          <div>
            <label htmlFor="source_name" className={label}>Source name</label>
            <input id="source_name" name="source_name" defaultValue={a.source_name} placeholder="e.g. Reuters" className="input" />
          </div>
          <div>
            <label htmlFor="source_url" className={label}>Source URL</label>
            <input id="source_url" name="source_url" type="url" defaultValue={a.source_url} placeholder="https://…" className="input" />
          </div>
        </div>

        {a.id && (
          <button
            formAction={remove}
            formNoValidate
            onClick={(e) => { if (!confirm('Delete this article permanently?')) e.preventDefault(); }}
            className="w-full rounded-xl border border-rose-500/30 px-4 py-2.5 text-sm font-semibold text-rose-300 hover:bg-rose-500/10"
          >
            Delete article
          </button>
        )}
      </aside>
    </form>
  );
}
