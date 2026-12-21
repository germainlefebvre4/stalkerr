// Stacked title cards: the same mark as public/favicon.svg.
export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <rect width="64" height="64" rx="14" fill="var(--ink-1)" />
      <rect x="17" y="12" width="30" height="34" rx="5" fill="var(--ink-2)" />
      <rect x="13" y="19" width="30" height="34" rx="5" fill="var(--ink-6)" />
      <path d="M22 30h12M22 37h12M22 44h7" stroke="var(--on-ink)" strokeWidth="3" strokeLinecap="round" fill="none" />
    </svg>
  );
}
