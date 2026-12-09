'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense, useEffect } from 'react';

// Module-level so it survives remounts between navigations.
let popped = false;
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => { popped = true; });
  if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
    const reg = () => navigator.serviceWorker.register('/sw.js').catch(() => {});
    if (document.readyState === 'complete') reg(); else window.addEventListener('load', reg);
  }
}

/**
 * On phones the page scrolls inside #appscroll (so the header and tab bar never move).
 * This resets scroll on new pages, restores it on back/forward, and registers the service worker.
 */
function Manager() {
  const path = usePathname();
  const search = useSearchParams().toString();
  const key = `scroll:${path}?${search}`;

  useEffect(() => {
    const el = document.getElementById('appscroll');
    if (!el) return;
    const inner = getComputedStyle(el).overflowY === 'auto';
    const target: HTMLElement = inner ? el : (document.scrollingElement as HTMLElement);
    if (popped) {
      popped = false;
      const y = Number(sessionStorage.getItem(key) || 0);
      let tries = 0;
      const restore = () => {
        target.scrollTop = y;
        if (Math.abs(target.scrollTop - y) > 2 && tries++ < 20) setTimeout(restore, 50);
      };
      restore();
    } else if (!location.hash) {
      target.scrollTop = 0;
    }
    let t: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      clearTimeout(t);
      t = setTimeout(() => sessionStorage.setItem(key, String(target.scrollTop)), 120);
    };
    const src: HTMLElement | Window = inner ? el : window;
    src.addEventListener('scroll', onScroll, { passive: true });
    return () => { src.removeEventListener('scroll', onScroll); clearTimeout(t); };
  }, [key]);

  return null;
}

export default function AppScroll() {
  return <Suspense fallback={null}><Manager /></Suspense>;
}
