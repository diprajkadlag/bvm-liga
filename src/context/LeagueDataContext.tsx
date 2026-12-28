import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useInRouterContext, useLocation, useNavigate } from 'react-router-dom';
import { createDataAdapter } from '../services/data/dataAdapter';
import {
  DEFAULT_SEASON_ID,
  DEFAULT_SEASON_MANIFEST,
} from '../services/data/localAdapter';
import type {
  ClubConfig,
  DisciplineCode,
  DisciplineMatch,
  Hall,
  SeasonManifestEntry,
  Team,
  TeamRoster,
  TeamStandings,
  Tie,
} from '../types/domain';
import type { AdapterMode, ImportResult, SyncStatus } from '../types/sync';

const MY_TEAM_STORAGE_KEY = 'bvm_liga_my_team_v1';

function readStoredMyTeamId(): string | null {
  try {
    const raw = localStorage.getItem(MY_TEAM_STORAGE_KEY)?.trim();
    return raw ? raw : null;
  } catch {
    return null;
  }
}

interface LeagueDataContextValue {
  loading: boolean;
  error: string | null;
  clubConfig: ClubConfig | null;
  seasons: SeasonManifestEntry[];
  currentSeason: SeasonManifestEntry;
  seasonId: string;
  isArchivedSeason: boolean;
  selectSeason: (nextSeasonId: string) => void;
  withSeasonParam: (to: string) => string;
  myTeamId: string | null;
  myTeam: Team | undefined;
  setMyTeamId: (teamId: string | null) => void;
  venues: Hall[];
  venuesById: Map<string, Hall>;
  halls: Hall[];
  hallsById: Map<string, Hall>;
  teams: Team[];
  teamsById: Map<string, Team>;
  ties: Tie[];
  standings: TeamStandings[];
  standingsByTeamId: Map<string, TeamStandings>;
  rosters: TeamRoster[];
  rostersByTeamId: Map<string, TeamRoster>;
  adapterMode: AdapterMode;
  syncStatus: SyncStatus;
  pendingCount: number;
  saveTie: (tie: Tie) => Promise<{ tie: Tie; status: SyncStatus }>;
  saveDiscipline: (
    tie: Tie,
    code: DisciplineCode,
    discipline: DisciplineMatch,
  ) => Promise<{ tie: Tie; status: SyncStatus }>;
  exportTiesJson: () => string;
  importTiesJson: (rawJson: string) => Promise<ImportResult>;
  resetLocalOverrides: () => Promise<void>;
  reload: () => Promise<void>;
}

const LeagueDataContext = createContext<LeagueDataContextValue | null>(null);

function appendSeasonQuery(
  to: string,
  seasonId: string,
  isArchived: boolean,
): string {
  if (!isArchived) return to;
  const [pathPart, queryPart = ''] = to.split('?');
  const params = new URLSearchParams(queryPart);
  params.set('season', seasonId);
  const qs = params.toString();
  return qs ? `${pathPart}?${qs}` : pathPart ?? to;
}

function RouterSeasonBridge({
  onUrlSeasonChange,
  children,
}: {
  onUrlSeasonChange: (
    urlSeason: string | null,
    nav: {
      pathname: string;
      search: string;
      navigate: ReturnType<typeof useNavigate>;
    },
  ) => void;
  children: React.ReactNode;
}) {
  const location = useLocation();
  const navigate = useNavigate();

  const urlSeason = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return params.get('season');
  }, [location.search]);

  useEffect(() => {
    onUrlSeasonChange(urlSeason, {
      pathname: location.pathname,
      search: location.search,
      navigate,
    });
  }, [urlSeason, location.pathname, location.search, navigate, onUrlSeasonChange]);

  return <>{children}</>;
}

