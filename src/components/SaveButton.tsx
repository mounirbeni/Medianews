'use client';

import { useEffect, useState } from 'react';
import { isSaved, onSavedChange, toggleSaved, type SavedItem } from '@/lib/saved';

export default function SaveButton({ item }: { item: SavedItem }) {
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    const sync = () => setSaved(isSaved(item.slug));
    sync();
    return onSavedChange(sync);
  }, [item.slug]);

  return (
    <button
      type="button"
      onClick={() => setSaved(toggleSaved(item))}
      aria-pressed={saved}
      aria-label={saved ? 'Remove from saved' : 'Save for later'}
      className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-semibold transition ${saved ? 'border-primary-500/60 bg-primary-500/15 text-white' : 'border-white/[0.08] text-slate-300 hover:border-primary-500/50 hover:text-white'}`}
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill={saved ? '#a855f7' : 'none'} stroke={saved ? '#c4b5fd' : 'currentColor'} strokeWidth="2" strokeLinejoin="round" aria-hidden><path d="M6 3h12v18l-6-4-6 4z" /></svg>
      {saved ? 'Saved' : 'Save'}
    </button>
  );
}
