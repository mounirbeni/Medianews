import type { Metadata } from 'next';
import SavedList from './SavedList';

export const metadata: Metadata = { title: 'Saved', robots: { index: false } };

export default function SavedPage() {
  return (
    <div className="container-x max-w-[860px] pt-6 sm:pt-12">
      <h1 className="text-3xl font-extrabold tracking-[-0.03em] text-white sm:text-4xl">Saved</h1>
      <p className="mt-2 text-sm text-slate-500">Stories you save are kept on this device and open even when you are offline.</p>
      <SavedList />
    </div>
  );
}
