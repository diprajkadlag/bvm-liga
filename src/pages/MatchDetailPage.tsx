import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  CalendarPlus,
  Check,
  FileDown,
  Loader2,
  Lock,
  Share2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { CaptainToolbar } from '../components/captain/CaptainToolbar';
import { CourtScorerDrawer } from '../components/captain/CourtScorerDrawer';
import { LineupWizardModal } from '../components/captain/LineupWizardModal';
import { OpponentLineupShareModal } from '../components/captain/OpponentLineupShareModal';
import { OpponentLineupPanel } from '../components/match/OpponentLineupPanel';
import { ScorecardCardList } from '../components/match/ScorecardCardList';
import { ScorecardTable } from '../components/match/ScorecardTable';
import { TieScoreboardHero } from '../components/match/TieScoreboardHero';
import { useCaptainAuth } from '../context/CaptainAuthContext';
import { useLeagueData } from '../context/LeagueDataContext';
import {
  buildPublicLiveMatchUrl,
  generateGuestLineupToken,
  mergeGuestLineupIntoDisciplines,
} from '../domain/guestLineup';
import { createEmptyDisciplines } from '../domain/scoring';
import {
  clearGuestLineup,
  publishGuestLineupToken,
  subscribeGuestLineup,
} from '../services/data/guestLineupService';
import { readCaptainGuestToken } from '../services/data/firestoreAuthProof';
import { generateMatchReportPdf } from '../services/pdf/matchReportPdf';
import {
  getDisciplineOrderForTie,
  type DisciplineCode,
  type DisciplineMatch,
  type GuestLineup,
} from '../types/domain';
import { buildSingleTieIcs, downloadIcsFile } from '../utils/icsExport';
import {
  applyAutoSortToDisciplines,
  validateDisciplineLineupFromNames,
} from '../utils/lineupRules';

