'use client';

import { useActionState } from 'react';
import { subscribe } from '@/app/actions';

export default function Newsletter() {
  const [state, action, pending] = useActionState(subscribe, { ok: false, msg: '' });
  return (
    <section id="newsletter" className="relative scroll-mt-24 overflow-hidden rounded-3xl border border-primary-500/20 bg-hero-gradient p-7 sm:p-12">
      <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full" style={{ background: 'radial-gradient(circle, rgba(124,58,237,0.35) 0%, transparent 70%)' }} />
      <div className="relative grid gap-8 md:grid-cols-[1.2fr_1fr] md:items-center">
        <div className="space-y-3">
          <span className="section-label">Newsletter</span>
          <h2 className="text-3xl font-extrabold leading-[1.1] tracking-[-0.025em] text-white sm:text-4xl">
            The week in tech, <span className="gradient-text">in five minutes.</span>
          </h2>
          <p className="max-w-md text-slate-400">AI, web, apps and digital news that matters — one clear email every Friday. No spam, unsubscribe anytime.</p>
        </div>
        <form action={action} className="space-y-3">
          <label htmlFor="nl-email" className="sr-only">Email address</label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input id="nl-email" name="email" type="email" required autoComplete="email" placeholder="you@company.com" className="input flex-1" />
            <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
            <button type="submit" disabled={pending} className="btn-primary disabled:opacity-60">{pending ? 'Subscribing…' : 'Subscribe'}</button>
          </div>
          <p role="status" aria-live="polite" className={`min-h-[1.25rem] text-sm ${state.ok ? 'text-emerald-400' : 'text-rose-400'}`}>{state.msg}</p>
        </form>
      </div>
    </section>
  );
}
