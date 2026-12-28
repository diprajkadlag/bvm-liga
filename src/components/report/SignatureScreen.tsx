import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, Eraser, X } from 'lucide-react';
import {
  PIXELS_PER_UNIT,
  hasEnoughInk,
  signatureBounds,
  signatureToSvgPath,
  type Signature,
} from '../../domain/signature';
import { useDialogA11y } from '../../hooks/useDialogA11y';

interface SignatureScreenProps {
  /** Who signs, e.g. "Mannschaftsführer Heimmannschaft" */
  role: string;
  teamName: string;
  /** The result that the captain confirms */
  summary: string;
  onCancel: () => void;
  onDone: (signature: Signature) => void;
}

/** Below this width (pixels) an upright screen is a phone in one hand. */
const PHONE_WIDTH = 640;
/** Points that are closer than this add nothing to the line. */
const MIN_STEP = 0.003;
/** A finger that moves less than this only holds the phone. */
const RESTING_SIZE = 0.05;

interface ActiveStroke {
  points: number[];
  /** Another finger came while this one was on the glass. */
  isOvertaken: boolean;
}

function isResting({ points, isOvertaken }: ActiveStroke): boolean {
  const size = signatureBounds([points]);
  return (
    isOvertaken && size !== null && Math.max(size.width, size.height) < RESTING_SIZE
  );
}

/**
 * The part of the page that is on the screen. It is smaller than the window
 * while the page is enlarged, and the pad must fit into it: a finger on the
 * pad cannot move the page.
 */
const readViewport = () => {
  const view = window.visualViewport;
  return {
    left: view?.offsetLeft ?? 0,
    top: view?.offsetTop ?? 0,
    width: view?.width ?? window.innerWidth,
    height: view?.height ?? window.innerHeight,
    zoom: view?.scale ?? 1,
  };
};

function useViewport() {
  const [viewport, setViewport] = useState(readViewport);
  useEffect(() => {
    const update = () => setViewport(readViewport());
    const view = window.visualViewport;
    window.addEventListener('resize', update);
    view?.addEventListener('resize', update);
    view?.addEventListener('scroll', update);
    return () => {
      window.removeEventListener('resize', update);
      view?.removeEventListener('resize', update);
      view?.removeEventListener('scroll', update);
    };
  }, []);
  return viewport;
}

/**
 * Android can hide the browser bars and turn the screen, even when the phone
 * is locked to the upright position. iPhones do not allow it. There, the
 * content is turned instead (see `turned` below).
 */
async function openLandscapeFullscreen(element: HTMLElement): Promise<void> {
  try {
    await element.requestFullscreen({ navigationUI: 'hide' });
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (orientation: 'landscape') => Promise<void>;
    };
    await orientation.lock?.('landscape');
  } catch {
    // Not supported: the screen works in its normal size as well
  }
}

