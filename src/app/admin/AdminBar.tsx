import Link from 'next/link';
import Logo from '@/components/Logo';
import { logout } from './actions';

export default function AdminBar({ email }: { email: string }) {
  return (
    <header className="border-b border-white/[0.06] bg-[#08080b]/80 backdrop-blur-xl">
      <div className="container-x flex h-16 items-center gap-4">
        <Link href="/admin" aria-label="Newsroom"><Logo size="sm" /></Link>
        <span className="chip">Newsroom</span>
        <div className="ml-auto flex items-center gap-3 text-sm">
          <Link href="/" target="_blank" className="text-slate-400 hover:text-white">View site ↗</Link>
          <span className="hidden text-slate-500 sm:inline">{email}</span>
          <form action={logout}><button className="btn-ghost !px-3 !py-1.5">Sign out</button></form>
        </div>
      </div>
    </header>
  );
}
