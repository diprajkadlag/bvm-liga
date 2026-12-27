import { useEffect, useState } from 'react';
import { getCountdownParts } from '../../domain/timezone';
import { RollingNumber } from '../ui/RollingNumber';

interface CountdownClockProps {
  targetIso: string;
}

export function CountdownClock({ targetIso }: CountdownClockProps) {
  const [parts, setParts] = useState(() => getCountdownParts(targetIso));

  useEffect(() => {
    setParts(getCountdownParts(targetIso));
    const timer = window.setInterval(() => {
      setParts(getCountdownParts(targetIso));
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [targetIso]);

  if (parts.isPast) {
    return (
      <span className="inline-flex items-center rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-700 dark:bg-red-950/70 dark:text-red-300">
        Startet in Kürze
      </span>
    );
  }

  const tiles = [
    { value: parts.days, label: 'Tage' },
    { value: parts.hours, label: 'Std' },
    { value: parts.minutes, label: 'Min' },
  ];

  return (
    <div
      className="flex items-center gap-2"
      aria-label={`Noch ${parts.days} Tage, ${parts.hours} Stunden und ${parts.minutes} Minuten`}
    >
      {tiles.map((tile, idx) => (
        <div key={tile.label} className="flex items-center gap-2">
          <div className="min-w-[56px] rounded-xl bg-slate-100 px-3 py-2 text-center dark:bg-slate-800/90">
            <div className="text-xl font-black leading-none tracking-tight text-slate-950 sm:text-2xl dark:text-white">
              <RollingNumber
                value={tile.value}
                format={{ minimumIntegerDigits: 2 }}
              />
            </div>
            <div className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {tile.label}
            </div>
          </div>
          {idx < tiles.length - 1 && (
            <span
              className="text-lg font-bold text-slate-300 dark:text-slate-600"
              aria-hidden="true"
            >
              :
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