export function MatchDetailPage() {
  const { tieId } = useParams<{ tieId: string }>();
  const [searchParams] = useSearchParams();
  const guestTokenParam = searchParams.get('guestLineup');

  const {
    loading,
    clubConfig,
    seasonId,
    isArchivedSeason,
    withSeasonParam,
    adapterMode,
    syncStatus,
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
  const [showLineupWizard, setShowLineupWizard] = useState(false);
  const [showOpponentShare, setShowOpponentShare] = useState(false);
  const [guestLineup, setGuestLineup] = useState<GuestLineup | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfFeedback, setPdfFeedback] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const tie = useMemo(
    () => ties.find((t) => t.id === tieId),
    [ties, tieId],
  );

  useEffect(() => {
    if (!tie?.id) {
      setGuestLineup(null);
      return;
    }
    return subscribeGuestLineup(seasonId, tie.id, setGuestLineup);
  }, [seasonId, tie?.id]);

  const team = tie ? teamsById.get(tie.teamId) : undefined;
  const venue = tie ? venuesById.get(tie.venueId) : undefined;
  const playerNameMode = clubConfig?.privacy.playerNameMode ?? 'full';

  const disciplineOrder = useMemo(
    () =>
      tie
        ? getDisciplineOrderForTie(tie, team?.scoringFormat)
        : getDisciplineOrderForTie([]),
    [tie, team?.scoringFormat],
  );
  const scoringFormat =
    team?.scoringFormat ??
    (disciplineOrder.length === 6 ? 'nrw-6-21' : 'nrw-8-21');
  const isMiniFormat = scoringFormat === 'nrw-6-21';

  const normalizedDisciplines = useMemo<DisciplineMatch[]>(() => {
    if (!tie) return [];
    const base = createEmptyDisciplines(scoringFormat);
    return base.map((empty) => {
      const found = tie.disciplines.find((d) => d.code === empty.code);
      return found ?? empty;
    });
  }, [tie, scoringFormat]);

  const { disciplines: mergedDisciplines, opponentSlotsFromGuest } = useMemo(() => {
    if (!tie) {
      return {
        disciplines: [] as DisciplineMatch[],
        opponentSlotsFromGuest: new Set<DisciplineCode>(),
      };
    }
    return mergeGuestLineupIntoDisciplines(
      normalizedDisciplines,
      guestLineup,
      tie.isHome,
      tie.status,
    );
  }, [tie, normalizedDisciplines, guestLineup]);

  const filledLineupCount = useMemo(() => {
    if (!tie) return 0;
    const bvmKey = tie.isHome ? 'homePlayers' : 'awayPlayers';
    return mergedDisciplines.filter((d) =>
      d[bvmKey].every((p) => p.trim().length > 0),
    ).length;
  }, [tie, mergedDisciplines]);

  const liveLineupValidation = useMemo(() => {
    if (!tie || !team || isMiniFormat) return null;
    return validateDisciplineLineupFromNames(
      mergedDisciplines,
      tie.isHome,
      team.number,
      team.id,
      rostersByTeamId,
    );
  }, [tie, team, isMiniFormat, mergedDisciplines, rostersByTeamId]);

  const hasEnteredDisciplineActivity = useMemo(
    () =>
      mergedDisciplines.some(
        (d) =>
          (d.sets && d.sets.length > 0) ||
          (d.outcome && d.outcome !== 'pending'),
      ),
    [mergedDisciplines],
  );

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

  const isGuestMode = Boolean(guestTokenParam);
  const captainCachedGuestToken = readCaptainGuestToken(seasonId, tie.id);
  const activeGuestShareToken = tie.guestLineupToken ?? captainCachedGuestToken;
  const isGuestOpen =
    !isArchivedSeason &&
    tie.status !== 'completed' &&
    tie.status !== 'cancelled';
  const isValidGuestSession =
    isGuestOpen &&
    Boolean(guestTokenParam) &&
    (adapterMode === 'firebase'
      ? Boolean(tie.guestLineupEnabled || tie.guestLineupToken) &&
        guestTokenParam!.length >= 8
      : Boolean(tie.guestLineupToken) &&
        guestTokenParam === tie.guestLineupToken);
  const canEditScores = isUnlocked && !isArchivedSeason && !isGuestMode;

  const handleShare = async () => {
    const shareUrl = buildPublicLiveMatchUrl(tie.id, seasonId);
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${tie.homeTeamName} vs. ${tie.awayTeamName} — Live-Spielstand`,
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
      setPdfFeedback('Live-Link kopiert — nur zum Zuschauen (ohne Bearbeitung).');
      window.setTimeout(() => {
        setCopied(false);
        setPdfFeedback(null);
      }, 3000);
    } catch {
      window.prompt('Live-Link kopieren:', shareUrl);
    }
  };

  const handleOpenOpponentShare = async () => {
    const existingToken = activeGuestShareToken;
    if (!existingToken) {
      const nextToken = generateGuestLineupToken();
      await publishGuestLineupToken(seasonId, tie.id, nextToken);
      await saveTie({
        ...tie,
        disciplines: mergedDisciplines,
        guestLineupToken: adapterMode === 'firebase' ? undefined : nextToken,
        guestLineupEnabled: true,
      });
    } else if (adapterMode === 'firebase' && !tie.guestLineupEnabled) {
      await publishGuestLineupToken(seasonId, tie.id, existingToken);
      await saveTie({
        ...tie,
        disciplines: mergedDisciplines,
        guestLineupEnabled: true,
      });
    }
    setShowOpponentShare(true);
  };

  const handleRevokeGuestToken = async () => {
    await publishGuestLineupToken(seasonId, tie.id, null);
    await saveTie({
      ...tie,
      disciplines: mergedDisciplines,
      guestLineupToken: null,
      guestLineupEnabled: false,
    });
    setPdfFeedback('Gegner-Link gesperrt — Änderungen durch Gegner gestoppt.');
    window.setTimeout(() => setPdfFeedback(null), 4000);
  };

  const handleClearGuestLineup = async () => {
    const nowIso = new Date().toISOString();
    const oppKey = tie.isHome ? 'awayPlayers' : 'homePlayers';
    const hasGuestMarked = opponentSlotsFromGuest.size > 0;
    const clearedDisciplines = mergedDisciplines.map((d) => {
      if (hasGuestMarked && !opponentSlotsFromGuest.has(d.code)) {
        return d;
      }
      return {
        ...d,
        [oppKey]: d[oppKey].map(() => ''),
        updatedAt: nowIso,
      };
    });
    await clearGuestLineup(seasonId, tie);
    setGuestLineup(null);
    await saveTie({
      ...tie,
      disciplines: clearedDisciplines,
    });
    setPdfFeedback(
      'Gegner-Aufstellung geleert (auf allen Geräten synchronisiert).',
    );
    window.setTimeout(() => setPdfFeedback(null), 4000);
  };

  const handleResetMatchTestData = async () => {
    const nowIso = new Date().toISOString();
    const clearedDisciplines = createEmptyDisciplines(scoringFormat).map(
      (d) => ({
        ...d,
        updatedAt: nowIso,
      }),
    );
    await clearGuestLineup(seasonId, tie);
    await publishGuestLineupToken(seasonId, tie.id, null);
    setGuestLineup(null);
    await saveTie({
      ...tie,
      status: 'scheduled',
      tieWalkover: null,
      guestLineupToken: null,
      guestLineupEnabled: false,
      disciplines: clearedDisciplines,
    });
    setPdfFeedback(
      'Begegnung zurückgesetzt (Spielstände, Spieler & Gegner-Link auf allen Geräten geleert).',
    );
    window.setTimeout(() => setPdfFeedback(null), 4500);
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
        tie: { ...tie, disciplines: mergedDisciplines },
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
    ? mergedDisciplines.find((d) => d.code === editingCode) ?? null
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

          {/* Hide Captain unlock button completely when opened via Opponent Lineup-Only link */}
          {!isGuestMode &&
            (isArchivedSeason ? (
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
            ))}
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

      {/* Opponent Lineup-Only Panel (shown strictly when ?guestLineup=... is in URL) */}
      {isGuestMode && guestTokenParam && (
        <OpponentLineupPanel
          tie={tie}
          seasonId={seasonId}
          guestToken={guestTokenParam}
          isValidToken={isValidGuestSession}
          existingGuestLineup={guestLineup}
          disciplines={mergedDisciplines}
          onSubmitted={(next) => setGuestLineup(next)}
        />
      )}

      {/* Broadcast Scoreboard Hero */}
      <TieScoreboardHero
        tie={{ ...tie, disciplines: mergedDisciplines }}
        team={team}
        venue={venue}
      />

      {/* Captain Toolbar (when unlocked on active season, never in guest mode) */}
      {canEditScores && (
        <CaptainToolbar
          tie={{ ...tie, disciplines: mergedDisciplines }}
          filledLineupCount={filledLineupCount}
          guestLinkActive={Boolean(
            tie.guestLineupEnabled || activeGuestShareToken,
          )}
          guestSubmitted={Boolean(guestLineup)}
          onOpenLineupWizard={() => setShowLineupWizard(true)}
          onOpenOpponentShare={() => void handleOpenOpponentShare()}
          onShareLiveLink={() => void handleShare()}
          onResetMatch={handleResetMatchTestData}
          onUpdateTie={async (next) => {
            if (
              next.status === 'completed' &&
              (tie.guestLineupEnabled || activeGuestShareToken)
            ) {
              await publishGuestLineupToken(seasonId, tie.id, null);
              await saveTie({
                ...next,
                guestLineupToken: null,
                guestLineupEnabled: false,
              });
              return;
            }
            await saveTie(next);
          }}
          onExportJson={exportTiesJson}
          onImportJson={importTiesJson}
          onResetLocal={resetLocalOverrides}
        />
      )}

      {/* Permanent Cloud Sync Error Banner (missing PIN token or Firestore rules) */}
      {canEditScores && syncStatus === 'sync_error' && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <div className="flex min-w-0 flex-1 items-start gap-2">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>
              <strong>Cloud-Sync abgelehnt:</strong> Bitte Team-PIN erneut
              eingeben oder die Firestore-Regeln in der Firebase Console prüfen.
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              lock();
              openPinModal(tie.teamId);
            }}
            className="press-scale touch-manipulation inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl bg-rose-700 px-3 text-xs font-bold text-white hover:bg-rose-800"
          >
            <span>PIN neu eingeben</span>
          </button>
        </div>
      )}

      {/* Non-blocking "Still Geplant" Reminder so scored ties appear in Live tab */}
      {canEditScores &&
        tie.status === 'scheduled' &&
        hasEnteredDisciplineActivity && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
          >
            <div className="flex min-w-0 flex-1 items-start gap-2">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300"
                aria-hidden="true"
              />
              <span>
                Ergebnisse eingetragen, aber Status ist noch{' '}
                <strong>„Geplant“</strong> — auf <strong>„Live“</strong>{' '}
                schalten, damit die Begegnung im Live-Tab erscheint.
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                void saveTie({
                  ...tie,
                  disciplines: mergedDisciplines,
                  status: 'live',
                })
              }
              className="press-scale touch-manipulation inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl bg-red-600 px-3 text-xs font-bold text-white hover:bg-red-700"
            >
              <span>Auf Live schalten</span>
            </button>
          </div>
        )}

      {/* Non-blocking BLV-NRW Lineup Compliance Warning (Captain only) */}
      {canEditScores &&
        liveLineupValidation &&
        (liveLineupValidation.errors.length > 0 ||
          liveLineupValidation.warnings.length > 0) && (
          <div
            role="alert"
            className={`flex flex-wrap items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-xs ${
              liveLineupValidation.errors.length > 0
                ? 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200'
                : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
            }`}
          >
            <div className="flex min-w-0 flex-1 items-start gap-2">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <div className="font-black">
                  {liveLineupValidation.errors.length > 0
                    ? `BLV-NRW Hinweis: ${liveLineupValidation.errors.length} Aufstellungsfehler`
                    : 'BLV-NRW Hinweis zur Aufstellung'}
                </div>
                <ul className="space-y-0.5 font-medium">
                  {[
                    ...liveLineupValidation.errors,
                    ...liveLineupValidation.warnings,
                  ].map((issue, idx) => (
                    <li key={`${issue.code}-${idx}`}>{issue.message}</li>
                  ))}
                </ul>
              </div>
            </div>

            {team &&
              liveLineupValidation.errors.some(
                (i) => i.code === 'hd_order' || i.code === 'he_order',
              ) && (
                <button
                  type="button"
                  onClick={async () => {
                    const sorted = applyAutoSortToDisciplines(
                      mergedDisciplines,
                      tie.isHome,
                      team.id,
                      rostersByTeamId,
                    );
                    await saveTie({ ...tie, disciplines: sorted });
                    setPdfFeedback(
                      'HD & HE automatisch nach BLV-NRW sortiert.',
                    );
                    window.setTimeout(() => setPdfFeedback(null), 4000);
                  }}
                  className="press-scale touch-manipulation inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl bg-slate-950 px-3 text-xs font-bold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Auto-Sortieren</span>
                </button>
              )}
          </div>
        )}

      {/* Discipline Scorecard Section */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            Spielbericht · {disciplineOrder.length} Disziplinen
          </h2>
          {canEditScores && (
            <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              Auf „Zählen“ tippen
            </span>
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block">
          <ScorecardTable
            disciplines={mergedDisciplines}
            playerNameMode={playerNameMode}
            editable={canEditScores}
            isHomeBvm={tie.isHome}
            opponentSlotsFromGuest={opponentSlotsFromGuest}
            onEditDiscipline={(code) => setEditingCode(code)}
          />
        </div>

        {/* Mobile Stacked Cards */}
        <div className="md:hidden">
          <ScorecardCardList
            disciplines={mergedDisciplines}
            playerNameMode={playerNameMode}
            editable={canEditScores}
            isHomeBvm={tie.isHome}
            opponentSlotsFromGuest={opponentSlotsFromGuest}
            onEditDiscipline={(code) => setEditingCode(code)}
          />
        </div>
      </section>

      {/* One-Handed Captain Live Scorer Bottom Sheet */}
      <AnimatePresence>
        {editingDiscipline && canEditScores && (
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
                { ...tie, disciplines: mergedDisciplines },
                nextDiscipline.code,
                nextDiscipline,
              );
            }}
            onClose={() => setEditingCode(null)}
          />
        )}
      </AnimatePresence>

      {/* Senior-Friendly 8-Match Lineup Wizard */}
      <AnimatePresence>
        {showLineupWizard && canEditScores && (
          <LineupWizardModal
            key="lineup-wizard"
            disciplines={mergedDisciplines}
            homeTeamName={tie.homeTeamName}
            awayTeamName={tie.awayTeamName}
            opponentName={tie.opponentName}
            isHomeBvm={tie.isHome}
            bvmTeam={team}
            allTeams={teams}
            rostersByTeamId={rostersByTeamId}
            opponentSlotsFromGuest={opponentSlotsFromGuest}
            onSaveAll={async (nextDisciplines) => {
              await saveTie({
                ...tie,
                disciplines: nextDisciplines,
              });
              setPdfFeedback(
                `Aufstellung für alle ${disciplineOrder.length} Disziplinen gespeichert.`,
              );
              window.setTimeout(() => setPdfFeedback(null), 4000);
            }}
            onClose={() => setShowLineupWizard(false)}
          />
        )}
      </AnimatePresence>

      {/* Opponent Lineup-Only Share Modal */}
      <AnimatePresence>
        {showOpponentShare && canEditScores && activeGuestShareToken && (
          <OpponentLineupShareModal
            key="opponent-share"
            tie={tie}
            seasonId={seasonId}
            token={activeGuestShareToken}
            guestLineup={guestLineup}
            onClearGuestLineup={handleClearGuestLineup}
            onRevokeToken={handleRevokeGuestToken}
            onClose={() => setShowOpponentShare(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
