import type { Lang } from '@/lib/i18n';

/**
 * Tiny inline SVG flags for the language switcher — no external assets.
 * Each flag is clipped to a rounded square so it reads well at 14-20px.
 */
export default function LanguageFlag({ code, className = 'h-3.5 w-3.5 sm:h-4 sm:w-4' }: { code: Lang; className?: string }) {
  if (code === 'ar') {
    // Algeria: green/white vertical halves + red crescent and star
    return (
      <svg viewBox="0 0 20 20" className={`shrink-0 ${className}`} aria-hidden="true">
        <defs>
          <clipPath id="dzflag-clip">
            <rect width="20" height="20" rx="4" />
          </clipPath>
        </defs>
        <g clipPath="url(#dzflag-clip)">
          <rect width="10" height="20" fill="#006233" />
          <rect x="10" width="10" height="20" fill="#FFFFFF" />
          <path
            d="M 11.9 5.5 A 4.55 4.55 0 1 0 11.9 14.5 A 3.6 3.6 0 1 1 11.9 5.5 Z"
            fill="#D21034"
          />
          <polygon
            fill="#D21034"
            points="12.7,8.2 13.12,9.38 14.36,9.42 13.39,10.18 13.72,11.38 12.7,10.68 11.68,11.38 12.01,10.18 11.04,9.42 12.28,9.38"
          />
        </g>
        <rect width="20" height="20" rx="4" fill="none" stroke="rgba(15,23,42,0.10)" strokeWidth="1" />
      </svg>
    );
  }

  if (code === 'fr') {
    // France: blue / white / red vertical bands
    return (
      <svg viewBox="0 0 20 20" className={`shrink-0 ${className}`} aria-hidden="true">
        <defs>
          <clipPath id="frflag-clip">
            <rect width="20" height="20" rx="4" />
          </clipPath>
        </defs>
        <g clipPath="url(#frflag-clip)">
          <rect width="6.67" height="20" fill="#0055A4" />
          <rect x="6.67" width="6.66" height="20" fill="#FFFFFF" />
          <rect x="13.33" width="6.67" height="20" fill="#EF4135" />
        </g>
        <rect width="20" height="20" rx="4" fill="none" stroke="rgba(15,23,42,0.10)" strokeWidth="1" />
      </svg>
    );
  }

  // en — United Kingdom: simplified Union Jack
  return (
    <svg viewBox="0 0 20 20" className={`shrink-0 ${className}`} aria-hidden="true">
      <defs>
        <clipPath id="ukflag-clip">
          <rect width="20" height="20" rx="4" />
        </clipPath>
      </defs>
      <g clipPath="url(#ukflag-clip)">
        <rect width="20" height="20" fill="#012169" />
        <path d="M0,0 L20,20 M20,0 L0,20" stroke="#FFFFFF" strokeWidth="4" />
        <path d="M0,0 L20,20 M20,0 L0,20" stroke="#C8102E" strokeWidth="1.6" />
        <path d="M10,0 V20 M0,10 H20" stroke="#FFFFFF" strokeWidth="6.5" />
        <path d="M10,0 V20 M0,10 H20" stroke="#C8102E" strokeWidth="3.4" />
      </g>
      <rect width="20" height="20" rx="4" fill="none" stroke="rgba(15,23,42,0.10)" strokeWidth="1" />
    </svg>
  );
}
