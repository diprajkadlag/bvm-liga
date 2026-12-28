import { MessageSquareText } from 'lucide-react';
import { useOfficialComments } from '../../context/OfficialCommentsContext';
import { collectTieNotes } from '../../domain/tieNotes';
import type { Tie } from '../../types/domain';

/** Number of remarks and turnier.de comments that wait on the match page. */
export function TieNoteBadge({ tie }: { tie: Tie }) {
  const { comments } = useOfficialComments();
  const count = collectTieNotes(tie).length + (comments[tie.id]?.length ?? 0);
  if (count === 0) return null;

  const label =
    count === 1
      ? '1 Kommentar oder Hinweis'
      : `${count} Kommentare und Hinweise`;
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
      title={label}
    >
      <MessageSquareText className="h-3 w-3" aria-hidden="true" />
      <span className="tabular-nums" aria-hidden="true">
        {count}
      </span>
      <span className="sr-only">{label}</span>
    </span>
  );
}
