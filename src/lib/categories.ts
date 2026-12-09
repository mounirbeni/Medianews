/** Static category list shared by client and server (DB rows are seeded from the same data). */
export const CATEGORIES = [
  { slug: 'ai', short: 'AI', name: 'Artificial Intelligence', description: 'Models, research, tools and the companies building them.' },
  { slug: 'web', short: 'Web', name: 'Web Development', description: 'Frameworks, browsers, standards and the craft of building for the web.' },
  { slug: 'apps', short: 'Apps', name: 'Apps & Mobile', description: 'Mobile platforms, app stores and the apps people actually use.' },
  { slug: 'digital', short: 'Digital', name: 'Digital Transformation', description: 'How governments and businesses go digital — in Morocco, Africa and beyond.' },
  { slug: 'security', short: 'Security', name: 'Cybersecurity', description: 'Threats, breaches, privacy and how to stay protected.' },
  { slug: 'startups', short: 'Startups', name: 'Startups & Business', description: 'Funding, launches and the business of technology.' },
] as const;
