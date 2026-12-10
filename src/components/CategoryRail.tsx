import Link from 'next/link';
import { CATEGORIES } from '@/lib/categories';

/** Horizontally scrolling section chips for phones and tablets (desktop uses the header nav). */
export default function CategoryRail({ active }: { active?: string }) {
  const items = [{ slug: '', short: 'Top' }, ...CATEGORIES];
  return (
    <nav aria-label="Sections" className="rail -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:-mx-6 sm:px-6 lg:hidden">
      {items.map((c) => {
        const on = (active ?? '') === c.slug;
        return (
          <Link
            key={c.slug || 'top'}
            href={c.slug ? `/category/${c.slug}` : '/'}
            aria-current={on ? 'page' : undefined}
            className={`shrink-0 rounded-full border px-4 py-2 text-[13px] font-semibold transition ${
              on
                ? 'border-primary-500/60 bg-primary-500/20 text-white shadow-[0_0_18px_rgba(124,58,237,0.25)]'
                : 'border-white/[0.08] bg-white/[0.03] text-slate-300 active:bg-white/[0.08]'
            }`}
          >
            {c.short}
          </Link>
        );
      })}
    </nav>
  );
}