/** Full-screen pad on which a captain signs with a finger, a pen or a mouse. */
export function SignatureScreen({
  role,
  teamName,
  summary,
  onCancel,
  onDone,
}: SignatureScreenProps) {
  const screenRef = useRef<HTMLDivElement>(null);
  const padRef = useRef<HTMLDivElement>(null);
  const currentPathRef = useRef<SVGPathElement>(null);
  /** Strokes of all fingers that are on the glass now, by pointer ID. */
  const activeStrokes = useRef(new Map<number, ActiveStroke>());
  const usesPen = useRef(false);
  const [strokes, setStrokes] = useState<number[][]>([]);
  const [padSize, setPadSize] = useState({ width: 0, height: 0 });
  const viewport = useViewport();

  const cancel = () => {
    if (strokes.length > 0 && !window.confirm('Unterschrift verwerfen?')) return;
    onCancel();
  };
  useDialogA11y(true, screenRef, cancel);

  // A signature needs width: on an upright phone the content lies on its side
  const turned =
    viewport.height > viewport.width &&
    viewport.width * viewport.zoom < PHONE_WIDTH;

  useEffect(() => {
    const element = screenRef.current;
    const isTouchDevice = window.matchMedia?.('(pointer: coarse)').matches;
    if (!element?.requestFullscreen || !isTouchDevice) return;
    void openLandscapeFullscreen(element);
    return () => {
      screen.orientation?.unlock?.();
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    const pad = padRef.current;
    if (!pad || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      setPadSize({ width, height });
    });
    observer.observe(pad);
    return () => observer.disconnect();
  }, []);

  // Pixels per unit. After a turn of the phone it shrinks until all ink fits.
  const ink = signatureBounds(strokes);
  const scale =
    Math.min(
      PIXELS_PER_UNIT,
      ink ? padSize.width / (ink.x + ink.width) : Infinity,
      ink ? padSize.height / (ink.y + ink.height) : Infinity,
    ) || PIXELS_PER_UNIT;

  const addPoint = (event: PointerEvent, { points }: ActiveStroke) => {
    const box = padRef.current?.getBoundingClientRect();
    if (!box) return;
    const [left, top] = turned
      ? [event.clientY - box.top, box.right - event.clientX]
      : [event.clientX - box.left, event.clientY - box.top];
    // A finger can leave the pad in the middle of a stroke
    const toUnits = (pixels: number, limit: number) =>
      Math.round((Math.min(Math.max(pixels, 0), limit) / scale) * 1e4) / 1e4;
    const x = toUnits(left, padSize.width);
    const y = toUnits(top, padSize.height);
    if (points.length > 0) {
      const step = Math.hypot(x - points.at(-2)!, y - points.at(-1)!);
      if (step < MIN_STEP) return;
    }
    points.push(x, y);
  };

  // React does not render while a finger moves: the line must not lag behind
  const drawActiveStrokes = () => {
    const visible = [...activeStrokes.current.values()]
      .filter((stroke) => !isResting(stroke))
      .map((stroke) => stroke.points);
    currentPathRef.current?.setAttribute(
      'd',
      signatureToSvgPath(visible, scale),
    );
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const active = activeStrokes.current;
    const isPen = event.pointerType === 'pen';
    // Next to a pen, everything else on the glass is the hand
    if (isPen && !usesPen.current) active.clear();
    usesPen.current ||= isPen;
    if (usesPen.current && !isPen) return;

    for (const stroke of active.values()) stroke.isOvertaken = true;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const stroke: ActiveStroke = { points: [], isOvertaken: false };
    active.set(event.pointerId, stroke);
    addPoint(event.nativeEvent, stroke);
    drawActiveStrokes();
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const stroke = activeStrokes.current.get(event.pointerId);
    if (!stroke) return;
    // Phones measure more often than they redraw: take all points in between
    const between = event.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const point of between.length > 0 ? between : [event.nativeEvent]) {
      addPoint(point, stroke);
    }
    drawActiveStrokes();
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const stroke = activeStrokes.current.get(event.pointerId);
    if (!stroke) return;
    activeStrokes.current.delete(event.pointerId);
    drawActiveStrokes();
    if (!isResting(stroke)) setStrokes((all) => [...all, stroke.points]);
  };

  // The phone takes a touch back when it was the ball of the hand
  const handlePointerCancel = (event: ReactPointerEvent<HTMLDivElement>) => {
    activeStrokes.current.delete(event.pointerId);
    drawActiveStrokes();
  };

  const buttonClass =
    'touch-manipulation inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-bold disabled:opacity-40';

  return createPortal(
    <div
      ref={screenRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="signature-title"
      className="fixed inset-0 z-[60] touch-none select-none overflow-hidden bg-slate-100 dark:bg-slate-950"
      onContextMenu={(event) => event.preventDefault()}
    >
      <div
        className="flex flex-col"
        style={{
          position: 'absolute',
          top: viewport.top,
          left: viewport.left + (turned ? viewport.width : 0),
          width: turned ? viewport.height : viewport.width,
          height: turned ? viewport.width : viewport.height,
          transform: turned ? 'rotate(90deg)' : undefined,
          transformOrigin: 'top left',
          padding:
            '8px max(16px, env(safe-area-inset-right), env(safe-area-inset-bottom)) 12px max(16px, env(safe-area-inset-left), env(safe-area-inset-top))',
        }}
      >
        <div className="flex items-center gap-2 pb-2">
          <button
            type="button"
            onClick={cancel}
            aria-label="Abbrechen"
            className={`${buttonClass} border border-slate-300 bg-white !px-3 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200`}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
          <div className="min-w-0 flex-1">
            <h2
              id="signature-title"
              className="text-sm leading-tight font-black text-slate-950 dark:text-white"
            >
              Unterschrift {teamName}
            </h2>
            <p className="text-xs leading-tight text-slate-600 dark:text-slate-300">
              {summary}
            </p>
          </div>
          <button
            type="button"
            disabled={strokes.length === 0}
            onClick={() => {
              usesPen.current = false;
              setStrokes([]);
            }}
            className={`${buttonClass} border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200`}
          >
            <Eraser className="h-4 w-4" aria-hidden="true" />
            <span>Löschen</span>
          </button>
          <button
            type="button"
            disabled={!hasEnoughInk(strokes)}
            onClick={() =>
              onDone({ strokes, signedAt: new Date().toISOString() })
            }
            className={`${buttonClass} bg-emerald-700 text-white hover:bg-emerald-800`}
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>Fertig</span>
          </button>
        </div>

        <div
          ref={padRef}
          data-testid="signature-pad"
          className="relative min-h-0 flex-1 cursor-crosshair touch-none overflow-hidden rounded-2xl border border-slate-300 bg-white text-slate-950 dark:border-slate-600"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
        >
          <div className="pointer-events-none absolute inset-x-6 bottom-[22%] border-b-2 border-slate-300" />
          <p className="pointer-events-none absolute inset-x-6 bottom-[22%] translate-y-[calc(100%+6px)] text-center text-xs text-slate-500">
            {role}
          </p>
          {strokes.length === 0 && (
            <p className="pointer-events-none absolute inset-x-6 top-4 text-center text-xs text-slate-500">
              Mit dem Finger auf der Linie unterschreiben
            </p>
          )}
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full"
            fill="none"
            stroke="currentColor"
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d={signatureToSvgPath(strokes, scale)} />
            <path ref={currentPathRef} />
          </svg>
        </div>
      </div>
    </div>,
    document.body,
  );
}
