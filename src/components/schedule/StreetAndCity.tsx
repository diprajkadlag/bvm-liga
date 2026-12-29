import type { ReactNode } from 'react';
import { getNoHallText } from '../../domain/tieStatus';
import type { Tie, Venue } from '../../types/domain';

interface StreetAndCityProps {
  tie: Tie;
  venue?: Venue;
  /** Stands directly before the street, also when the address needs two lines. */
  icon?: ReactNode;
}

/**
 * Street and city of the hall. They also tell if the match is at home.
 * A long address breaks after the street first, not inside a name.
 */
export function StreetAndCity({ tie, venue, icon }: StreetAndCityProps) {
  const place = tie.venueOverride ?? venue;
  if (!place) {
    return (
      <span>
        {icon}
        {getNoHallText(tie)}
      </span>
    );
  }
  const street = place.street || place.name;
  return (
    <span className="min-w-0 break-words">
      <span className="inline-block">
        {icon}
        {place.city ? `${street},` : street}
      </span>{' '}
      <span className="inline-block">{place.city}</span>
    </span>
  );
}
