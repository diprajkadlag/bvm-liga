import { lazy, Suspense } from 'react';
import { MotionConfig } from 'motion/react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { CaptainPinModal } from './components/captain/CaptainPinModal';
import { AppShell } from './components/layout/AppShell';
import { CaptainAuthProvider } from './context/CaptainAuthContext';
import { LeagueDataProvider } from './context/LeagueDataContext';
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

function RouteFallback() {
  return (
    <div className="space-y-4" aria-hidden="true">
      <div className="h-10 w-48 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
      <div className="h-[220px] animate-pulse rounded-2xl bg-white dark:bg-[#111827]" />
    </div>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <PwaInstallProvider>
          <HashRouter>
            <LeagueDataProvider>
              <CaptainAuthProvider>
                <AppShell>
                  <Suspense fallback={<RouteFallback />}>
                    <Routes>
                      <Route path="/" element={<TeamsPage />} />
                      <Route path="/teams" element={<TeamsPage />} />
                      <Route path="/live" element={<LivePage />} />
                      <Route path="/spielplan" element={<SchedulePage />} />
                      <Route
                        path="/match/:tieId"
                        element={<MatchDetailPage />}
                      />
                      <Route path="/feedback" element={<FeedbackPage />} />
                      <Route path="/impressum" element={<ImpressumPage />} />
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
                <CaptainPinModal />
              </CaptainAuthProvider>
            </LeagueDataProvider>
          </HashRouter>
        </PwaInstallProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}

export default App;
