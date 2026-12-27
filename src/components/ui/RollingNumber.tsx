import NumberFlow, { type Format } from '@number-flow/react';

interface RollingNumberProps {
  value: number;
  format?: Format;
  className?: string;
}

const CAN_ANIMATE_NUMBER_FLOW =
  typeof window !== 'undefined' &&
  typeof customElements !== 'undefined' &&
  typeof Element !== 'undefined' &&
  'animate' in Element.prototype;

/**
 * Lightweight rolling-digit wrapper around `@number-flow/react`.
 * Uses fast Emil Kowalski GPU timings (<250ms) and gracefully falls back
 * to a plain `tabular-nums` span in non-WAAPI environments (e.g. jsdom tests).
 */
export function RollingNumber({
  value,
  format,
  className,
}: RollingNumberProps) {
  if (!CAN_ANIMATE_NUMBER_FLOW) {
    const formatted = format
      ? new Intl.NumberFormat('de-DE', format).format(value)
      : String(value);
    return <span className={`tabular-nums ${className ?? ''}`}>{formatted}</span>;
  }

  return (
    <NumberFlow
      value={value}
      locales="de-DE"
      format={format}
      respectMotionPreference
      transformTiming={{ duration: 240, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }}
      spinTiming={{ duration: 240, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }}
      opacityTiming={{ duration: 150, easing: 'ease-out' }}
      className={`tabular-nums ${className ?? ''}`}
    />
  );
}
