import { ReactNode, Suspense, createContext, useContext, useEffect, useRef, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { BookOpen, ChevronRight, Download, LogOut, MoreHorizontal } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./AuthProvider";
import { ThemeToggle } from "./ThemeToggle";
import { LanguageToggle } from "./LanguageToggle";
import { MobileInstallFab } from "./MobileInstallFab";
import { NotificationBell } from "./NotificationBell";
import ErrorBoundary from "./ErrorBoundary";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useTranslation } from "@/lib/i18n";
import { ClubCrest } from "@/components/matchday/primitives";
import { HELP_LINKS, NAV_AREAS, activeItem, areaForPath, showsAreaTabs, visibleItems, type NavArea } from "@/lib/navigation";
import { cn } from "@/lib/utils";

/**
 * Der App-Rahmen wird einmal als Layout-Route gerendert und bleibt beim Seitenwechsel stehen
 * (kein Flackern, Live-Abo der Coach-Inbox bleibt bestehen). Seiten rufen weiterhin
 * <AppLayout> auf; innerhalb des Rahmens reicht das nur noch den Inhalt durch.
 */
const InShellContext = createContext(false);

export default function AppLayout({ children }: { children: ReactNode }) {
  const inShell = useContext(InShellContext);
  return inShell ? <>{children}</> : <AppFrame>{children}</AppFrame>;
}

/** Layout-Route für alle geschützten App-Seiten. */
export function PersistentAppShell() {
  const location = useLocation();

  // Neue Seite beginnt oben (der Rahmen bleibt, das Dokument scrollt sonst weiter unten weiter).
  useEffect(() => {
    if (!location.hash) window.scrollTo(0, 0);
  }, [location.pathname, location.hash]);

  return (
    <AppFrame>
      <InShellContext.Provider value={true}>
        <ErrorBoundary variant="page" resetKeys={[location.pathname]}>
          <Suspense fallback={<PageSpinner />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </InShellContext.Provider>
    </AppFrame>
  );
}

function PageSpinner() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center" role="status" aria-label="Seite wird geladen">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-foreground border-t-transparent" />
    </div>
  );
}

function useIsAdmin(userId: string | undefined) {
  const { data } = useQuery({
    queryKey: ["user_role_sidebar", userId],
    queryFn: async () => {
      const { data: role } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userId!)
        .eq("role", "admin")
        .maybeSingle();
      return !!role;
    },
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
  });
  return !!data;
}

/** Live-Hinweise der Coach-Inbox als Toast – einmal abonniert, nicht bei jedem Seitenwechsel neu. */
function useCoachInboxToasts(clubId: string | null) {
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;

  useEffect(() => {
    if (!clubId) return;
    let cancelled = false;
    let cleanup: (() => void) | null = null;
    (async () => {
      const { toast } = await import("sonner");
      if (cancelled) return;
      const channel = supabase
        .channel(`coach-inbox-${clubId}`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "coach_inbox_items", filter: `club_id=eq.${clubId}` },
          (payload) => {
            const item = payload.new as { category?: string; title?: string; body?: string | null };
            const icons: Record<string, string> = { warning: "⚠️", praise: "🏆", tactic: "♟️", fitness: "💪", development: "📈", admin: "📋" };
            toast(`${icons[item.category ?? ""] ?? "💡"} ${item.title ?? "Neuer Hinweis"}`, {
              description: item.body?.slice(0, 120),
              action: { label: "Ansehen", onClick: () => navigateRef.current("/dashboard#hinweise") },
              duration: 8000,
            });
          },
        )
        .subscribe();
      cleanup = () => {
        supabase.removeChannel(channel);
      };
    })();
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [clubId]);
}

