'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const TABS = [
  { href: '/', label: 'Home', match: (p: string) => p === '/' || p.startsWith('/news/'), d: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z' },
  { href: '/sections', label: 'Sections', match: (p: string) => p.startsWith('/sections') || p.startsWith('/category') || p.startsWith('/tag'), d: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z' },
  { href: '/search', label: 'Search', match: (p: string) => p.startsWith('/search'), d: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-3.5-3.5' },
  { href: '/saved', label: 'Saved', match: (p: string) => p.startsWith('/saved'), d: 'M6 3h12v18l-6-4-6 4z' },
];

/** App-style bottom navigation, shown on phones and tablets only. */
export default function TabBar() {
  const path = usePathname();
  return (
    <nav aria-label="App navigation" className="tabbar lg:hidden">
      <ul className="grid h-full grid-cols-4">
        {TABS.map((t) => {
          const active = t.match(path);
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={active ? 'page' : undefined}
                className={`flex h-full flex-col items-center justify-center gap-1 text-[10.5px] font-semibold tracking-[0.02em] transition-colors ${active ? 'text-white' : 'text-slate-500'}`}
              >
                <svg width="23" height="23" viewBox="0 0 24 24" fill={active ? 'rgba(124,58,237,0.35)' : 'none'} stroke={active ? '#c4b5fd' : 'currentColor'} strokeWidth="1.9" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
                  <path d={t.d} />
                </svg>
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
