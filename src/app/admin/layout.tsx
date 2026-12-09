import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Newsroom', robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <div id="main" className="backdrop min-h-screen">{children}</div>;
}
