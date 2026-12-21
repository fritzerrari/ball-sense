import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { PublicShell } from "@/components/landing/PublicShell";

/** 404: freundlich auf Deutsch, mit Wegen zurück. Ohne Supabase (liegt im Start-Paket). */
export default function NotFound() {
  return (
    <PublicShell>
      <div className="py-12">
        <p className="font-display text-7xl font-bold leading-none text-muted-foreground" aria-hidden="true">
          404
        </p>
        <h1 className="mt-4 font-display text-4xl font-bold leading-tight">Diese Seite gibt es nicht</h1>
        <p className="mt-3 max-w-prose text-[15px] text-muted-foreground">
          Vielleicht ist der Link alt oder hat einen Tippfehler. Von hier geht es weiter:
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Button asChild className="h-12 text-base">
            <Link to="/dashboard">Zur App</Link>
          </Button>
          <Button asChild variant="outline" className="h-12 text-base">
            <Link to="/">Zur Startseite</Link>
          </Button>
          <Button asChild variant="ghost" className="h-12 text-base">
            <Link to="/guide">Anleitung</Link>
          </Button>
        </div>
      </div>
    </PublicShell>
  );
}
