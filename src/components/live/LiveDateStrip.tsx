import { useEffect, useRef } from 'react';
import { LayoutGroup, motion } from 'motion/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { LiveDateEntry } from '../../domain/liveDateStrip';

interface LiveDateStripProps {
  entries: LiveDateEntry[];
  selectedDateKey: string;
  onSelectDate: (dateKey: string) => void;
}

const UNDERLINE_SPRING = {
  type: 'spring' as const,
  stiffness: 520,
  damping: 38,
  mass: 0.7,
};

/**
 * Horizontally scrollable matchday date strip modeled after modern sports
 * matchcenters. Automatically centers the selected date tab inside its own
 * horizontal scroll container without scrolling the page vertically.
 */
export function LiveDateStrip({
  entries,
  selectedDateKey,
  onSelectDate,
}: LiveDateStripProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const firstMountRef = useRef(true);

  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    const activeBtn = container.querySelector<HTMLButtonElement>(
      `button[data-date-key="${selectedDateKey}"]`,
    );
    if (!activeBtn) return;
    const targetLeft = Math.max(
      0,
      activeBtn.offsetLeft -
        (container.clientWidth - activeBtn.offsetWidth) / 2,
    );
    if (typeof container.scrollTo === 'function') {
      container.scrollTo({
        left: targetLeft,
        behavior: firstMountRef.current ? 'auto' : 'smooth',
      });
    } else {
      container.scrollLeft = targetLeft;
    }
    firstMountRef.current = false;
  }, [selectedDateKey, entries.length]);

  const scrollByStep = (delta: number) => {
    const container = scrollRef.current;
    if (!container) return;
    if (typeof container.scrollBy === 'function') {
      container.scrollBy({ left: delta, behavior: 'smooth' });
    } else {
      container.scrollLeft += delta;
    }
  };

  return (
    <div className="flex w-full min-w-0 max-w-full items-center overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-[#111827]">
      <button
        type="button"
        aria-label="Frühere Spieltage"
        onClick={() => scrollByStep(-260)}
        className="touch-manipulation hidden h-11 w-9 shrink-0 items-center justify-center border-r border-slate-100 text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-950 sm:inline-flex dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white"
      >
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
      </button>

      <LayoutGroup id="live-date-strip">
        <div
          ref={scrollRef}
          role="tablist"
          aria-label="Spieltage nach Datum"
          className="no-scrollbar flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto px-1.5 py-1"
        >
          {entries.map((entry) => {
            const active = entry.dateKey === selectedDateKey;
            const dotTitle = entry.hasLive
              ? 'Live-Begegnung'
              : entry.hasMyTeam
                ? 'Mein Team spielt'
                : undefined;

            return (
              <button
                key={entry.dateKey}
                type="button"
                role="tab"
                data-date-key={entry.dateKey}
                aria-selected={active}
                title={entry.fullLabel}
                onClick={() => onSelectDate(entry.dateKey)}
                className={`relative touch-manipulation inline-flex min-h-[42px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs transition-colors ${
                  active
                    ? 'font-black text-slate-950 dark:text-white'
                    : entry.isToday
                      ? 'font-extrabold text-bvm-crimson hover:bg-slate-50 dark:text-bvm-crimson-accent dark:hover:bg-slate-800/50'
                      : 'font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800/50 dark:hover:text-white'
                }`}
              >
                {entry.hasLive ? (
                  <span
                    className="animate-bvm-pulse h-1.5 w-1.5 shrink-0 rounded-full bg-red-500"
                    title={dotTitle}
                    aria-hidden="true"
                  />
                ) : entry.hasMyTeam ? (
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500"
                    title={dotTitle}
                    aria-hidden="true"
                  />
                ) : null}
                <span className="tabular-nums">{entry.label}</span>
                {active && (
                  <motion.span
                    layoutId="live-date-underline"
                    transition={UNDERLINE_SPRING}
                    className="absolute inset-x-1.5 bottom-0 h-[3px] rounded-full bg-bvm-crimson dark:bg-bvm-red-dark"
                  />
                )}
              </button>
            );
          })}
        </div>
      </LayoutGroup>

      <button
        type="button"
        aria-label="Spätere Spieltage"
        onClick={() => scrollByStep(260)}
        className="touch-manipulation hidden h-11 w-9 shrink-0 items-center justify-center border-l border-slate-100 text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-950 sm:inline-flex dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white"
      >
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
