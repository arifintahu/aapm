/** AAPM mark: an odds ring split YES/NO on an ink tile. Same drawing as public/favicon.svg and docs/images/logo.svg. */
export function BrandMark({ className = 'size-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <rect width="64" height="64" rx="16" fill="#14161A" />
      <circle cx="32" cy="32" r="17" fill="none" stroke="#B03A0B" strokeWidth="8" />
      <circle cx="32" cy="32" r="17" fill="none" stroke="#3DBE8E" strokeWidth="8" strokeDasharray="66 107" strokeLinecap="round" transform="rotate(-90 32 32)" />
      <circle cx="32" cy="32" r="5" fill="#D4F25A" />
    </svg>
  );
}
