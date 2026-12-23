import { useSvgUid } from './svgId.ts';

/**
 * App icon: two screens side by side. The space between them must not get any
 * narrower: at 16 px, in the favicon, they would merge.
 * The same drawing is in the favicon (index.html).
 */
export function AppIcon({ size = 28 }: { size?: number }) {
  const uid = useSvgUid('app-icon');
  return (
    <svg className="app-icon" width={size} height={size} viewBox="0 0 1024 1024" aria-hidden>
      <defs>
        <linearGradient id={`${uid}-bg`} x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#e7ebe5" />
        </linearGradient>
      </defs>
      <rect width="1024" height="1024" rx="236" fill={`url(#${uid}-bg)`} />
      <rect x="6" y="6" width="1012" height="1012" rx="230" fill="none" stroke="#111311" strokeOpacity="0.1" strokeWidth="12" />
      <rect x="168" y="192" width="304" height="640" rx="92" fill="#1e8e4a" />
      <rect x="552" y="192" width="304" height="640" rx="92" fill="#7fc199" />
    </svg>
  );
}
