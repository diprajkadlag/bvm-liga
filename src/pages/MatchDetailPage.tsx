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
  PenLine,
  Share2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { CaptainToolbar } from '../components/captain/CaptainToolbar';
import { CourtScorerDrawer } from '../components/captain/CourtScorerDrawer';
import { LineupWizardModal } from '../components/captain/LineupWizardModal';
import { OpponentLineupShareModal } from '../components/captain/OpponentLineupShareModal';
import { OpponentLineupPanel } from '../components/match/OpponentLineupPanel';
import { DataErrorCard } from '../components/layout/DataErrorCard';
import { OfficialCommentList } from '../components/match/OfficialCommentList';
import { ScorecardCardList } from '../components/match/ScorecardCardList';
import { ScorecardTable } from '../components/match/ScorecardTable';
import { TieScoreboardHero } from '../components/match/TieScoreboardHero';
import { MatchReportModal } from '../components/report/MatchReportModal';
import { useCaptainAuth } from '../context/CaptainAuthContext';
import { useLeagueData } from '../context/LeagueDataContext';
import { useOfficialComments } from '../context/OfficialCommentsContext';
import { summarizeTie } from '../domain/aggregation';
import {
  buildPublicLiveMatchUrl,
  generateGuestLineupToken,
  mergeGuestLineupIntoDisciplines,
} from '../domain/guestLineup';
import { buildReportContent } from '../domain/matchReport';
import { createEmptyDisciplines } from '../domain/scoring';
import {
  clearGuestLineup,
  publishGuestLineupToken,
  subscribeGuestLineup,
} from '../services/data/guestLineupService';
import { readCaptainGuestToken } from '../services/data/firestoreAuthProof';
import { readWaitingEntries } from '../services/data/offlineQueue';
import { useOpponentPlayers } from '../hooks/useOpponentPlayers';
import { createReportFile } from '../services/report/createReportFile';
import { getReportState, loadReport } from '../services/report/reportStorage';
import {
  BUNDESLIGA_FORMAT,
  getDisciplineOrderForTie,
  isBundesligaTie,
  type DisciplineCode,
  type DisciplineMatch,
  type GuestLineup,
} from '../types/domain';
import { downloadFile } from '../utils/downloadFile';
import { buildSingleTieIcs, downloadIcsFile } from '../utils/icsExport';
import {
  applyAutoSortToDisciplines,
  validateDisciplineLineupFromNames,
} from '../utils/lineupRules';
import { shareOrCopyLink } from '../utils/shareLink';

