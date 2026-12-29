import { lazy, Suspense } from 'react';
import { MotionConfig } from 'motion/react';
import {
  HashRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { CaptainPinModal } from './components/captain/CaptainPinModal';
import { AppErrorBoundary } from './components/layout/AppErrorBoundary';
import { AppShell } from './components/layout/AppShell';
import { CaptainAuthProvider } from './context/CaptainAuthContext';
import { LeagueDataProvider, useLeagueData } from './context/LeagueDataContext';
import { OfficialCommentsProvider } from './context/OfficialCommentsContext';
import { PwaInstallProvider } from './context/PwaInstallContext';
import { ThemeProvider } from './context/ThemeContext';
import { TeamsPage } from './pages/TeamsPage';

const LivePage = lazy(() =>
  import('./pages/LivePage').then((m) => ({ default: m.LivePage })),
);
const SchedulePage = lazy(() =>
  import('./pages/SchedulePage').then((m) => ({ default: m.SchedulePage })),
);
const MatchDetailPage = lazy(() =>
  import('./pages/MatchDetailPage').then((m) => ({
    default: m.MatchDetailPage,
  })),
);
const FeedbackPage = lazy(() =>
  import('./pages/FeedbackPage').then((m) => ({ default: m.FeedbackPage })),
);
const ImpressumPage = lazy(() =>
  import('./pages/ImpressumPage').then((m) => ({ default: m.ImpressumPage })),
);
const DatenschutzPage = lazy(() =>
  import('./pages/DatenschutzPage').then((m) => ({
    default: m.DatenschutzPage,
  })),
);

// As high as the window: a footer below it would jump when the page arrives
function RouteFallback() {
  return (
    <div className="min-h-[100dvh] space-y-4" aria-hidden="true">
      <div className="h-10 w-48 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
      <div className="h-[220px] animate-pulse rounded-2xl bg-white dark:bg-[#111827]" />
    </div>
  );
}

/** The season is a part of the match ID, so a link without it still works. */
function MatchRoute() {
  const { tieId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const { seasons, seasonId } = useLeagueData();
  const season = seasons.find((s) => tieId.startsWith(`${s.id}-`));
  if (
    season &&
    season.id !== seasonId &&
    season.id !== searchParams.get('season')
  ) {
    const next = new URLSearchParams(searchParams);
    next.set('season', season.id);
    return <Navigate to={`/match/${tieId}?${next}`} replace />;
  }
  // A link to another match starts anew: no window of the first match stays open
  return <MatchDetailPage key={tieId} />;
}

/** The link "Anleitung" also works when the page is already open. */
function FeedbackRoute() {
  return <FeedbackPage visit={useLocation().key} />;
}

export function App() {
  return (
    <AppErrorBoundary>
      <MotionConfig reducedMotion="user">
        <ThemeProvider>
          <PwaInstallProvider>
            <HashRouter>
              <LeagueDataProvider>
                <CaptainAuthProvider>
                  <OfficialCommentsProvider>
                    <AppShell>
                      <Suspense fallback={<RouteFallback />}>
                        <Routes>
                          <Route path="/" element={<TeamsPage />} />
                          <Route path="/teams" element={<TeamsPage />} />
                          <Route path="/live" element={<LivePage />} />
                          <Route path="/spielplan" element={<SchedulePage />} />
                          <Route path="/match/:tieId" element={<MatchRoute />} />
                          <Route path="/feedback" element={<FeedbackRoute />} />
                          <Route
                            path="/impressum"
                            element={<ImpressumPage />}
                          />
                          <Route
                            path="/datenschutz"
                            element={<DatenschutzPage />}
                          />
                          <Route
                            path="*"
                            element={<Navigate to="/teams" replace />}
                          />
                        </Routes>
                      </Suspense>
                    </AppShell>
                  </OfficialCommentsProvider>
                  <CaptainPinModal />
                </CaptainAuthProvider>
              </LeagueDataProvider>
            </HashRouter>
          </PwaInstallProvider>
        </ThemeProvider>
      </MotionConfig>
    </AppErrorBoundary>
  );
}

export default App;
