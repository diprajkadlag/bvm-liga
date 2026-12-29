import { ExternalLink } from 'lucide-react';
import { useOfficialComments } from '../../context/OfficialCommentsContext';
import { formatGermanDate, formatGermanTime } from '../../domain/timezone';

/** All comments below a match on turnier.de in full length, newest first. */
export function OfficialCommentList({ tieId }: { tieId: string }) {
  const { comments, matchUrl } = useOfficialComments();
  const matchNumber = tieId.match(/-m(\d+)$/)?.[1];

  return (
    <div className="space-y-2">
      <ol className="space-y-2">
        {(comments[tieId] ?? []).map((comment) => (
          <li
            key={`${comment.postedAt}-${comment.text}`}
            className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 sm:py-2.5 dark:border-slate-800 dark:bg-slate-900/50"
          >
            <p className="whitespace-pre-line break-words text-xs leading-relaxed text-slate-800 dark:text-slate-200">
              {comment.text}
            </p>
            <p className="mt-1.5 text-2xs text-slate-500 dark:text-slate-400">
              <span className="font-bold">{comment.author}</span>
              {' · '}
              <time dateTime={comment.postedAt} className="tabular-nums">
                {formatGermanDate(comment.postedAt)},{' '}
                {formatGermanTime(comment.postedAt)}
              </time>
            </p>
          </li>
        ))}
      </ol>
      {matchNumber && (
        <a
          href={`${matchUrl}${matchNumber}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[32px] items-center gap-1 px-1 text-2xs font-bold text-slate-600 hover:text-slate-950 hover:underline dark:text-slate-400 dark:hover:text-white"
        >
          <span>Begegnung auf turnier.de öffnen</span>
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
      )}
    </div>
  );
}
