'use client';

import { useEffect, useState } from 'react';

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** "Install the app" card: native prompt on Android/Chrome, instructions on iPhone. Hidden once installed. */
export default function InstallCard() {
  const [mode, setMode] = useState<'hidden' | 'prompt' | 'ios'>('hidden');
  const [evt, setEvt] = useState<BIP | null>(null);

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone;
    if (standalone) return;
    if (/iphone|ipad|ipod/i.test(navigator.userAgent)) setMode('ios');
    const onPrompt = (e: Event) => { e.preventDefault(); setEvt(e as BIP); setMode('prompt'); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  if (mode === 'hidden') return null;
  return (
    <section className="relative mt-6 overflow-hidden rounded-2xl border border-primary-500/25 bg-hero-gradient p-5">
      <div aria-hidden className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full" style={{ background: 'radial-gradient(circle, rgba(124,58,237,0.35) 0%, transparent 70%)' }} />
      <div className="relative flex items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon-192.png" alt="" width={52} height={52} className="h-[52px] w-[52px] rounded-2xl border border-white/10" />
        <div className="min-w-0 flex-1">
          <h2 className="font-bold text-white">Get the MBN News app</h2>
          {mode === 'ios' ? (
            <p className="mt-0.5 text-sm leading-snug text-slate-400">
              Tap <span className="font-semibold text-white">Share</span>, then <span className="font-semibold text-white">Add to Home Screen</span>.
            </p>
          ) : (
            <p className="mt-0.5 text-sm text-slate-400">Full screen, fast, and works offline.</p>
          )}
        </div>
        {mode === 'prompt' && evt && (
          <button type="button" className="btn-primary !px-4 !py-2" onClick={async () => { await evt.prompt(); await evt.userChoice; setMode('hidden'); }}>
            Install
          </button>
        )}
      </div>
    </section>
  );
}
