'use client';

/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { onSavedChange, readSaved, removeSaved, type SavedItem } from '@/lib/saved';
import { articleUrl, coverUrl, fmtDate } from '@/lib/format';

export default function SavedList() {
  const [items, setItems] = useState<SavedItem[] | null>(null);
  useEffect(() => {
    const sync = () => setItems(readSaved());
    sync();
    return onSavedChange(sync);
  }, []);

  if (items === null) return null;
  if (!items.length) {
    return (
      <div className="glass-card mt-8 rounded-2xl p-8 text-center">
        <svg className="mx-auto text-primary-300" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden><path d="M6 3h12v18l-6-4-6 4z" /></svg>
        <p className="mt-3 font-semibold text-white">Nothing saved yet</p>
        <p className="mt-1 text-sm text-slate-400">Tap <span className="font-semibold text-white">Save</span> on any story to read it later.</p>
        <Link href="/" className="btn-primary mt-5">Browse stories</Link>
      </div>
    );
  }
  return (
    <ul className="mt-6">
      {items.map((s) => (
        <li key={s.slug} className="flex gap-4 border-b border-white/[0.06] py-4 last:border-0">
          <Link href={articleUrl(s.slug)} className="min-w-0 flex-1">
            {s.category && <span className="text-xs font-semibold uppercase tracking-[0.08em] text-primary-200">{s.category}</span>}
            <span className="mt-1 block font-bold leading-snug text-white">{s.title}</span>
            {s.date && <span className="mt-1 block text-xs text-slate-500">{fmtDate(s.date)}</span>}
          </Link>
          <div className="flex shrink-0 flex-col items-end gap-2">
            {s.cover && <img src={coverUrl(s.cover)!} alt="" className="h-16 w-24 rounded-lg object-cover" loading="lazy" />}
            <button type="button" onClick={() => removeSaved(s.slug)} className="text-xs font-semibold text-slate-500 hover:text-rose-300">Remove</button>
          </div>
        </li>
      ))}
    </ul>
  );
}
