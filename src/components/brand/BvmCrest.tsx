interface BvmCrestProps {
  className?: string;
}

/**
 * 100% original geometric shuttlecock crest inspired by 1. BV Mülheim.
 * Zero external or copied third-party club assets.
 */
export function BvmCrest({ className = 'h-9 w-9' }: BvmCrestProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="14" fill="#0F172A" />
      <rect
        x="1"
        y="1"
        width="62"
        height="62"
        rx="13"
        stroke="#334155"
        strokeWidth="1.5"
      />
      <path
        d="M17 44C17 39.58 20.58 36 25 36H31V44C31 48.42 27.42 52 23 52C19.69 52 17 48.42 17 44Z"
        fill="#F8FAFC"
      />
      <path
        d="M27.5 34.5L39.5 14.5M30.5 37.5L47.5 21M33 41L50.5 31.5"
        stroke="#F8FAFC"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M36 17.5C40.5 19.8 45.2 24.5 47.5 29.2"
        stroke="#DC2626"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="24" cy="44" r="3" fill="#DC2626" />
    </svg>
  );
}
