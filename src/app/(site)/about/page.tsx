import type { Metadata } from 'next';
import { CATEGORIES } from '@/lib/categories';

export const metadata: Metadata = {
  title: 'About',
  description: 'MBN News covers technology, artificial intelligence, the web, apps and digital transformation — clearly and accurately.',
  alternates: { canonical: '/about' },
};

export default function About() {
  return (
    <div className="container-x max-w-[760px] pt-10 sm:pt-14">
      <span className="section-label">About</span>
      <h1 className="mt-3 text-4xl font-extrabold leading-[1.08] tracking-[-0.03em] text-white sm:text-5xl">
        Tech news, <span className="gradient-text">without the noise.</span>
      </h1>
      <div className="prose-news mt-8">
        <p>
          <strong>MBN News</strong> is an independent English-language publication covering artificial intelligence, web development,
          apps, cybersecurity, startups and the digital transformation of businesses and governments — with a close eye on Morocco and Africa.
        </p>
        <p>
          We are published by <a href="https://mbndev.ma">MBN DEV</a>, a Moroccan studio that builds custom websites, e-commerce stores and web
          applications. Building for the web every day is why we care about explaining it well.
        </p>
        <h2>What we cover</h2>
        <ul>
          {CATEGORIES.map((c) => <li key={c.slug}><strong>{c.name}</strong> — {c.description}</li>)}
        </ul>
        <h2>Editorial standards</h2>
        <ul>
          <li><strong>Sourced.</strong> Every news story links to its primary source so you can check it yourself.</li>
          <li><strong>Written in our own words.</strong> We summarise and explain; we do not copy other outlets.</li>
          <li><strong>Clear over clever.</strong> Short sentences, plain English, and context for why a story matters.</li>
          <li><strong>Corrections.</strong> If we get something wrong, we fix it and say so.</li>
        </ul>
        <h2>Contact</h2>
        <p>Tips, corrections and partnership enquiries are welcome via <a href="https://mbndev.ma">mbndev.ma</a>.</p>
      </div>
    </div>
  );
}
