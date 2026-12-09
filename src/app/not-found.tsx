import Link from 'next/link';
import Logo from '@/components/Logo';

export default function NotFound() {
  return (
    <main id="main" className="backdrop grid min-h-screen place-items-center px-6 text-center">
      <div className="space-y-5">
        <Link href="/" className="inline-block"><Logo size="lg" /></Link>
        <p className="font-mono text-sm text-primary-200">404</p>
        <h1 className="text-3xl font-extrabold tracking-[-0.02em] text-white">This page could not be found.</h1>
        <p className="text-slate-400">The story may have moved, or the link is incorrect.</p>
        <div className="flex justify-center gap-3">
          <Link href="/" className="btn-primary">Back to home</Link>
          <Link href="/search" className="btn-ghost">Search</Link>
        </div>
      </div>
    </main>
  );
}
