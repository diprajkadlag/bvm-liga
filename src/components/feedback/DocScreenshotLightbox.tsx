import { useRef } from 'react';
import { X, ZoomIn } from 'lucide-react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import type { DocScreenshotMeta } from './docContent';

interface DocScreenshotFigureProps {
  shot: DocScreenshotMeta;
  onZoom: (shot: DocScreenshotMeta) => void;
}

export function DocScreenshotFigure({
  shot,
  onZoom,
}: DocScreenshotFigureProps) {
  return (
    <figure className="print-avoid-break mx-auto w-full max-w-[248px] md:mx-0 md:max-w-none">
      <button
        type="button"
        onClick={() => onZoom(shot)}
        aria-label={`Bild vergrößern: ${shot.caption}`}
        className="group press-scale touch-manipulation relative block w-full overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-1 shadow-sm transition-all hover:border-bvm-crimson/60 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bvm-crimson dark:border-slate-700/80 dark:bg-slate-900 dark:hover:border-bvm-crimson-accent"
      >
        {/* The size keeps the place free, so a jump to a chapter ends at this chapter */}
        <img
          src={shot.src}
          alt={shot.alt}
          width={640}
          height={1280}
          loading="lazy"
          decoding="async"
          className="block h-auto w-full rounded-[13px] bg-slate-50 object-cover"
        />
        <span
          aria-hidden="true"
          className="doc-print-hide absolute bottom-2.5 right-2.5 inline-flex h-7 w-7 items-center justify-center rounded-full bg-slate-950/75 text-white shadow-sm backdrop-blur-xs transition-transform group-hover:scale-105"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </span>
      </button>
      <figcaption className="mt-2 px-1 text-center text-[11px] leading-snug text-slate-500 dark:text-slate-400">
        {shot.caption}
      </figcaption>
    </figure>
  );
}

interface DocLightboxModalProps {
  shot: DocScreenshotMeta | null;
  onClose: () => void;
}

export function DocLightboxModal({ shot, onClose }: DocLightboxModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(Boolean(shot), dialogRef, onClose);

  if (!shot) return null;

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={shot.caption}
      onClick={onClose}
      className="doc-print-hide fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/90 p-4 backdrop-blur-xs"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Bild schließen"
        className="press-scale touch-manipulation absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-slate-900/90 text-white shadow-lg transition-colors hover:bg-slate-800"
      >
        <X className="h-5 w-5" aria-hidden="true" />
      </button>

      <div
        className="flex max-h-[90dvh] max-w-[92vw] flex-col items-center gap-3"
        onClick={(e) => e.stopPropagation()}
      >
        <img
          src={shot.src}
          alt={shot.alt}
          className="max-h-[82dvh] max-w-full rounded-2xl border border-white/15 bg-white object-contain shadow-2xl"
        />
        <p className="max-w-md text-center text-xs font-medium text-slate-200">
          {shot.caption}
        </p>
      </div>
    </div>
  );
}