function AppFrame({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, clubId, clubName, clubPlan, clubLogoUrl, signOut } = useAuth();
  const { t } = useTranslation();
  const [moreOpen, setMoreOpen] = useState(false);
  const isAdmin = useIsAdmin(user?.id);
  useCoachInboxToasts(clubId);

  const pathname = location.pathname;
  const currentArea = areaForPath(pathname);
  const planLabel = clubPlan === "starter" ? "Starter" : clubPlan === "club" ? "Club" : clubPlan === "pro" ? "Pro" : "Trial";

  // "Mehr" schließen, sobald eine Seite gewählt wurde.
  useEffect(() => setMoreOpen(false), [pathname]);

  const handleSignOut = async () => {
    await signOut();
    navigate("/login");
  };

  const areaLink = (area: NavArea) => {
    const active = currentArea?.key === area.key;
    const items = visibleItems(area, isAdmin);
    const current = active ? activeItem(area, pathname) : null;
    return (
      <div key={area.key}>
        <Link
          to={area.href}
          aria-current={active && pathname === area.href ? "page" : undefined}
          className={cn(
            "relative flex min-h-11 items-center gap-3 rounded-md px-3 text-[15px] font-semibold transition-colors",
            active
              ? "bg-sidebar-accent text-foreground before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-full before:bg-club before:content-['']"
              : "text-muted-foreground hover:bg-sidebar-accent hover:text-foreground",
          )}
        >
          <area.icon className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{area.label}</span>
        </Link>
        {active && items.length > 1 && (
          <ul className="mb-1 ml-[1.375rem] mt-0.5 space-y-0.5 border-l border-sidebar-border pl-3">
            {items.map((item) => (
              <li key={item.href}>
                <Link
                  to={item.href}
                  aria-current={current?.href === item.href ? "page" : undefined}
                  className={cn(
                    "flex min-h-10 items-center rounded-md px-2 text-sm transition-colors",
                    current?.href === item.href ? "font-semibold text-foreground" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  };

  const bottomArea = (key: NavArea["key"], label?: string) => {
    const area = NAV_AREAS.find((a) => a.key === key)!;
    const active = currentArea?.key === key;
    return (
      <Link
        key={key}
        to={area.href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "relative flex min-h-14 flex-col items-center justify-center gap-1 text-xs",
          active ? "font-semibold text-foreground before:absolute before:top-0 before:h-[3px] before:w-8 before:rounded-b-full before:bg-primary before:content-['']" : "font-medium text-muted-foreground",
        )}
      >
        <area.icon className="h-6 w-6" aria-hidden="true" />
        <span>{label ?? area.label}</span>
      </Link>
    );
  };

  const moreActive = currentArea?.key === "saison" || currentArea?.key === "verein" || currentArea?.key === "labs";
  const tabsArea = currentArea && showsAreaTabs(currentArea, pathname, isAdmin) ? currentArea : null;
  const tabsCurrent = tabsArea ? activeItem(tabsArea, pathname) : null;

  return (
    // minmax(0,1fr) + min-w-0: breite Inhalte (Tabellen) scrollen in ihrem Bereich statt die Seite seitlich zu verschieben.
    <div className="min-h-screen bg-background md:grid md:grid-cols-[264px_minmax(0,1fr)]">
      {/* Desktop: Seitenleiste mit fünf Bereichen */}
      <aside className="hidden border-r border-sidebar-border bg-sidebar md:sticky md:top-0 md:flex md:h-screen md:flex-col">
        <div className="px-5 pb-4 pt-5">
          <Link to="/dashboard" className="font-display text-2xl font-extrabold leading-none tracking-tight text-foreground">
            FieldIQ
          </Link>
          <div className="mt-5 flex items-center gap-3">
            <ClubCrest name={clubName} logoUrl={clubLogoUrl} />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">{clubName ?? "Dein Verein"}</p>
              <p className="text-xs text-muted-foreground">Paket {planLabel}</p>
            </div>
          </div>
        </div>

        <div className="px-3 pb-4">
          <Link to="/matches/new" className="flex h-12 items-center justify-center gap-2.5 rounded-lg bg-primary font-display text-lg font-bold text-primary-foreground shadow-[0_10px_24px_-12px_hsl(var(--primary))] transition-colors hover:bg-primary/90">
            <span className="h-3 w-3 rounded-full bg-primary-foreground" aria-hidden="true" />
            Spiel aufnehmen
          </Link>
        </div>

        <nav aria-label="Hauptbereiche" className="flex-1 space-y-1 overflow-y-auto px-3 pb-5">
          {NAV_AREAS.map(areaLink)}
        </nav>

        <div className="space-y-1 border-t border-sidebar-border p-3">
          {HELP_LINKS.map((item) => (
            <Link key={item.href} to={item.href} className="flex min-h-10 items-center gap-3 rounded-md px-3 text-sm text-muted-foreground hover:bg-sidebar-accent hover:text-foreground">
              {item.href === "/install" ? <Download className="h-4 w-4" aria-hidden="true" /> : <BookOpen className="h-4 w-4" aria-hidden="true" />}
              {item.label}
            </Link>
          ))}
          <div className="flex items-center gap-1 px-1 pt-1">
            <LanguageToggle />
            <ThemeToggle />
            <button
              onClick={handleSignOut}
              className="ml-auto flex min-h-10 items-center gap-2 rounded-md px-2 text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground"
            >
              <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t("nav.signout")}</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Inhalt */}
      <main className="min-h-[100dvh] min-w-0 pb-28 md:pb-0">
        {/* Im iPhone-App-Modus klebt der Header unter der Statusleiste; ::before füllt die Fläche darüber. */}
        <header className="sticky top-[env(safe-area-inset-top)] z-30 border-b border-border bg-background/85 backdrop-blur-xl before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-[env(safe-area-inset-top)] before:bg-background before:content-[''] md:border-b-0 md:bg-transparent">
          <div className="flex h-14 items-center gap-3 px-4 md:h-12 md:justify-end md:px-8">
            <Link to="/dashboard" className="flex min-h-11 min-w-0 items-center gap-2.5 md:hidden">
              <ClubCrest name={clubName} logoUrl={clubLogoUrl} size="sm" />
              <span className="truncate font-display text-lg font-semibold">{clubName ?? "FieldIQ"}</span>
            </Link>
            <div className="ml-auto flex items-center gap-1">
              <NotificationBell />
            </div>
          </div>
          {/* Handy: Unterseiten des Bereichs als Reiter (am Desktop stehen sie in der Seitenleiste) */}
          {tabsArea && (
            <nav aria-label={`${tabsArea.label}: Unterseiten`} className="flex gap-1 overflow-x-auto px-4 pb-2 scrollbar-none md:hidden">
              {visibleItems(tabsArea, isAdmin).map((item) => (
                <Link
                  key={item.href}
                  to={item.href}
                  aria-current={tabsCurrent?.href === item.href ? "page" : undefined}
                  className={cn(
                    "flex h-11 shrink-0 items-center rounded-full px-4 text-sm font-medium",
                    tabsCurrent?.href === item.href ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          )}
        </header>

        <div className="px-4 pb-6 pt-4 md:px-8 md:pb-10 md:pt-2">{children}</div>
        <MobileInstallFab />
      </main>

      {/* Handy: Daumen-Navigation mit Aufnahme-Knopf in der Mitte */}
      <nav aria-label="Hauptnavigation" className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
        <div className="grid grid-cols-5 items-end px-1">
          {bottomArea("start")}
          {bottomArea("spiele")}
          <Link
            to="/matches/new"
            aria-label="Spiel aufnehmen"
            className="flex min-h-14 flex-col items-center justify-end gap-1 pb-1.5 text-xs font-semibold text-foreground"
          >
            <span className="-mt-6 flex h-16 w-16 items-center justify-center rounded-full border-4 border-background bg-primary shadow-[0_10px_28px_-8px_hsl(var(--primary))]">
              <span className="h-6 w-6 rounded-full border-[3px] border-primary-foreground bg-primary-foreground/30" aria-hidden="true" />
            </span>
            <span>Aufnehmen</span>
          </Link>
          {bottomArea("team")}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-haspopup="dialog"
            className={cn("flex min-h-14 flex-col items-center justify-center gap-1 text-xs font-medium", moreActive ? "text-foreground" : "text-muted-foreground")}
          >
            <MoreHorizontal className="h-6 w-6" aria-hidden="true" />
            <span>{t("nav.more")}</span>
          </button>
        </div>
      </nav>

      {/* Mehr: Saison, Verein, Labs und Hilfe – nach Bereichen gegliedert */}
      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-xl border-border bg-background pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <SheetHeader>
            <SheetTitle className="font-display text-2xl">{t("nav.more")}</SheetTitle>
            <SheetDescription className="sr-only">Weitere Bereiche und Einstellungen</SheetDescription>
          </SheetHeader>

          <div className="mt-2 space-y-5">
            {NAV_AREAS.filter((a) => a.key === "saison" || a.key === "verein" || a.key === "labs").map((area) => (
              <section key={area.key} aria-label={area.label}>
                <h3 className="flex items-center gap-2 font-display text-lg font-semibold">
                  <area.icon className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                  {area.label}
                </h3>
                <ul className="mt-1 divide-y divide-border">
                  {visibleItems(area, isAdmin).map((item) => (
                    <li key={item.href}>
                      <Link to={item.href} className="flex min-h-12 items-center justify-between text-[15px] font-medium text-foreground">
                        {item.label}
                        <ChevronRight className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            <section aria-label="Hilfe und Darstellung">
              <h3 className="font-display text-lg font-semibold">Hilfe und Darstellung</h3>
              <ul className="mt-1 divide-y divide-border">
                {HELP_LINKS.map((item) => (
                  <li key={item.href}>
                    <Link to={item.href} className="flex min-h-12 items-center justify-between text-[15px] font-medium text-foreground">
                      {item.label}
                      <ChevronRight className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
                <li className="flex min-h-12 items-center gap-2">
                  <span className="text-[15px] font-medium">Sprache und Hell/Dunkel</span>
                  <span className="ml-auto flex items-center gap-1">
                    <LanguageToggle />
                    <ThemeToggle />
                  </span>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={async () => {
                      setMoreOpen(false);
                      await handleSignOut();
                    }}
                    className="flex min-h-12 w-full items-center gap-3 text-[15px] font-medium text-foreground"
                  >
                    <LogOut className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                    {t("nav.signout")}
                  </button>
                </li>
              </ul>
            </section>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
