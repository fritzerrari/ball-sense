import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Footer } from "./Footer";

/**
 * Rahmen für öffentliche Seiten (Anleitung, Installieren, Rechtliches, 404).
 * Bewusst ohne Supabase und Anmeldestatus, damit die Seiten schnell laden.
 */
export function PublicShell({ children, back, wide = false }: { children: ReactNode; back?: { to: string; label: string }; wide?: boolean }) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <a href="#inhalt" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2">
        Zum Inhalt
      </a>
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-4">
          <Link to="/" className="inline-flex h-11 items-center font-display text-2xl font-bold leading-none">
            FieldIQ
          </Link>
          <nav aria-label="Konto" className="flex items-center gap-1">
            <ThemeToggle />
            <Link to="/login" className="inline-flex h-11 items-center px-3 text-sm font-medium">
              Anmelden
            </Link>
            <Button asChild className="hidden h-11 sm:inline-flex">
              <Link to="/login?mode=register">Kostenlos testen</Link>
            </Button>
          </nav>
        </div>
      </header>
      <main id="inhalt" className={`mx-auto w-full flex-1 px-4 pb-16 pt-6 ${wide ? "max-w-5xl" : "max-w-3xl"}`}>
        {back && (
          <Link to={back.to} className="-ml-1 mb-4 inline-flex min-h-11 items-center gap-1.5 px-1 text-sm font-medium text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {back.label}
          </Link>
        )}
        {children}
      </main>
      <Footer />
    </div>
  );
}
