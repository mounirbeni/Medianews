/* eslint-disable @next/next/no-img-element */
const SIZES = {
  sm: { icon: 26, font: 14, gap: 6 },
  md: { icon: 32, font: 17, gap: 7 },
  lg: { icon: 48, font: 25, gap: 10 },
};

/** Official MBN monogram (transparent) + live-text wordmark, following the MBN DEV lockup spec. */
export default function Logo({ size = 'md' }: { size?: keyof typeof SIZES }) {
  const { icon, font, gap } = SIZES[size];
  return (
    <span role="img" aria-label="MBN News" className="inline-flex shrink-0 items-center whitespace-nowrap leading-none" style={{ gap }}>
      <img src="/brand-icon.webp" alt="" aria-hidden width={128} height={128} style={{ width: icon, height: icon }} />
      <span aria-hidden className="inline-flex items-center" style={{ fontSize: font, fontWeight: 900, letterSpacing: '-0.015em' }}>
        <span style={{ color: '#f4f0ff', textShadow: '0 0 8px rgba(196,181,253,0.18)' }}>MBN</span>
        <span style={{ marginLeft: font * 0.33, color: '#a855f7', textShadow: '0 0 9px rgba(168,85,247,0.27)' }}>NEWS</span>
      </span>
    </span>
  );
}
