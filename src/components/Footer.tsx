import Link from 'next/link';
import Logo from './Logo';
import { CATEGORIES } from '@/lib/categories';
import { SITE_TAGLINE } from '@/lib/format';

export default function Footer() {
  return (
    <footer className="mt-16 border-t lg:mt-24 border-white/[0.06] bg-dark-400/60">
      <div className="accent-line opacity-60" />
      <div className="container-x grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="space-y-4">
          <Logo />
          <p className="max-w-sm text-sm leading-relaxed text-slate-400">{SITE_TAGLINE}</p>
          <p className="text-sm text-slate-500">
            A publication by{' '}
            <a href="https://mbndev.ma" target="_blank" rel="noopener" className="font-semibold text-primary-200 hover:text-white">MBN DEV</a>
            {' '}— the studio that builds websites and apps.
          </p>
        </div>
        <div>
          <h2 className="eyebrow mb-4">Sections</h2>
          <ul className="space-y-2.5 text-sm">
            {CATEGORIES.map((c) => (
              <li key={c.slug}><Link href={`/category/${c.slug}`} className="text-slate-400 hover:text-white">{c.name}</Link></li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="eyebrow mb-4">MBN News</h2>
          <ul className="space-y-2.5 text-sm">
            <li><Link href="/about" className="text-slate-400 hover:text-white">About &amp; editorial standards</Link></li>
            <li><Link href="/search" className="text-slate-400 hover:text-white">Search</Link></li>
            <li><a href="/feed.xml" className="text-slate-400 hover:text-white">RSS feed</a></li>
            <li><Link href="/#newsletter" className="text-slate-400 hover:text-white">Newsletter</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/[0.05]">
        <div className="container-x flex flex-col gap-2 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} MBN News. All rights reserved.</p>
          <p className="font-mono">Made in Morocco · Built by MBN DEV</p>
        </div>
      </div>
    </footer>
  );
}
