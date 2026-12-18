import { useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { WifiOff } from "lucide-react";
import { useAuth } from "./AuthProvider";

export default function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading, clubId, isSuperAdmin, clubLoadError } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center" role="status">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-muted-foreground">Laden...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    const redirectTo = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to={`/login?redirect=${encodeURIComponent(redirectTo)}`} replace />;
  }

  // Vereinsdaten nicht ladbar (Netz weg): NICHT zur Vereinsanlage schicken,
  // sonst legen Trainer mit schlechtem Empfang versehentlich einen zweiten Verein an.
  if (!clubId && !isSuperAdmin && clubLoadError) {
    return <ClubLoadErrorScreen />;
  }

  if (!clubId && !isSuperAdmin && location.pathname !== "/onboarding") {
    return <Navigate to="/onboarding" replace />;
  }

  return <>{children}</>;
}

function ClubLoadErrorScreen() {
  const { refreshClubData } = useAuth();
  const [retrying, setRetrying] = useState(false);

  const retry = async () => {
    setRetrying(true);
    try {
      await refreshClubData();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-background flex items-center justify-center p-6">
      <div className="max-w-sm text-center space-y-4" role="alert">
        <WifiOff className="h-10 w-10 text-muted-foreground mx-auto" aria-hidden="true" />
        <div className="space-y-1">
          <h1 className="font-display text-xl font-bold">Keine Verbindung</h1>
          <p className="text-sm text-muted-foreground">
            Deine Vereinsdaten konnten gerade nicht geladen werden. Prüfe die Internetverbindung und versuche es erneut.
          </p>
        </div>
        <button
          type="button"
          onClick={retry}
          disabled={retrying}
          className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground disabled:opacity-60"
        >
          {retrying ? "Wird geladen…" : "Erneut versuchen"}
        </button>
      </div>
    </div>
  );
}
