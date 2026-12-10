import Link from 'next/link';
import Cover from './Cover';
import { articleUrl, timeAgo } from '@/lib/format';
import type { Article } from '@/lib/articles';

type Variant = 'grid' | 'row' | 'compact' | 'lead' | 'feature' | 'mini';

export default function ArticleCard({ a, variant = 'grid', priority = false }: { a: Article; variant?: Variant; priority?: boolean }) {
  const href = articleUrl(a.slug);
  const meta = (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
      {a.category_name && (
        <Link href={`/category/${a.category_slug}`} className="font-semibold uppercase tracking-[0.08em] text-primary-200 hover:text-white">
          {a.category_name}
        </Link>
      )}
      <span aria-hidden>·</span>
      <time dateTime={a.published_at ?? undefined}>{timeAgo(a.published_at)}</time>
      <span aria-hidden>·</span>
      <span>{a.reading_min} min read</span>
    </div>
  );

  if (variant === 'lead') {
    return (
      <article className="group glass-card card-hover relative overflow-hidden rounded-3xl">
        <Link href={href} className="block" tabIndex={-1} aria-hidden>
          <Cover id={a.cover_id} alt={a.cover_alt || a.title} className="aspect-[16/9] w-full" priority={priority} label={a.category_name} />
        </Link>
        <div className="space-y-3 p-5 sm:p-7">
          {meta}
          <h2 className="text-[1.6rem] font-extrabold leading-[1.12] tracking-[-0.025em] text-white sm:text-[2.1rem]">
            <Link href={href} className="hover:text-primary-100">{a.title}</Link>
          </h2>
          <p className="max-w-2xl text-[15px] leading-relaxed text-slate-400 sm:text-base">{a.excerpt}</p>
        </div>
      </article>
    );
  }

  if (variant === 'feature') {
    return (
      <article className="group glass-card card-hover grid overflow-hidden rounded-3xl lg:grid-cols-[1.25fr_1fr]">
        <Link href={href} className="block" tabIndex={-1} aria-hidden>
          <Cover id={a.cover_id} alt={a.cover_alt || a.title} className="aspect-[16/9] h-full w-full" priority={priority} label={a.category_name} />
        </Link>
        <div className="flex flex-col justify-center gap-3 p-5 sm:p-8">
          <span className="chip w-fit">Featured</span>
          {meta}
          <h2 className="text-[1.5rem] font-extrabold leading-[1.15] tracking-[-0.025em] text-white sm:text-[1.9rem]">
            <Link href={href} className="hover:text-primary-100">{a.title}</Link>
          </h2>
          <p className="line-clamp-4 text-[15px] leading-relaxed text-slate-400">{a.excerpt}</p>
          <Link href={href} className="mt-2 inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-primary-200 hover:text-white">
            Read story <span aria-hidden className="transition group-hover:translate-x-0.5">→</span>
          </Link>
        </div>
      </article>
    );
  }

  if (variant === 'row') {
    return (
      <article className="group flex gap-4 border-b border-white/[0.06] py-5 last:border-0">
        <div className="min-w-0 flex-1 space-y-2">
          {meta}
          <h3 className="text-[17px] font-bold leading-snug tracking-[-0.01em] text-white sm:text-lg">
            <Link href={href} className="hover:text-primary-100">{a.title}</Link>
          </h3>
          <p className="line-clamp-2 text-sm leading-relaxed text-slate-400">{a.excerpt}</p>
        </div>
        <Link href={href} tabIndex={-1} aria-hidden className="shrink-0">
          <Cover id={a.cover_id} alt="" className="h-20 w-28 rounded-xl sm:h-24 sm:w-36" label={null} />
        </Link>
      </article>
    );
  }

  if (variant === 'mini') {
    return (
      <article className="group flex items-start gap-4 border-b border-white/[0.06] py-4 last:border-0">
        <Link href={href} tabIndex={-1} aria-hidden className="shrink-0">
          <Cover id={a.cover_id} alt="" className="h-16 w-24 rounded-lg" label={null} />
        </Link>
        <div className="min-w-0 flex-1 space-y-1.5">
          <h3 className="line-clamp-3 text-[15px] font-bold leading-snug text-white">
            <Link href={href} className="hover:text-primary-100">{a.title}</Link>
          </h3>
          <p className="text-xs text-slate-500"><time dateTime={a.published_at ?? undefined}>{timeAgo(a.published_at)}</time> · {a.reading_min} min read</p>
        </div>
      </article>
    );
  }

  if (variant === 'compact') {
    return (
      <article className="group space-y-1.5">
        {meta}
        <h3 className="text-[15px] font-semibold leading-snug text-white">
          <Link href={href} className="hover:text-primary-100">{a.title}</Link>
        </h3>
      </article>
    );
  }

  return (
    <article className="group glass-card card-hover flex flex-col overflow-hidden rounded-2xl">
      <Link href={href} tabIndex={-1} aria-hidden>
        <Cover id={a.cover_id} alt="" className="aspect-[16/10] w-full" priority={priority} label={a.category_name} />
      </Link>
      <div className="flex flex-1 flex-col gap-2.5 p-5">
        {meta}
        <h3 className="text-lg font-bold leading-snug tracking-[-0.01em] text-white">
          <Link href={href} className="hover:text-primary-100">{a.title}</Link>
        </h3>
        <p className="line-clamp-3 text-sm leading-relaxed text-slate-400">{a.excerpt}</p>
      </div>
    </article>
  );
}
