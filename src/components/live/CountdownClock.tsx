import { useEffect, useState } from 'react';
import { getCountdownParts } from '../../domain/timezone';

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
      <span className="inline-flex items-center rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-700 dark:bg-red-950/70 dark:text-red-300">
        Startet in Kürze
      </span>
    );
  }

  const tiles = [
    { value: String(parts.days).padStart(2, '0'), label: 'Tage' },
    { value: String(parts.hours).padStart(2, '0'), label: 'Std' },
    { value: String(parts.minutes).padStart(2, '0'), label: 'Min' },
  ];

  return (
    <div
      className="flex items-center gap-2"
      aria-label={`Noch ${parts.days} Tage, ${parts.hours} Stunden und ${parts.minutes} Minuten`}
    >
      {tiles.map((tile, idx) => (
        <div key={tile.label} className="flex items-center gap-2">
          <div className="min-w-[54px] rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-center dark:border-slate-700/80 dark:bg-slate-800/80">
            <div className="tabular-nums text-xl font-extrabold leading-none text-slate-900 sm:text-2xl dark:text-white">
              {tile.value}
            </div>
            <div className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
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
