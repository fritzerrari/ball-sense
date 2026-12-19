import { Link } from "react-router-dom";

const LINK = "inline-flex min-h-11 min-w-11 items-center text-sm text-muted-foreground hover:text-foreground";

export function Footer() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:grid-cols-[1.5fr_1fr_1fr]">
        <div>
          <p className="font-display text-2xl font-bold">FieldIQ</p>
          <p className="mt-2 max-w-xs text-sm text-muted-foreground">Spielberichte für den Amateur- und Jugendfußball, mit dem Handy am Spielfeldrand.</p>
        </div>
        <nav aria-label="Hilfe">
          <p className="text-sm font-semibold">Hilfe</p>
          <ul className="mt-1">
            <li><Link to="/tutorial" className={LINK}>Anleitung</Link></li>
            <li><Link to="/install" className={LINK}>App installieren</Link></li>
            <li><Link to="/login" className={LINK}>Anmelden</Link></li>
          </ul>
        </nav>
        <nav aria-label="Rechtliches">
          <p className="text-sm font-semibold">Rechtliches</p>
          <ul className="mt-1">
            <li><Link to="/legal/impressum" className={LINK}>Impressum</Link></li>
            <li><Link to="/legal/datenschutz" className={LINK}>Datenschutz</Link></li>
            <li><Link to="/legal/agb" className={LINK}>AGB</Link></li>
          </ul>
        </nav>
      </div>
      <div className="mx-auto max-w-6xl border-t border-border px-4 py-6 text-sm text-muted-foreground">© {new Date().getFullYear()} FieldIQ</div>
    </footer>
  );
}