export function LeagueDataProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const inRouter = useInRouterContext();
  const adapterRef = useRef(createDataAdapter());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [clubConfig, setClubConfig] = useState<ClubConfig | null>(null);
  const [seasons, setSeasons] = useState<SeasonManifestEntry[]>(
    DEFAULT_SEASON_MANIFEST,
  );
  const [selectedSeasonId, setSelectedSeasonId] =
    useState<string>(DEFAULT_SEASON_ID);
  const [myTeamId, setMyTeamIdState] = useState<string | null>(readStoredMyTeamId);
  const [urlSeasonHint, setUrlSeasonHint] = useState<string | null>(null);
  const navBridgeRef = useRef<{
    pathname: string;
    search: string;
    navigate: ReturnType<typeof useNavigate>;
  } | null>(null);

  const [venues, setVenues] = useState<Hall[]>([]);
  const [halls, setHalls] = useState<Hall[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [ties, setTies] = useState<Tie[]>([]);
  const [standings, setStandings] = useState<TeamStandings[]>([]);
  const [rosters, setRosters] = useState<TeamRoster[]>([]);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [pendingCount, setPendingCount] = useState(0);
  const seedTiesRef = useRef<Tie[]>([]);
  const tiesRef = useRef<Tie[]>([]);
  const unsubscribeRef = useRef<(() => void) | null>(null);
  const mountedRef = useRef(true);
  const prevUrlSeasonRef = useRef<string | null>(null);
  const loadSeqRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      unsubscribeRef.current?.();
      unsubscribeRef.current = null;
    };
  }, []);

  const currentSeason = useMemo(() => {
    const found = seasons.find((s) => s.id === selectedSeasonId);
    return found ?? seasons.find((s) => s.status === 'active') ?? seasons[0]!;
  }, [seasons, selectedSeasonId]);

  const seasonId = currentSeason.id;
  const isArchivedSeason = currentSeason.status === 'archived';
  const seasonIdRef = useRef(seasonId);
  const seasonStatusRef = useRef(currentSeason.status);
  seasonIdRef.current = seasonId;
  seasonStatusRef.current = currentSeason.status;

  const commitTies = useCallback((next: Tie[]) => {
    tiesRef.current = next;
    setTies(next);
  }, []);

  const handleUrlSeasonChange = useCallback(
    (
      urlSeason: string | null,
      nav: {
        pathname: string;
        search: string;
        navigate: ReturnType<typeof useNavigate>;
      },
    ) => {
      navBridgeRef.current = nav;
      setUrlSeasonHint(urlSeason);
    },
    [],
  );

  // Sync URL `?season=...` into selectedSeasonId and reset to active when `?season=` is removed
  useEffect(() => {
    const prev = prevUrlSeasonRef.current;
    prevUrlSeasonRef.current = urlSeasonHint;
    if (urlSeasonHint) {
      if (seasons.some((s) => s.id === urlSeasonHint)) {
        setSelectedSeasonId((cur) =>
          cur === urlSeasonHint ? cur : urlSeasonHint,
        );
      }
      return;
    }
    if (prev !== null) {
      const activeSeason =
        seasons.find((s) => s.status === 'active')?.id ?? DEFAULT_SEASON_ID;
      setSelectedSeasonId((cur) => (cur === activeSeason ? cur : activeSeason));
    }
  }, [urlSeasonHint, seasons]);

  const load = useCallback(
    async (requestedSeasonId?: string) => {
      const seq = ++loadSeqRef.current;
      setLoading(true);
      setError(null);
      unsubscribeRef.current?.();
      unsubscribeRef.current = null;

      try {
        const targetSeasonId = requestedSeasonId ?? selectedSeasonId;
        const dataset = await adapterRef.current.loadDataset(targetSeasonId);
        if (!mountedRef.current || seq !== loadSeqRef.current) return;
        setSeasons(dataset.seasons);
        setClubConfig(dataset.clubConfig);
        setVenues(dataset.venues);
        setHalls(dataset.halls);
        setTeams(dataset.teams);
        setStandings(dataset.standings);
        setRosters(dataset.rosters);
        commitTies(dataset.ties);
        seedTiesRef.current = dataset.ties;

        if (dataset.seasonId !== selectedSeasonId) {
          setSelectedSeasonId(dataset.seasonId);
        }

        unsubscribeRef.current = adapterRef.current.subscribeTies(
          dataset.ties,
          (nextTies, status) => {
            if (!mountedRef.current || seq !== loadSeqRef.current) return;
            commitTies(nextTies);
            setSyncStatus(status);
            setPendingCount(adapterRef.current.getPendingCount(dataset.seasonId));
          },
          (err) => {
            if (!mountedRef.current || seq !== loadSeqRef.current) return;
            const code =
              err && typeof err === 'object' && 'code' in err
                ? String((err as { code: unknown }).code)
                : '';
            setSyncStatus(
              code.includes('permission-denied') ||
                code.includes('invalid-argument')
                ? 'sync_error'
                : 'offline_queued',
            );
            setPendingCount(adapterRef.current.getPendingCount(dataset.seasonId));
          },
          dataset.seasonId,
          dataset.season.status,
        );
      } catch (err) {
        if (!mountedRef.current || seq !== loadSeqRef.current) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Daten konnten nicht geladen werden.',
        );
        setSyncStatus('sync_error');
      } finally {
        if (mountedRef.current && seq === loadSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [commitTies, selectedSeasonId],
  );

  // Initial load picks up URL `?season=` directly so archived deep links never flash 2026-27 first
  const initialLoadedRef = useRef(false);
  const lastLoadedSeasonRef = useRef<string | null>(null);
  useEffect(() => {
    if (!initialLoadedRef.current) {
      initialLoadedRef.current = true;
      const hashQueryIdx =
        typeof window !== 'undefined' ? window.location.hash.indexOf('?') : -1;
      const initialUrlSeason =
        hashQueryIdx >= 0
          ? new URLSearchParams(window.location.hash.slice(hashQueryIdx + 1)).get(
              'season',
            )
          : null;
      const target = initialUrlSeason || DEFAULT_SEASON_ID;
      if (initialUrlSeason && initialUrlSeason !== selectedSeasonId) {
        setSelectedSeasonId(initialUrlSeason);
        return;
      }
      lastLoadedSeasonRef.current = target;
      void load(target);
      return;
    }
    if (lastLoadedSeasonRef.current === selectedSeasonId) return;
    lastLoadedSeasonRef.current = selectedSeasonId;
    void load(selectedSeasonId);
  }, [selectedSeasonId, load]);

  useEffect(() => {
    const handleOffline = () => {
      setSyncStatus((prev) =>
        adapterRef.current.mode === 'firebase' ? 'offline_queued' : prev,
      );
    };
    const handleOnline = () => {
      setSyncStatus((prev) => {
        if (prev !== 'offline_queued') return prev;
        return adapterRef.current.getPendingCount(seasonIdRef.current) > 0
          ? 'offline_queued'
          : adapterRef.current.mode === 'firebase'
            ? 'synced_live'
            : 'saved_local';
      });
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  const selectSeason = useCallback(
    (nextSeasonId: string) => {
      const target = seasons.find((s) => s.id === nextSeasonId);
      if (!target || target.id === selectedSeasonId) return;
      setSelectedSeasonId(target.id);

      const bridge = navBridgeRef.current;
      if (bridge) {
        const params = new URLSearchParams(bridge.search);
        if (target.status === 'archived') {
          params.set('season', target.id);
        } else {
          params.delete('season');
        }
        const qs = params.toString();
        const nextPath = bridge.pathname.startsWith('/match')
          ? '/spielplan'
          : bridge.pathname || '/teams';
        bridge.navigate(qs ? `${nextPath}?${qs}` : nextPath, { replace: true });
      }
    },
    [seasons, selectedSeasonId],
  );

  const withSeasonParam = useCallback(
    (to: string) => appendSeasonQuery(to, seasonId, isArchivedSeason),
    [seasonId, isArchivedSeason],
  );

  const venuesById = useMemo(
    () => new Map(venues.map((v) => [v.id, v])),
    [venues],
  );

  const hallsById = useMemo(
    () => new Map(halls.map((h) => [h.id, h])),
    [halls],
  );

  const teamsById = useMemo(
    () => new Map(teams.map((t) => [t.id, t])),
    [teams],
  );

  const myTeam = useMemo(
    () => (myTeamId ? teamsById.get(myTeamId) : undefined),
    [myTeamId, teamsById],
  );

  const setMyTeamId = useCallback((nextTeamId: string | null) => {
    const normalized = nextTeamId?.trim() || null;
    setMyTeamIdState(normalized);
    try {
      if (normalized) {
        localStorage.setItem(MY_TEAM_STORAGE_KEY, normalized);
      } else {
        localStorage.removeItem(MY_TEAM_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota / private mode failures
    }
  }, []);

  const standingsByTeamId = useMemo(
    () => new Map(standings.map((s) => [s.teamId, s])),
    [standings],
  );

  const rostersByTeamId = useMemo(
    () => new Map(rosters.map((r) => [r.teamId, r])),
    [rosters],
  );

  const saveTie = useCallback(
    async (tie: Tie) => {
      if (seasonStatusRef.current === 'archived') {
        throw new Error('Archivierte Saisons sind schreibgeschützt.');
      }
      const latestBase = tiesRef.current.find((t) => t.id === tie.id);
      const merged: Tie = latestBase
        ? { ...tie, revision: Math.max(tie.revision, latestBase.revision) }
        : tie;
      commitTies(tiesRef.current.map((t) => (t.id === merged.id ? merged : t)));
      const result = await adapterRef.current.saveTie(
        merged,
        seasonIdRef.current,
        seasonStatusRef.current,
      );
      commitTies(
        tiesRef.current.map((t) =>
          t.id === result.tie.id &&
          (result.status === 'sync_error' || result.tie.revision >= t.revision)
            ? result.tie
            : t,
        ),
      );
      setSyncStatus(result.status);
      setPendingCount(adapterRef.current.getPendingCount(seasonIdRef.current));
      return result;
    },
    [commitTies],
  );

  const saveDiscipline = useCallback(
    async (tie: Tie, code: DisciplineCode, discipline: DisciplineMatch) => {
      if (seasonStatusRef.current === 'archived') {
        throw new Error('Archivierte Saisons sind schreibgeschützt.');
      }
      const latestTie = tiesRef.current.find((t) => t.id === tie.id) ?? tie;
      const has = latestTie.disciplines.some((d) => d.code === code);
      const nextDisciplines = has
        ? latestTie.disciplines.map((d) => (d.code === code ? discipline : d))
        : [...latestTie.disciplines, discipline];
      const optimisticTie: Tie = { ...latestTie, disciplines: nextDisciplines };
      commitTies(
        tiesRef.current.map((t) => (t.id === latestTie.id ? optimisticTie : t)),
      );
      const result = await adapterRef.current.saveDiscipline(
        latestTie,
        code,
        discipline,
        seasonIdRef.current,
        seasonStatusRef.current,
      );
      commitTies(
        tiesRef.current.map((t) =>
          t.id === result.tie.id &&
          (result.status === 'sync_error' || result.tie.revision >= t.revision)
            ? result.tie
            : t,
        ),
      );
      setSyncStatus(result.status);
      setPendingCount(adapterRef.current.getPendingCount(seasonIdRef.current));
      return result;
    },
    [commitTies],
  );

  const exportTiesJson = useCallback(
    () => adapterRef.current.exportTiesJson(tiesRef.current),
    [],
  );

  const importTiesJson = useCallback(
    async (rawJson: string): Promise<ImportResult> => {
      const { result, ties: nextTies } = await adapterRef.current.importTiesJson(
        rawJson,
        tiesRef.current,
        seasonIdRef.current,
        seasonStatusRef.current,
      );
      if (result.ok) {
        commitTies(nextTies);
        setSyncStatus('saved_local');
      }
      return result;
    },
    [commitTies],
  );

  const resetLocalOverrides = useCallback(async () => {
    await adapterRef.current.resetLocalOverrides(seasonIdRef.current);
    setPendingCount(adapterRef.current.getPendingCount(seasonIdRef.current));
    setSyncStatus('idle');
    await load(seasonIdRef.current);
  }, [load]);

  const reload = useCallback(() => load(seasonIdRef.current), [load]);

  const value = useMemo<LeagueDataContextValue>(
    () => ({
      loading,
      error,
      clubConfig,
      seasons,
      currentSeason,
      seasonId,
      isArchivedSeason,
      selectSeason,
      withSeasonParam,
      myTeamId,
      myTeam,
      setMyTeamId,
      venues,
      venuesById,
      halls,
      hallsById,
      teams,
      teamsById,
      ties,
      standings,
      standingsByTeamId,
      rosters,
      rostersByTeamId,
      adapterMode: adapterRef.current.mode,
      syncStatus,
      pendingCount,
      saveTie,
      saveDiscipline,
      exportTiesJson,
      importTiesJson,
      resetLocalOverrides,
      reload,
    }),
    [
      loading,
      error,
      clubConfig,
      seasons,
      currentSeason,
      seasonId,
      isArchivedSeason,
      selectSeason,
      withSeasonParam,
      myTeamId,
      myTeam,
      setMyTeamId,
      venues,
      venuesById,
      halls,
      hallsById,
      teams,
      teamsById,
      ties,
      standings,
      standingsByTeamId,
      rosters,
      rostersByTeamId,
      syncStatus,
      pendingCount,
      saveTie,
      saveDiscipline,
      exportTiesJson,
      importTiesJson,
      resetLocalOverrides,
      reload,
    ],
  );

  return (
    <LeagueDataContext.Provider value={value}>
      {inRouter ? (
        <RouterSeasonBridge onUrlSeasonChange={handleUrlSeasonChange}>
          {children}
        </RouterSeasonBridge>
      ) : (
        children
      )}
    </LeagueDataContext.Provider>
  );
}

export function useLeagueData(): LeagueDataContextValue {
  const ctx = useContext(LeagueDataContext);
  if (!ctx) {
    throw new Error('useLeagueData must be used within LeagueDataProvider');
  }
  return ctx;
}
