/* eslint-disable @next/next/no-img-element */
import { coverUrl } from '@/lib/format';

/** Article cover image stored in Neon, with a branded gradient fallback. */
export default function Cover({
  id, alt, className = '', priority = false, label,
}: { id: number | null; alt: string; className?: string; priority?: boolean; label?: string | null }) {
  const src = coverUrl(id);
  return (
    <div className={`relative overflow-hidden bg-surface-2 ${className}`}>
      {src ? (
        <img
          src={src}
          alt={alt}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'auto'}
          decoding="async"
          className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
        />
      ) : (
        <div aria-hidden className="flex h-full w-full items-end bg-hero-gradient p-4">
          <div className="absolute inset-0" style={{ background: 'radial-gradient(circle at 70% 30%, rgba(124,58,237,0.35), transparent 60%)' }} />
          {label && <span className="eyebrow relative">{label}</span>}
        </div>
      )}
    </div>
  );
}
