import { Toaster as Sonner } from "@/components/ui/sonner";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Routes, Route, useLocation } from "react-router-dom";
import { ThemeProvider } from "./components/ThemeProvider";
import ErrorBoundary from "./components/ErrorBoundary";
import { lazy, Suspense, type ReactNode } from "react";

// Eagerly loaded (landing + auth)
import LandingPage from "./pages/LandingPage";
import NotFound from "./pages/NotFound";

// Lazy loaded pages
const AuthAppShell = lazy(() => import("./components/AuthAppShell"));
// Gleiches Modul wie AuthAppShell: kein zusätzlicher Download, Supabase bleibt aus dem Start-Paket.
const ProtectedOutlet = lazy(() => import("./components/AuthAppShell").then((m) => ({ default: m.ProtectedOutlet })));
// Fester App-Rahmen: wird einmal geladen und bleibt beim Seitenwechsel stehen.
const PersistentAppShell = lazy(() => import("./components/AppLayout").then((m) => ({ default: m.PersistentAppShell })));
const Login = lazy(() => import("./pages/Login"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Matches = lazy(() => import("./pages/Matches"));
const NewMatch = lazy(() => import("./pages/NewMatch"));
const MatchReport = lazy(() => import("./pages/MatchReport"));
const CameraTrackingPage = lazy(() => import("./pages/CameraTrackingPage"));
const ProcessingPage = lazy(() => import("./pages/ProcessingPage"));
const Players = lazy(() => import("./pages/Players"));
const Fields = lazy(() => import("./pages/Fields"));
const FieldCalibration = lazy(() => import("./pages/FieldCalibration"));
const SettingsPage = lazy(() => import("./pages/Settings"));
const Admin = lazy(() => import("./pages/Admin"));
const Assistant = lazy(() => import("./pages/Assistant"));
const Onboarding = lazy(() => import("./pages/Onboarding"));
const LegalPage = lazy(() => import("./pages/LegalPage"));
const InstallGuide = lazy(() => import("./pages/InstallGuide"));
const FullGuide = lazy(() => import("./pages/FullGuide"));
const PlayerCompare = lazy(() => import("./pages/PlayerCompare"));
const PlayerProfile = lazy(() => import("./pages/PlayerProfile"));
const MatchPrep = lazy(() => import("./pages/MatchPrep"));
const Season = lazy(() => import("./pages/Season"));
const Labs = lazy(() => import("./pages/Labs"));
const SeasonWrapped = lazy(() => import("./pages/SeasonWrapped"));
const PlayerPortal = lazy(() => import("./pages/PlayerPortal"));
const ParentManage = lazy(() => import("./pages/ParentManage"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 2 * 60 * 1000, // 2 min
      gcTime: 10 * 60 * 1000, // 10 min (was cacheTime)
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

function PageLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background" role="status" aria-label="Wird geladen">
      <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

/** Fehler einer Seite bleiben auf dieser Seite; ein Seitenwechsel setzt die Anzeige zurück. */
function RouteErrorBoundary({ children }: { children: ReactNode }) {
  const location = useLocation();
  return (
    <ErrorBoundary variant="page" resetKeys={[location.pathname]}>
      {children}
    </ErrorBoundary>
  );
}

const App = () => (
  <ThemeProvider>
    <QueryClientProvider client={queryClient}>
      {/* Am Handy über der Daumen-Navigation, damit Hinweise keine Knöpfe verdecken. */}
      <Sonner mobileOffset={{ bottom: "calc(5.75rem + env(safe-area-inset-bottom))" }} />
      <BrowserRouter>
        <RouteErrorBoundary>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/camera/:id/track" element={<CameraTrackingPage />} />
            <Route path="/camera" element={<CameraTrackingPage />} />
            <Route path="/install" element={<InstallGuide />} />
            <Route path="/guide" element={<FullGuide />} />
            <Route path="/legal/:slug" element={<LegalPage />} />
            {/* Alte Vergleichsseite mit nicht belegbaren Aussagen: auf die Startseite umleiten. */}
            <Route path="/compare" element={<Navigate to="/" replace />} />
            {/* Die Kurz-Anleitung ist in der Anleitung aufgegangen. */}
            <Route path="/tutorial" element={<Navigate to="/guide" replace />} />
            <Route path="/parent/manage" element={<ParentManage />} />

            <Route element={<AuthAppShell />}>
              <Route path="/login" element={<Login />} />
              {/* Spieler haben keinen Verein als Trainer: eigene Anmeldeprüfung in der Seite, kein Onboarding. */}
              <Route path="/player-portal" element={<PlayerPortal />} />
              <Route element={<ProtectedOutlet />}>
                <Route path="/onboarding" element={<Onboarding />} />
                <Route element={<PersistentAppShell />}>
                  <Route path="/dashboard" element={<Dashboard />} />
                  <Route path="/matches" element={<Matches />} />
                  <Route path="/matches/new" element={<NewMatch />} />
                  <Route path="/matches/:id" element={<MatchReport />} />
                  <Route path="/matches/:id/processing" element={<ProcessingPage />} />
                  <Route path="/players" element={<Players />} />
                  <Route path="/fields" element={<Fields />} />
                  <Route path="/fields/:id/calibrate" element={<FieldCalibration />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="/assistant" element={<Assistant />} />
                  <Route path="/admin" element={<Admin />} />
                  {/* Trends gehören jetzt zur Saison, Hinweise zur Startseite. */}
                  <Route path="/trends" element={<Navigate to="/season" replace />} />
                  <Route path="/players/compare" element={<PlayerCompare />} />
                  <Route path="/players/:id" element={<PlayerProfile />} />
                  <Route path="/match-prep" element={<MatchPrep />} />
                  <Route path="/season" element={<Season />} />
                  <Route path="/labs" element={<Labs />} />
                  <Route path="/season/wrapped" element={<SeasonWrapped />} />
                  <Route path="/inbox" element={<Navigate to="/dashboard#hinweise" replace />} />
                </Route>
              </Route>
            </Route>

            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
        </RouteErrorBoundary>
      </BrowserRouter>
    </QueryClientProvider>
  </ThemeProvider>
);

export default App;
