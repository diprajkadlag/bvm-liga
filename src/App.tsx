import { MotionConfig } from 'motion/react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { CaptainPinModal } from './components/captain/CaptainPinModal';
import { AppShell } from './components/layout/AppShell';
import { CaptainAuthProvider } from './context/CaptainAuthContext';
import { LeagueDataProvider } from './context/LeagueDataContext';
import { PwaInstallProvider } from './context/PwaInstallContext';
import { ThemeProvider } from './context/ThemeContext';
import { DatenschutzPage } from './pages/DatenschutzPage';
import { FeedbackPage } from './pages/FeedbackPage';
import { ImpressumPage } from './pages/ImpressumPage';
import { LivePage } from './pages/LivePage';
import { MatchDetailPage } from './pages/MatchDetailPage';
import { SchedulePage } from './pages/SchedulePage';
import { TeamsPage } from './pages/TeamsPage';

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <PwaInstallProvider>
          <HashRouter>
            <LeagueDataProvider>
              <CaptainAuthProvider>
                <AppShell>
                  <Routes>
                    <Route path="/" element={<TeamsPage />} />
                    <Route path="/teams" element={<TeamsPage />} />
                    <Route path="/live" element={<LivePage />} />
                    <Route path="/spielplan" element={<SchedulePage />} />
                    <Route path="/match/:tieId" element={<MatchDetailPage />} />
                    <Route path="/feedback" element={<FeedbackPage />} />
                    <Route path="/impressum" element={<ImpressumPage />} />
                    <Route path="/datenschutz" element={<DatenschutzPage />} />
                    <Route path="*" element={<Navigate to="/teams" replace />} />
                  </Routes>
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
