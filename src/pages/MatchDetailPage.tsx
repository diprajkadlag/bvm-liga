import { useMemo, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { Link, useParams } from 'react-router-dom';
import {
  Archive,
  ArrowLeft,
  CalendarPlus,
  Check,
  FileDown,
  Loader2,
  Lock,
  Share2,
  ShieldCheck,
} from 'lucide-react';
import { CaptainToolbar } from '../components/captain/CaptainToolbar';
import { CourtScorerDrawer } from '../components/captain/CourtScorerDrawer';
import { ScorecardCardList } from '../components/match/ScorecardCardList';
import { ScorecardTable } from '../components/match/ScorecardTable';
import { TieScoreboardHero } from '../components/match/TieScoreboardHero';
import { useCaptainAuth } from '../context/CaptainAuthContext';
import { useLeagueData } from '../context/LeagueDataContext';
import { createEmptyDisciplines } from '../domain/scoring';
import { generateMatchReportPdf } from '../services/pdf/matchReportPdf';
import type { DisciplineCode, DisciplineMatch } from '../types/domain';
import { buildSingleTieIcs, downloadIcsFile } from '../utils/icsExport';

export function MatchDetailPage() {
  const { tieId } = useParams<{ tieId: string }>();
  const {
    loading,
    clubConfig,
    seasonId,
    isArchivedSeason,
    withSeasonParam,
    ties,
    teams,
    teamsById,
    venuesById,
    rostersByTeamId,
    saveTie,
    saveDiscipline,
    exportTiesJson,
    importTiesJson,
    resetLocalOverrides,
  } = useLeagueData();
  const { isUnlocked, openPinModal, lock } = useCaptainAuth();

  const [editingCode, setEditingCode] = useState<DisciplineCode | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfFeedback, setPdfFeedback] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const tie = useMemo(
    () => ties.find((t) => t.id === tieId),
    [ties, tieId],
  );

  const team = tie ? teamsById.get(tie.teamId) : undefined;
  const venue = tie ? venuesById.get(tie.venueId) : undefined;
  const playerNameMode = clubConfig?.privacy.playerNameMode ?? 'full';

  const normalizedDisciplines = useMemo<DisciplineMatch[]>(() => {
    if (!tie) return [];
    const base = createEmptyDisciplines();
    return base.map((empty) => {
      const found = tie.disciplines.find((d) => d.code === empty.code);
      return found ?? empty;
    });
  }, [tie]);

  if (loading) {
    return (
      <div className="space-y-4" aria-hidden="true">
        <div className="h-10 w-48 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
        <div className="h-[240px] animate-pulse rounded-2xl bg-slate-900" />
        <div className="h-[340px] animate-pulse rounded-2xl bg-white dark:bg-[#111827]" />
      </div>
    );
  }

  if (!tie) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-[#111827]">
        <h1 className="text-lg font-bold text-slate-900 dark:text-white">
          Begegnung nicht gefunden
        </h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Der Link ist ungültig oder diese Begegnung existiert nicht mehr.
        </p>
        <Link
          to={withSeasonParam('/spielplan')}
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white dark:bg-white dark:text-slate-950"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Zum Spielplan
        </Link>
      </div>
    );
  }

  const buildShareUrl = () => {
    const url = new URL(window.location.href);
    const [hashPath, hashQuery = ''] = (url.hash || `#/match/${tie.id}`).split('?');
    const params = new URLSearchParams(hashQuery);
    params.set('season', seasonId);
    url.hash = `${hashPath}?${params.toString()}`;
    return url.toString();
  };

  const handleShare = async () => {
    const shareUrl = buildShareUrl();
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${tie.homeTeamName} vs. ${tie.awayTeamName} — BVM Liga`,
          url: shareUrl,
        });
        return;
      } catch {
        // Fall through to clipboard copy if user dismissed native share
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Link kopieren:', shareUrl);
    }
  };

  const handleExportIcs = () => {
    const ics = buildSingleTieIcs({
      tie,
      team,
      venue,
      seasonId,
    });
    const filename = `bvm-liga-${tie.id}.ics`;
    downloadIcsFile(filename, ics);
    setPdfFeedback(`Kalendertermin gespeichert: ${filename}`);
    window.setTimeout(() => setPdfFeedback(null), 4000);
  };

  const handleExportPdf = async () => {
    if (!clubConfig) return;
    setPdfLoading(true);
    setPdfFeedback(null);
    try {
      const filename = await generateMatchReportPdf({
        tie: { ...tie, disciplines: normalizedDisciplines },
        team,
        venue,
        clubConfig,
      });
      setPdfFeedback(`PDF erstellt: ${filename}`);
      window.setTimeout(() => setPdfFeedback(null), 4000);
    } catch (err) {
      setPdfFeedback(
        err instanceof Error
          ? `PDF-Fehler: ${err.message}`
          : 'PDF konnte nicht erstellt werden.',
      );
    } finally {
      setPdfLoading(false);
    }
  };

  const editingDiscipline = editingCode
    ? normalizedDisciplines.find((d) => d.code === editingCode) ?? null
    : null;

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <Link
          to={withSeasonParam(`/spielplan?team=${tie.teamId}`)}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Spielplan</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleShare()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                <span>Kopiert</span>
              </>
            ) : (
              <>
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Teilen</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleExportIcs}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <CalendarPlus className="h-3.5 w-3.5 text-bvm-crimson dark:text-bvm-crimson-accent" aria-hidden="true" />
            <span>In Kalender speichern (.ics)</span>
          </button>

          <button
            type="button"
            disabled={pdfLoading}
            onClick={() => void handleExportPdf()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-bvm-crimson px-3.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-bvm-crimson-hover disabled:opacity-60 dark:bg-bvm-crimson-dark dark:hover:bg-red-800"
          >
            {pdfLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Spielbericht als PDF</span>
          </button>

          {isArchivedSeason ? (
            <span
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
              aria-label="Archivierte Saison — schreibgeschützt"
            >
              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Archiv · Schreibgeschützt</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => (isUnlocked ? lock() : openPinModal(tie.teamId))}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                isUnlocked
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              {isUnlocked ? (
                <>
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sperren</span>
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Live-Eingabe</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {pdfFeedback && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
        >
          {pdfFeedback}
        </div>
      )}

      {/* Broadcast Scoreboard Hero */}
      <TieScoreboardHero tie={tie} team={team} venue={venue} />

      {/* Captain Toolbar (when unlocked on active season) */}
      {isUnlocked && !isArchivedSeason && (
        <CaptainToolbar
          tie={{ ...tie, disciplines: normalizedDisciplines }}
          onUpdateTie={async (next) => {
            await saveTie(next);
          }}
          onExportJson={exportTiesJson}
          onImportJson={importTiesJson}
          onResetLocal={resetLocalOverrides}
        />
      )}

      {/* 8-Discipline Scorecard Section */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            Spielbericht · 8 Disziplinen
          </h2>
          {isUnlocked && (
            <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              Zum Eingeben antippen
            </span>
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block">
          <ScorecardTable
            disciplines={normalizedDisciplines}
            playerNameMode={playerNameMode}
            editable={isUnlocked}
            onEditDiscipline={(code) => setEditingCode(code)}
          />
        </div>

        {/* Mobile Stacked Cards */}
        <div className="md:hidden">
          <ScorecardCardList
            disciplines={normalizedDisciplines}
            playerNameMode={playerNameMode}
            editable={isUnlocked}
            onEditDiscipline={(code) => setEditingCode(code)}
          />
        </div>
      </section>

      {/* One-Handed Captain Live Scorer Bottom Sheet */}
      <AnimatePresence>
        {editingDiscipline && !isArchivedSeason && (
          <CourtScorerDrawer
            key={editingDiscipline.code}
            discipline={editingDiscipline}
            homeTeamName={tie.homeTeamName}
            awayTeamName={tie.awayTeamName}
            isHomeBvm={tie.isHome}
            bvmTeam={team}
            allTeams={teams}
            rostersByTeamId={rostersByTeamId}
            onSave={async (nextDiscipline) => {
              await saveDiscipline(
                { ...tie, disciplines: normalizedDisciplines },
                nextDiscipline.code,
                nextDiscipline,
              );
            }}
            onClose={() => setEditingCode(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
