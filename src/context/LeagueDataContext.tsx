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
  SeasonManifestEntry,
  Team,
  Tie,
  Venue,
} from '../types/domain';
import type { AdapterMode, ImportResult, SyncStatus } from '../types/sync';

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
  venues: Venue[];
  venuesById: Map<string, Venue>;
  teams: Team[];
  teamsById: Map<string, Team>;
  ties: Tie[];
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
  const [urlSeasonHint, setUrlSeasonHint] = useState<string | null>(null);
  const navBridgeRef = useRef<{
    pathname: string;
    search: string;
    navigate: ReturnType<typeof useNavigate>;
  } | null>(null);

  const [venues, setVenues] = useState<Venue[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [ties, setTies] = useState<Tie[]>([]);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [pendingCount, setPendingCount] = useState(0);
  const seedTiesRef = useRef<Tie[]>([]);
  const tiesRef = useRef<Tie[]>([]);
  const unsubscribeRef = useRef<(() => void) | null>(null);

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

  // Sync URL `?season=...` into selectedSeasonId once seasons manifest is loaded
  useEffect(() => {
    if (!urlSeasonHint) return;
    if (seasons.some((s) => s.id === urlSeasonHint)) {
      setSelectedSeasonId((prev) =>
        prev === urlSeasonHint ? prev : urlSeasonHint,
      );
    }
  }, [urlSeasonHint, seasons]);

  const load = useCallback(
    async (requestedSeasonId?: string) => {
      setLoading(true);
      setError(null);
      unsubscribeRef.current?.();
      unsubscribeRef.current = null;

      try {
        const targetSeasonId = requestedSeasonId ?? selectedSeasonId;
        const dataset = await adapterRef.current.loadDataset(targetSeasonId);
        setSeasons(dataset.seasons);
        setClubConfig(dataset.clubConfig);
        setVenues(dataset.venues);
        setTeams(dataset.teams);
        commitTies(dataset.ties);
        seedTiesRef.current = dataset.ties;

        if (dataset.seasonId !== selectedSeasonId) {
          setSelectedSeasonId(dataset.seasonId);
        }

        unsubscribeRef.current = adapterRef.current.subscribeTies(
          dataset.ties,
          (nextTies, status) => {
            commitTies(nextTies);
            setSyncStatus(status);
            setPendingCount(adapterRef.current.getPendingCount(dataset.seasonId));
          },
          () => {
            setSyncStatus('offline_queued');
            setPendingCount(adapterRef.current.getPendingCount(dataset.seasonId));
          },
          dataset.seasonId,
          dataset.season.status,
        );
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Daten konnten nicht geladen werden.',
        );
        setSyncStatus('sync_error');
      } finally {
        setLoading(false);
      }
    },
    [commitTies, selectedSeasonId],
  );

  // Initial load picks up URL `?season=` directly so archived deep links never flash 2026-27 first
  const initialLoadedRef = useRef(false);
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
      if (initialUrlSeason) {
        setSelectedSeasonId(initialUrlSeason);
        void load(initialUrlSeason);
      } else {
        void load(DEFAULT_SEASON_ID);
      }
      return;
    }
    void load(selectedSeasonId);
    return () => {
      unsubscribeRef.current?.();
    };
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
          : bridge.pathname || '/live';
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

  const teamsById = useMemo(
    () => new Map(teams.map((t) => [t.id, t])),
    [teams],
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
        tiesRef.current.map((t) => (t.id === result.tie.id ? result.tie : t)),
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
        tiesRef.current.map((t) => (t.id === result.tie.id ? result.tie : t)),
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
      venues,
      venuesById,
      teams,
      teamsById,
      ties,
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
      venues,
      venuesById,
      teams,
      teamsById,
      ties,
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
