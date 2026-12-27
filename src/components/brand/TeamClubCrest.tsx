import { useState } from 'react';
import { getClubCrestSpec, isBvmClub } from '../../config/clubCrests';
import { assetUrl } from '../../utils/assetUrl';
import { ClubLogo } from './ClubLogo';

type CrestSize = 'xs' | 'sm' | 'md' | 'lg';

interface TeamClubCrestProps {
  teamName: string;
  size?: CrestSize;
  surface?: 'light' | 'dark' | 'auto';
  className?: string;
}

const SIZE_CLS: Record<CrestSize, string> = {
  xs: 'h-5 w-5',
  sm: 'h-7 w-7',
  md: 'h-9 w-9',
  lg: 'h-11 w-11 sm:h-12 sm:w-12',
};

const CLUB_LOGO_SIZE: Record<CrestSize, 'sm' | 'md' | 'lg'> = {
  xs: 'sm',
  sm: 'sm',
  md: 'md',
  lg: 'lg',
};

/**
 * Renders the authentic official 1. BV Mülheim crest for BVM teams and a
 * bespoke, high-contrast heraldic SVG club shield for every NRW opponent club
 * (or optional local crest image when provided in `clubCrests.ts`).
 */
export function TeamClubCrest({
  teamName,
  size = 'md',
  surface = 'auto',
  className = '',
}: TeamClubCrestProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (isBvmClub(teamName)) {
    return (
      <ClubLogo
        size={CLUB_LOGO_SIZE[size]}
        surface={surface}
        className={`${SIZE_CLS[size]} shrink-0 ${className}`}
      />
    );
  }

  const spec = getClubCrestSpec(teamName);

  if (spec.localLogoPath && !imgFailed) {
    return (
      <img
        src={assetUrl(spec.localLogoPath)}
        alt={`Vereinswappen ${spec.clubName}`}
        onError={() => setImgFailed(true)}
        className={`${SIZE_CLS[size]} shrink-0 rounded-full bg-white object-contain p-0.5 ring-1 ring-slate-200/80 ${className}`}
      />
    );
  }

  const clipId = `crest-${spec.slug}-${size}`;
  const shieldPath = 'M5 3 H27 V15 C27 22.2 21.6 26.8 16 29 C10.4 26.8 5 22.2 5 15 Z';

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center ${SIZE_CLS[size]} ${className}`}
      title={spec.clubName}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 32 32"
        className="h-full w-full drop-shadow-[0_1px_1px_rgba(15,23,42,0.12)]"
        focusable="false"
      >
        <defs>
          <clipPath id={clipId}>
            <path d={shieldPath} />
          </clipPath>
        </defs>

        <g clipPath={`url(#${clipId})`}>
          <rect x="0" y="0" width="32" height="32" fill={spec.primary} />
          {spec.pattern === 'split' && (
            <rect
              x="16"
              y="0"
              width="16"
              height="32"
              fill={spec.secondary}
              opacity="0.28"
            />
          )}
          {spec.pattern === 'sash' && (
            <path
              d="M0 24 L26 0 L32 6 L6 30 Z"
              fill={spec.secondary}
              opacity="0.32"
            />
          )}
          {spec.pattern === 'stripes' && (
            <>
              <rect x="9" y="0" width="3.5" height="32" fill={spec.secondary} opacity="0.28" />
              <rect x="19.5" y="0" width="3.5" height="32" fill={spec.secondary} opacity="0.28" />
            </>
          )}
          {spec.pattern === 'chevron' && (
            <path
              d="M4 22 L16 14 L28 22 L28 26 L16 18 L4 26 Z"
              fill={spec.secondary}
              opacity="0.45"
            />
          )}
          {spec.pattern === 'ring' && (
            <circle
              cx="16"
              cy="15"
              r="9.5"
              fill="none"
              stroke={spec.secondary}
              strokeWidth="1.8"
              opacity="0.55"
            />
          )}
        </g>

        <path
          d={shieldPath}
          fill="none"
          stroke={surface === 'dark' ? 'rgba(255,255,255,0.45)' : 'rgba(15,23,42,0.18)'}
          strokeWidth="1.5"
        />

        <text
          x="16"
          y="16.5"
          textAnchor="middle"
          dominantBaseline="central"
          fill={spec.textOnPrimary}
          fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
          fontSize="10.5"
          fontWeight="900"
          letterSpacing="-0.3"
        >
          {spec.monogram}
        </text>
      </svg>
    </span>
  );
}
