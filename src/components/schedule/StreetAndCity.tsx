import { getNoHallText } from '../../domain/tieStatus';
import type { Tie, Venue } from '../../types/domain';

interface StreetAndCityProps {
  tie: Tie;
  venue?: Venue;
}

/**
 * Street and city of the hall. They also tell if the match is at home.
 * A long address breaks after the street first, not inside a name.
 */
export function StreetAndCity({ tie, venue }: StreetAndCityProps) {
  const place = tie.venueOverride ?? venue;
  if (!place) return getNoHallText(tie);
  const street = place.street || place.name;
  return (
    <span className="min-w-0 break-words">
      <span className="inline-block">{place.city ? `${street},` : street}</span>{' '}
      <span className="inline-block">{place.city}</span>
    </span>
  );
}