export function MatchDetailPage() {
  const { tieId } = useParams<{ tieId: string }>();
  const [searchParams] = useSearchParams();
  const guestTokenParam = searchParams.get('guestLineup');

  const {
    loading,
    error,
    reload,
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
    resetTie,
    exportTiesJson,
    importTiesJson,
    resetLocalOverrides,
  } = useLeagueData();
  const { isUnlocked, openPinModal, lock } = useCaptainAuth();
  const { comments } = useOfficialComments();

  const [editingCode, setEditingCode] = useState<DisciplineCode | null>(null);
  const [showLineupWizard, setShowLineupWizard] = useState(false);
  const [showOpponentShare, setShowOpponentShare] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [guestLineup, setGuestLineup] = useState<GuestLineup | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfFeedback, setPdfFeedback] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Each message stays for 4 seconds, also when another one came just before it
  useEffect(() => {
    if (!pdfFeedback) return;
    const timer = window.setTimeout(() => setPdfFeedback(null), 4000);
    return () => window.clearTimeout(timer);
  }, [pdfFeedback]);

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
    (disciplineOrder.length === 6
      ? 'nrw-6-21'
      : tie && isBundesligaTie(tie)
        ? BUNDESLIGA_FORMAT
        : 'nrw-8-21');
  const isBundesliga = scoringFormat === BUNDESLIGA_FORMAT;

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

  // Not after the end of a match: the ranks of today say nothing about it, and
  // nobody can change its lineup any more. The rules of BLV-NRW do not count in
  // the Bundesliga.
  const isLineupChecked =
    !isBundesliga &&
    tie?.status !== 'completed' &&
    tie?.status !== 'cancelled';
  const liveLineupValidation = useMemo(() => {
    if (!tie || !team || !isLineupChecked) return null;
    return validateDisciplineLineupFromNames(
      mergedDisciplines,
      tie.isHome,
      team.number,
      team.id,
      rostersByTeamId,
      teams,
    );
  }, [tie, team, isLineupChecked, mergedDisciplines, rostersByTeamId, teams]);

  // The tie as it is on the screen, with the lineup from the opponent link
  const mergedTie = useMemo(
    () => tie && { ...tie, disciplines: mergedDisciplines },
    [tie, mergedDisciplines],
  );

  // Read again when the report dialog closes: it can hold new signatures
  const reportState = useMemo(
    () =>
      mergedTie && !showReport
        ? getReportState({
            tie: mergedTie,
            team,
            venue,
            rosters: rostersByTeamId.values(),
          })
        : 'open',
    [mergedTie, team, venue, rostersByTeamId, showReport],
  );

  const canEditScores =
    isUnlocked && !isArchivedSeason && !guestTokenParam;
  const opponentPlayers = useOpponentPlayers(tie?.opponentName, canEditScores);

  // The app counts sets to 21 only. In the Bundesliga the results come from the
  // official pages alone.
  const canCount = canEditScores && !isBundesliga;

  // Halls often have no network. Loading the PDF library early puts it into
  // the offline storage before the captain needs it.
  useEffect(() => {
    if (canEditScores) void import('jspdf').catch(() => {});
  }, [canEditScores]);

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
      <div className="min-h-[100dvh] space-y-4" aria-hidden="true">
        <div className="h-10 w-48 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
        <div className="h-[240px] animate-pulse rounded-2xl bg-slate-900" />
        <div className="h-[340px] animate-pulse rounded-2xl bg-white dark:bg-[#111827]" />
      </div>
    );
  }

  if (error) {
    return <DataErrorCard message={error} onRetry={() => void reload()} />;
  }

  if (!tie || !mergedTie) {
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
  const isGuestLinkOpen = Boolean(
    tie.guestLineupEnabled || tie.guestLineupToken,
  );
  const activeGuestShareToken =
    tie.guestLineupToken ?? readCaptainGuestToken(seasonId, tie.id);
  const isGuestOpen =
    !isArchivedSeason &&
    tie.status !== 'completed' &&
    tie.status !== 'cancelled';
  const isValidGuestSession =
    isGuestOpen &&
    Boolean(guestTokenParam) &&
    (adapterMode === 'firebase'
      ? isGuestLinkOpen && guestTokenParam!.length >= 8
      : Boolean(tie.guestLineupToken) &&
        guestTokenParam === tie.guestLineupToken);
  // Before the first answer of the database nobody knows if the link is open
  const isGuestLinkUnknown =
    isGuestOpen &&
    adapterMode === 'firebase' &&
    !isGuestLinkOpen &&
    syncStatus !== 'synced_live';

  const { decidedDisciplines } = summarizeTie(mergedTie);
  const isWithoutDetails =
    isBundesliga &&
    tie.status === 'completed' &&
    !tie.tieWalkover &&
    decidedDisciplines === 0;
  const isReportReady =
    canEditScores && decidedDisciplines === disciplineOrder.length;

  // The result comes from turnier.de, and no captain corrected it in the app
  const isOfficialResult = tie.status === 'completed' && !tie.lockedByCaptain;

  const handleShare = async () => {
    const result = await shareOrCopyLink(
      `${tie.homeTeamName} vs. ${tie.awayTeamName} — Live-Spielstand`,
      buildPublicLiveMatchUrl(tie.id, seasonId),
    );
    if (result !== 'copied') return;
    setCopied(true);
    setPdfFeedback('Live-Link kopiert — nur zum Zuschauen (ohne Bearbeitung).');
    window.setTimeout(() => setCopied(false), 3000);
  };

  const handleOpenOpponentShare = async () => {
    if (isGuestLinkOpen && activeGuestShareToken) {
      setShowOpponentShare(true);
      return;
    }
    if (
      isGuestLinkOpen &&
      !window.confirm(
        'Ein anderes Handy hat schon einen Gegner-Link erstellt. Ein neuer Link macht den alten ungültig. Neuen Link erstellen?',
      )
    ) {
      return;
    }
    const token = activeGuestShareToken ?? generateGuestLineupToken();
    await Promise.all([
      publishGuestLineupToken(seasonId, tie.id, token),
      saveTie({
        ...tie,
        disciplines: mergedDisciplines,
        guestLineupToken: adapterMode === 'firebase' ? undefined : token,
        guestLineupEnabled: true,
      }),
    ]);
    setShowOpponentShare(true);
  };

  const handleRevokeGuestToken = async () => {
    const [isClosed] = await Promise.all([
      publishGuestLineupToken(seasonId, tie.id, null),
      saveTie({
        ...tie,
        disciplines: mergedDisciplines,
        guestLineupToken: null,
        guestLineupEnabled: false,
      }),
    ]);
    setPdfFeedback(
      isClosed
        ? 'Gegner-Link gesperrt — Änderungen durch Gegner gestoppt.'
        : 'Der Gegner-Link ist noch offen. Er wird gesperrt, sobald dieses Handy senden kann (Internet und richtige Team-PIN nötig).',
    );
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
    setGuestLineup(null);
    await Promise.all([
      clearGuestLineup(seasonId, tie),
      saveTie({ ...tie, disciplines: clearedDisciplines }),
    ]);
    setPdfFeedback('Gegner-Aufstellung geleert.');
  };

  const handleResetMatch = async () => {
    if ((await resetTie(tie.id)) === 'sync_error') return false;
    setGuestLineup(null);
    await Promise.all([
      clearGuestLineup(seasonId, tie),
      publishGuestLineupToken(seasonId, tie.id, null),
    ]);
    return true;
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
    setPdfFeedback(`Download gestartet: ${filename}`);
  };

  const handleExportPdf = async () => {
    setPdfLoading(true);
    setPdfFeedback(null);
    try {
      const content = buildReportContent({
        tie: mergedTie,
        team,
        venue,
        rosters: rostersByTeamId.values(),
        nameMode: playerNameMode,
      });
      const file = await createReportFile(tie, content);
      downloadFile(file, file.name);
      setPdfFeedback(`Download gestartet: ${file.name}`);
    } catch {
      setPdfFeedback(
        'Das PDF konnte nicht erstellt werden. Bitte mit Internet noch einmal versuchen.',
      );
    } finally {
      setPdfLoading(false);
    }
  };

  const editingDiscipline = editingCode
    ? mergedDisciplines.find((d) => d.code === editingCode) ?? null
    : null;

  const sortedDisciplines =
    team && isLineupChecked
      ? applyAutoSortToDisciplines(
          mergedDisciplines,
          tie.isHome,
          team.id,
          rostersByTeamId,
          teams,
        )
      : mergedDisciplines;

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
            onClick={() =>
              canEditScores || loadReport(tie.id).signed
                ? setShowReport(true)
                : void handleExportPdf()
            }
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
      {guestTokenParam &&
        (isGuestLinkUnknown ? (
          <p
            role="status"
            className="rounded-2xl border border-slate-200 bg-white p-5 text-sm font-semibold text-slate-700 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-200"
          >
            Der Link wird geprüft. Dauert das länger, bitte die
            Internetverbindung prüfen.
          </p>
        ) : (
          <OpponentLineupPanel
            tie={tie}
            seasonId={seasonId}
            guestToken={guestTokenParam}
            isValidToken={isValidGuestSession}
            existingGuestLineup={guestLineup}
            disciplines={mergedDisciplines}
            onSubmitted={(next) => setGuestLineup(next)}
          />
        ))}

      {/* Broadcast Scoreboard Hero */}
      <TieScoreboardHero
        tie={mergedTie}
        team={team}
        venue={venue}
      />

      {/* Captain Toolbar (when unlocked on active season, never in guest mode) */}
      {canEditScores && (
        <CaptainToolbar
          tie={mergedTie}
          filledLineupCount={filledLineupCount}
          guestLinkActive={isGuestLinkOpen}
          guestSubmitted={Boolean(guestLineup)}
          onOpenLineupWizard={() => setShowLineupWizard(true)}
          onOpenOpponentShare={() => void handleOpenOpponentShare()}
          onShareLiveLink={() => void handleShare()}
          onResetMatch={handleResetMatch}
          onUpdateTie={async (next) => {
            if (next.status === 'completed' && isGuestLinkOpen) {
              await Promise.all([
                publishGuestLineupToken(seasonId, tie.id, null),
                saveTie({
                  ...next,
                  guestLineupToken: null,
                  guestLineupEnabled: false,
                }),
              ]);
              return;
            }
            await saveTie(next);
          }}
          onExportJson={exportTiesJson}
          onImportJson={importTiesJson}
          onResetLocal={resetLocalOverrides}
        />
      )}

      {/* Last step for the captain: check, sign and save the match report */}
      {isReportReady && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100"
        >
          <div className="flex min-w-0 flex-[1_1_14rem] items-start gap-2">
            <PenLine
              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300"
              aria-hidden="true"
            />
            <span>
              {reportState === 'signed' ? (
                <>
                  <strong>Spielbericht unterschrieben.</strong> Das PDF kann
                  jetzt gespeichert oder geteilt werden.
                </>
              ) : reportState === 'changed' ? (
                <>
                  <strong>Nach der Unterschrift geändert.</strong> Der
                  unterschriebene Spielbericht hat noch die alten Daten. Bitte
                  prüfen und neu unterschreiben.
                </>
              ) : (
                <>
                  <strong>Alle Ergebnisse sind da.</strong> Jetzt den
                  Spielbericht prüfen, beide Mannschaftsführer unterschreiben
                  lassen und als PDF speichern.
                </>
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowReport(true)}
            className="press-scale touch-manipulation inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 text-xs font-bold text-white hover:bg-emerald-800"
          >
            <span>Zum Spielbericht</span>
          </button>
        </div>
      )}

      {/* Local mode: the storage is full or blocked. Database: it refused the PIN of
          this device, for example after a PIN change. */}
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
            {adapterMode === 'local' ? (
              <span>
                <strong>Nicht gespeichert:</strong> Der Speicher dieses Browsers
                ist voll oder gesperrt. Die Einträge gehen verloren, wenn die
                Seite geschlossen wird.
              </span>
            ) : (
              <span>
                <strong>Noch nicht gesendet:</strong> Die Einträge bleiben auf
                diesem Gerät gespeichert. Sie werden automatisch gesendet, sobald
                die richtige Team-PIN eingegeben ist.
              </span>
            )}
          </div>
          {adapterMode === 'firebase' && (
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
          )}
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
              <div className="min-w-0 space-y-1 break-words">
                <div className="font-black">
                  {liveLineupValidation.errors.length > 0
                    ? `BLV-NRW-Hinweis: ${liveLineupValidation.errors.length} Aufstellungsfehler`
                    : 'BLV-NRW-Hinweis zur Aufstellung'}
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

            {sortedDisciplines !== mergedDisciplines && (
              <button
                type="button"
                onClick={async () => {
                  await saveTie({ ...tie, disciplines: sortedDisciplines });
                  setPdfFeedback(
                    'Doppel und Einzel nach der Rangliste sortiert.',
                  );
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
        <div className="flex flex-wrap items-center justify-between gap-x-2 px-1">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            Spielbericht · {disciplineOrder.length} Disziplinen
          </h2>
          {canEditScores && (
            <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              {canCount
                ? 'Auf „Zählen“ tippen'
                : 'Ergebnisse kommen automatisch'}
            </span>
          )}
        </div>

        {isWithoutDetails && (
          <p
            role="status"
            className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-300"
          >
            <strong>Einzelergebnisse nicht verfügbar.</strong> Bisher liegt nur
            das Gesamtergebnis vor.
            {team?.externalUrl && (
              <>
                {' '}
                <a
                  href={team.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-bvm-crimson hover:underline dark:text-bvm-crimson-accent"
                >
                  Zur offiziellen Seite
                </a>
              </>
            )}
          </p>
        )}

        {/* Desktop Table */}
        <div className="hidden md:block">
          <ScorecardTable
            disciplines={mergedDisciplines}
            playerNameMode={playerNameMode}
            editable={canCount}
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
            editable={canCount}
            isHomeBvm={tie.isHome}
            opponentSlotsFromGuest={opponentSlotsFromGuest}
            onEditDiscipline={(code) => setEditingCode(code)}
          />
        </div>
      </section>

      {comments[tie.id] && (
        <section className="space-y-3">
          <h2 className="px-1 text-sm font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            Kommentare auf turnier.de
          </h2>
          <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-xs sm:p-4 dark:border-slate-800 dark:bg-[#111827]">
            <OfficialCommentList tieId={tie.id} />
          </div>
        </section>
      )}

      {/* One-Handed Captain Live Scorer Bottom Sheet */}
      <AnimatePresence>
        {editingDiscipline && canCount && (
          <CourtScorerDrawer
            key={editingDiscipline.code}
            discipline={editingDiscipline}
            homeTeamName={tie.homeTeamName}
            awayTeamName={tie.awayTeamName}
            isHomeBvm={tie.isHome}
            bvmTeam={team}
            allTeams={teams}
            rostersByTeamId={rostersByTeamId}
            opponentPlayers={opponentPlayers}
            isOfficialResult={isOfficialResult}
            onSave={async (nextDiscipline) => {
              const { status } = await saveDiscipline(
                mergedTie,
                nextDiscipline.code,
                nextDiscipline,
              );
              if (status !== 'sync_error') return;
              return adapterMode === 'local'
                ? 'Noch nicht gespeichert'
                : 'Noch nicht gesendet';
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
            opponentPlayers={opponentPlayers}
            opponentSlotsFromGuest={opponentSlotsFromGuest}
            checkRules={isLineupChecked}
            onSaveAll={async (nextDisciplines) => {
              if (
                isOfficialResult &&
                nextDisciplines.some((d) => !mergedDisciplines.includes(d)) &&
                !window.confirm(
                  `Diese Aufstellung kommt von ${isBundesliga ? 'badmintonticker.de' : 'turnier.de'}. Trotzdem hier ändern?`,
                )
              ) {
                return false;
              }
              const { status } = await saveTie({
                ...tie,
                disciplines: nextDisciplines,
              });
              // For 'sync_error' the page shows a message of its own
              if (status !== 'sync_error') {
                setPdfFeedback('Aufstellung gespeichert.');
              }
            }}
            onClose={() => setShowLineupWizard(false)}
          />
        )}
      </AnimatePresence>

      {/* Match report: remarks, signatures of both captains and PDF */}
      <AnimatePresence>
        {showReport && (
          <MatchReportModal
            key="match-report"
            tie={mergedTie}
            team={team}
            venue={venue}
            rostersByTeamId={rostersByTeamId}
            onClose={() => setShowReport(false)}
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
            isWaiting={readWaitingEntries(seasonId).some(
              (entry) =>
                entry.field === 'guestLink' && entry.match.id === tie.id,
            )}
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
