import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Offline', robots: { index: false } };

export default function Offline() {
  return (
    <div className="container-x max-w-[560px] pt-16 text-center">
      <svg className="mx-auto text-primary-300" width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
        <path d="M2 8.5a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0M12 19h.01M3 3l18 18" />
      </svg>
      <h1 className="mt-4 text-2xl font-extrabold text-white">You are offline</h1>
      <p className="mt-2 text-slate-400">Check your connection. Stories you saved or opened recently are still available.</p>
      <div className="mt-6 flex justify-center gap-3">
        <Link href="/saved" className="btn-primary">Open saved</Link>
        <Link href="/" className="btn-ghost">Try again</Link>
      </div>
    </div>
  );
}
