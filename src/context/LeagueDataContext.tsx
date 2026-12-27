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
  const unsubscribeRef = useRef<(() => void) | null>(null);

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
      setTies(dataset.ties);
      seedTiesRef.current = dataset.ties;

      unsubscribeRef.current = adapterRef.current.subscribeTies(
        dataset.ties,
        (nextTies, status) => {
          setTies(nextTies);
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
  }, []);

  useEffect(() => {
    void load();
    return () => {
      unsubscribeRef.current?.();
    };
  }, [load]);

  const venuesById = useMemo(
    () => new Map(venues.map((v) => [v.id, v])),
    [venues],
  );

  const teamsById = useMemo(
    () => new Map(teams.map((t) => [t.id, t])),
    [teams],
  );

  const saveTie = useCallback(async (tie: Tie) => {
    // Optimistic UI update before persistence finishes
    setTies((prev) => prev.map((t) => (t.id === tie.id ? tie : t)));
    const result = await adapterRef.current.saveTie(tie);
    setTies((prev) =>
      prev.map((t) => (t.id === result.tie.id ? result.tie : t)),
    );
    setSyncStatus(result.status);
    setPendingCount(adapterRef.current.getPendingCount());
    return result;
  }, []);

  const saveDiscipline = useCallback(
    async (tie: Tie, code: DisciplineCode, discipline: DisciplineMatch) => {
      // Optimistic local state update for zero-latency court-side feel
      setTies((prev) =>
        prev.map((t) => {
          if (t.id !== tie.id) return t;
          const has = t.disciplines.some((d) => d.code === code);
          const nextDisciplines = has
            ? t.disciplines.map((d) => (d.code === code ? discipline : d))
            : [...t.disciplines, discipline];
          return { ...t, disciplines: nextDisciplines };
        }),
      );
      const result = await adapterRef.current.saveDiscipline(
        tie,
        code,
        discipline,
      );
      setTies((prev) =>
        prev.map((t) => (t.id === result.tie.id ? result.tie : t)),
      );
      setSyncStatus(result.status);
      setPendingCount(adapterRef.current.getPendingCount());
      return result;
    },
    [],
  );

  const exportTiesJson = useCallback(
    () => adapterRef.current.exportTiesJson(ties),
    [ties],
  );

  const importTiesJson = useCallback(
    async (rawJson: string): Promise<ImportResult> => {
      const { result, ties: nextTies } = await adapterRef.current.importTiesJson(
        rawJson,
        ties,
      );
      if (result.ok) {
        setTies(nextTies);
        setSyncStatus('saved_local');
      }
      return result;
    },
    [ties],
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
