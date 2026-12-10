'use client';

import { useEffect, useRef } from 'react';

/** Thin brand-gradient bar showing how far the reader is through the article. */
export default function ReadingProgress() {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const inner = document.getElementById('appscroll');
    const useInner = () => !!inner && inner.scrollHeight > inner.clientHeight + 1;
    let raf = 0;
    const update = () => {
      raf = 0;
      const el = useInner() ? inner! : document.documentElement;
      const max = el.scrollHeight - el.clientHeight;
      const p = max > 0 ? Math.min(1, Math.max(0, el.scrollTop / max)) : 0;
      if (bar.current) bar.current.style.transform = `scaleX(${p})`;
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    inner?.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    update();
    return () => {
      inner?.removeEventListener('scroll', onScroll);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[3px]">
      <div ref={bar} className="h-full origin-left" style={{ transform: 'scaleX(0)', background: 'linear-gradient(90deg,#7c3aed,#a855f7,#818cf8,#22d3ee)', boxShadow: '0 0 12px rgba(168,85,247,0.6)' }} />
    </div>
  );
}
