import {
  signatureBounds,
  signatureToSvgPath,
  type Signature,
} from '../../domain/signature';

const SCALE = 100;
const MARGIN = 5;

export function SignaturePreview({
  signature,
  label,
}: {
  signature: Signature;
  label: string;
}) {
  const bounds = signatureBounds(signature.strokes);
  if (!bounds) return null;
  const viewBox = [
    bounds.x * SCALE - MARGIN,
    bounds.y * SCALE - MARGIN,
    bounds.width * SCALE + 2 * MARGIN,
    bounds.height * SCALE + 2 * MARGIN,
  ].join(' ');
  return (
    <svg viewBox={viewBox} role="img" aria-label={label} className="h-14 w-full">
      <path
        d={signatureToSvgPath(signature.strokes, SCALE)}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
