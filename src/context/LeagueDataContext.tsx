import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createDataAdapter } from '../services/data/dataAdapter';
import type {
  ClubConfig,
  DisciplineCode,
  DisciplineMatch,
  Team,
  Tie,
  Venue,
} from '../types/domain';
import type { AdapterMode, ImportResult, SyncStatus } from '../types/sync';

interface LeagueDataContextValue {
  loading: boolean;
  error: string | null;
  clubConfig: ClubConfig | null;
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

export function LeagueDataProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const adapterRef = useRef(createDataAdapter());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [clubConfig, setClubConfig] = useState<ClubConfig | null>(null);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [ties, setTies] = useState<Tie[]>([]);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [pendingCount, setPendingCount] = useState(0);
  const seedTiesRef = useRef<Tie[]>([]);
  const tiesRef = useRef<Tie[]>([]);
  const unsubscribeRef = useRef<(() => void) | null>(null);

  const commitTies = useCallback((next: Tie[]) => {
    tiesRef.current = next;
    setTies(next);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    unsubscribeRef.current?.();
    unsubscribeRef.current = null;

    try {
      const dataset = await adapterRef.current.loadDataset();
      setClubConfig(dataset.clubConfig);
      setVenues(dataset.venues);
      setTeams(dataset.teams);
      commitTies(dataset.ties);
      seedTiesRef.current = dataset.ties;

      unsubscribeRef.current = adapterRef.current.subscribeTies(
        dataset.ties,
        (nextTies, status) => {
          commitTies(nextTies);
          setSyncStatus(status);
          setPendingCount(adapterRef.current.getPendingCount());
        },
        () => {
          setSyncStatus('offline_queued');
          setPendingCount(adapterRef.current.getPendingCount());
        },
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
  }, [commitTies]);

  useEffect(() => {
    void load();
    return () => {
      unsubscribeRef.current?.();
    };
  }, [load]);

  useEffect(() => {
    const handleOffline = () => {
      setSyncStatus((prev) =>
        adapterRef.current.mode === 'firebase' ? 'offline_queued' : prev,
      );
    };
    const handleOnline = () => {
      setSyncStatus((prev) => {
        if (prev !== 'offline_queued') return prev;
        return adapterRef.current.getPendingCount() > 0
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
      const latestBase = tiesRef.current.find((t) => t.id === tie.id);
      const merged: Tie = latestBase
        ? { ...tie, revision: Math.max(tie.revision, latestBase.revision) }
        : tie;
      // Optimistic UI update before persistence finishes
      commitTies(tiesRef.current.map((t) => (t.id === merged.id ? merged : t)));
      const result = await adapterRef.current.saveTie(merged);
      commitTies(
        tiesRef.current.map((t) =>
          t.id === result.tie.id ? result.tie : t,
        ),
      );
      setSyncStatus(result.status);
      setPendingCount(adapterRef.current.getPendingCount());
      return result;
    },
    [commitTies],
  );

  const saveDiscipline = useCallback(
    async (tie: Tie, code: DisciplineCode, discipline: DisciplineMatch) => {
      // Always merge onto the latest tie snapshot to avoid stale-closure drops on rapid taps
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
      );
      commitTies(
        tiesRef.current.map((t) =>
          t.id === result.tie.id ? result.tie : t,
        ),
      );
      setSyncStatus(result.status);
      setPendingCount(adapterRef.current.getPendingCount());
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
    await adapterRef.current.resetLocalOverrides();
    setPendingCount(adapterRef.current.getPendingCount());
    setSyncStatus('idle');
    await load();
  }, [load]);

  const value = useMemo<LeagueDataContextValue>(
    () => ({
      loading,
      error,
      clubConfig,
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
      reload: load,
    }),
    [
      loading,
      error,
      clubConfig,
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
      load,
    ],
  );

  return (
    <LeagueDataContext.Provider value={value}>
      {children}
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
