'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { CATEGORIES } from '@/lib/categories';

export default function MobileMenu() {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    document.documentElement.style.overflow = open ? 'hidden' : '';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className="lg:hidden">
      <button
        type="button"
        aria-label={open ? 'Close menu' : 'Open menu'}
        aria-expanded={open}
        aria-controls="mobile-nav"
        onClick={() => setOpen((v) => !v)}
        className="grid h-10 w-10 place-items-center rounded-xl border border-white/[0.08] text-slate-300 transition hover:text-white"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          {open ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
        </svg>
      </button>
      {open && (
        <nav id="mobile-nav" aria-label="Sections" className="fixed inset-x-0 bottom-0 top-16 z-50 overflow-y-auto border-t border-white/[0.06] bg-[#08080b]/[0.98] px-4 pb-10 pt-4 backdrop-blur-xl">
          <ul className="space-y-1">
            <li><Link href="/" className="block rounded-xl px-4 py-3 text-base font-semibold text-white hover:bg-white/[0.04]">Home</Link></li>
            {CATEGORIES.map((c) => (
              <li key={c.slug}>
                <Link href={`/category/${c.slug}`} className="block rounded-xl px-4 py-3 hover:bg-white/[0.04]">
                  <span className="block text-base font-semibold text-white">{c.name}</span>
                  <span className="block text-sm text-slate-500">{c.description}</span>
                </Link>
              </li>
            ))}
            <li><Link href="/about" className="block rounded-xl px-4 py-3 text-base font-semibold text-white hover:bg-white/[0.04]">About</Link></li>
          </ul>
          <Link href="/#newsletter" className="btn-primary mt-6 w-full">Subscribe to the newsletter</Link>
        </nav>
      )}
    </div>
  );
}
