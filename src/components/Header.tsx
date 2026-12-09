import Link from 'next/link';
import Logo from './Logo';
import MobileMenu from './MobileMenu';
import { CATEGORIES } from '@/lib/categories';

export default function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#08080b]/80 backdrop-blur-xl supports-[backdrop-filter]:bg-[#08080b]/65">
      <div className="container-x flex h-16 items-center gap-6">
        <Link href="/" aria-label="MBN News — home" className="shrink-0">
          <Logo />
        </Link>
        <nav aria-label="Sections" className="hidden flex-1 items-center gap-1 lg:flex">
          {CATEGORIES.map((c) => (
            <Link key={c.slug} href={`/category/${c.slug}`} className="rounded-lg px-2.5 py-1.5 text-[13.5px] font-medium text-slate-400 transition hover:bg-white/[0.04] hover:text-white">
              {c.short}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Link href="/search" aria-label="Search" className="grid h-10 w-10 place-items-center rounded-xl border border-white/[0.08] text-slate-300 transition hover:border-primary-500/50 hover:text-white">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          </Link>
          <Link href="/#newsletter" className="btn-primary hidden !px-4 !py-2 sm:inline-flex">Subscribe</Link>
          <MobileMenu />
        </div>
      </div>
    </header>
  );
}
