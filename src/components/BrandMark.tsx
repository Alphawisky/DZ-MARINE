import { useId } from 'react';

/**
 * DZ Marine brand mark — a rounded badge carrying an anchor whose crown
 * dissolves into sea waves. Drawn as inline SVG so it stays crisp at every
 * size (favicon, header, hero) and adapts to light/dark automatically.
 */
export default function BrandMark({ className = 'h-10 w-10' }: { className?: string }) {
  const uid = useId().replace(/[:]/g, '');
  const gid = `dzgrad-${uid}`;
  const gid2 = `dzwave-${uid}`;

  return (
    <svg viewBox="0 0 64 64" className={className} role="img" aria-label="DZ Marine">
      <defs>
        {/* Deep sea gradient: navy → ocean → aqua */}
        <linearGradient id={gid} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#0B3B5C" />
          <stop offset="0.55" stopColor="#11506F" />
          <stop offset="1" stopColor="#118A7E" />
        </linearGradient>
        {/* Soft inner highlight, top edge */}
        <linearGradient id={gid2} x1="32" y1="0" x2="32" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.28" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Badge */}
      <rect x="1" y="1" width="62" height="62" rx="17" fill={`url(#${gid})`} />
      <rect x="1" y="1" width="62" height="62" rx="17" fill={`url(#${gid2})`} />
      <rect x="1.75" y="1.75" width="60.5" height="60.5" rx="16.25" fill="none" stroke="#ffffff" strokeOpacity="0.16" strokeWidth="1.5" />

      {/* Anchor — ring, shank, crossbar, arms */}
      <g fill="none" stroke="#ffffff" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="32" cy="14.8" r="4.1" />
        <path d="M32 20.2 V 41" />
        <path d="M23.4 26.2 H 40.6" />
        {/* arms sweeping down and out */}
        <path d="M32 45.4 C 24.6 45.4 19.4 40.6 19.4 33.4" />
        <path d="M32 45.4 C 39.4 45.4 44.6 40.6 44.6 33.4" />
        {/* flukes */}
        <path d="M19.4 33.4 L 16.2 36.8 M19.4 33.4 L 23.6 35.4" />
        <path d="M44.6 33.4 L 47.8 36.8 M44.6 33.4 L 40.4 35.4" />
      </g>

      {/* Waves rising from the crown of the anchor */}
      <g fill="none" strokeLinecap="round" strokeWidth="3">
        <path d="M15 52.5 C 18.5 48.7 21.8 48.7 25.3 52.5" stroke="#7FE0D4" />
        <path d="M25.3 52.5 C 28.8 48.7 32.1 48.7 35.6 52.5" stroke="#A9EFE5" />
        <path d="M35.6 52.5 C 39.1 48.7 42.4 48.7 45.9 52.5" stroke="#7FE0D4" />
      </g>
    </svg>
  );
}
