import { useState } from 'react';
import { clubConfig, getClubLogoUrl } from '../../config/clubConfig';
import { BvmCrest } from './BvmCrest';

export type ClubLogoSize = 'sm' | 'md' | 'lg';
export type ClubLogoSurface = 'auto' | 'dark' | 'light';

interface ClubLogoProps {
  size?: ClubLogoSize;
  surface?: ClubLogoSurface;
  className?: string;
  alt?: string;
}

const SIZE_CLASSES: Record<ClubLogoSize, string> = {
  sm: 'h-8 w-8',
  md: 'h-10 w-10',
  lg: 'h-12 w-12',
};

const SURFACE_CLASSES: Record<ClubLogoSurface, string> = {
  dark: 'rounded-xl bg-white/95 p-1 shadow-xs ring-1 ring-white/25',
  auto: 'rounded-xl bg-white p-0.5 ring-1 ring-slate-200/80 dark:bg-white/95 dark:p-1 dark:shadow-xs dark:ring-white/20',
  light: 'rounded-xl bg-white p-0.5 ring-1 ring-slate-200/70',
};

/**
 * Renders the local official 1. BV Mülheim crest when enabled and available,
 * wrapped in a high-contrast light badge on dark surfaces/themes so the black
 * crest always stays legible. Automatically falls back to `<BvmCrest />` if
 * disabled or if loading fails.
 */
export function ClubLogo({
  size = 'md',
  surface = 'auto',
  className,
  alt = clubConfig.clubName,
}: ClubLogoProps) {
  const [imgError, setImgError] = useState(false);
  const dimensionClass = className ?? SIZE_CLASSES[size];

  if (!clubConfig.useOfficialLogo || imgError) {
    return <BvmCrest className={dimensionClass} />;
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden ${SURFACE_CLASSES[surface]} ${dimensionClass}`}
    >
      <img
        src={getClubLogoUrl()}
        alt={alt}
        width={512}
        height={512}
        decoding="async"
        onError={() => setImgError(true)}
        className="h-full w-full object-contain"
      />
    </span>
  );
}
