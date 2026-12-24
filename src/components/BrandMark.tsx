export default function BrandMark({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="5"
        y="3"
        width="15"
        height="15"
        rx="3.25"
        className="fill-accent/15 stroke-accent/45"
        strokeWidth="1.5"
      />
      <rect
        x="3"
        y="6.5"
        width="15"
        height="14.5"
        rx="3.25"
        className="fill-surface stroke-ink"
        strokeWidth="1.75"
      />
      <line
        x1="7"
        y1="12"
        x2="14"
        y2="12"
        className="stroke-accent"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <line
        x1="7"
        y1="15.75"
        x2="11.5"
        y2="15.75"
        className="stroke-secondary"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
