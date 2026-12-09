import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'MBN News — Tech, AI & Digital News',
    short_name: 'MBN News',
    description: 'Technology, AI and the digital world — clearly explained.',
    start_url: '/?source=pwa',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#08080b',
    theme_color: '#08080b',
    lang: 'en',
    categories: ['news', 'technology'],
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Sections', url: '/sections', icons: [{ src: '/icon-192.png', sizes: '192x192' }] },
      { name: 'Search', url: '/search', icons: [{ src: '/icon-192.png', sizes: '192x192' }] },
      { name: 'Saved', url: '/saved', icons: [{ src: '/icon-192.png', sizes: '192x192' }] },
    ],
  };
}
