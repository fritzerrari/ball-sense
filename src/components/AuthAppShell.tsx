import { Outlet } from "react-router-dom";
import { AuthProvider } from "./AuthProvider";
import ProtectedRoute from "./ProtectedRoute";

/**
 * Alles, was die Anmeldung braucht, lädt erst mit diesem Modul.
 * So bleibt die Supabase-Bibliothek aus dem Start-Paket der Landingpage.
 */
export default function AuthAppShell() {
  return (
    <AuthProvider>
      <Outlet />
    </AuthProvider>
  );
}

/** Layout-Route: Seiten darunter nur mit Anmeldung (und Verein, außer Onboarding). */
export function ProtectedOutlet() {
  return (
    <ProtectedRoute>
      <Outlet />
    </ProtectedRoute>
  );
}
