import { ReactNode, useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Brain,
  BookOpen,
  BrainCircuit,
  Inbox,
  Download,
  Home,
  LogOut,
  Map,
  MoreHorizontal,
  Settings,
  Shield,
  Users,
  Swords,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./AuthProvider";
import { ThemeToggle } from "./ThemeToggle";
import { LanguageToggle } from "./LanguageToggle";
import { MobileInstallFab } from "./MobileInstallFab";
import { NotificationBell } from "./NotificationBell";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useTranslation } from "@/lib/i18n";
import { ClubCrest } from "@/components/matchday/primitives";

export default function AppLayout({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, clubName, clubPlan, clubLogoUrl, signOut } = useAuth();
  const { t } = useTranslation();
  const [moreOpen, setMoreOpen] = useState(false);

  const { data: isAdmin } = useQuery({
    queryKey: ["user_role_sidebar", user?.id],
    queryFn: async () => {
      if (!user) return false;
      const { data } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id)
        .eq("role", "admin")
        .maybeSingle();
      return !!data;
    },
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
  });

  // Block E: Realtime Coach-Inbox toast
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    let cleanup: (() => void) | null = null;
    (async () => {
      const { data: prof } = await supabase
        .from("profiles").select("club_id").eq("user_id", user.id).maybeSingle();
      const clubId = prof?.club_id;
      if (!clubId || cancelled) return;
      const { toast } = await import("sonner");
      const channel = supabase
        .channel(`coach-inbox-${clubId}`)
        .on("postgres_changes",
          { event: "INSERT", schema: "public", table: "coach_inbox_items", filter: `club_id=eq.${clubId}` },
          (payload) => {
            const item: any = payload.new;
            const icons: Record<string, string> = { warning: "⚠️", praise: "🏆", tactic: "♟️", fitness: "💪", development: "📈", admin: "📋" };
            toast(`${icons[item.category] ?? "💡"} ${item.title}`, {
              description: item.body?.slice(0, 120),
              action: { label: "Ansehen", onClick: () => navigate("/inbox") },
              duration: 8000,
            });
          })
        .subscribe();
      cleanup = () => { supabase.removeChannel(channel); };
    })();
    return () => { cancelled = true; cleanup?.(); };
  }, [user, navigate]);

  const NEW_BADGE = <span className="ml-auto inline-flex items-center rounded-[3px] bg-yellow-card px-1.5 py-0.5 text-[11px] font-semibold leading-none text-ink">Neu</span>;

  const mainItems = [
    { label: "Start", icon: Home, href: "/dashboard" },
    { label: t("nav.matches"), icon: Swords, href: "/matches" },
    { label: t("nav.squad"), icon: Users, href: "/players" },
    { label: t("nav.trends"), icon: TrendingUp, href: "/trends" },
    { label: t("nav.matchPrep") ?? "Spielvorbereitung", icon: Brain, href: "/match-prep" },
    { label: "Season Hub", icon: Trophy, href: "/season" },
    { label: "Saison-Wrapped", icon: Trophy, href: "/season/wrapped", badge: NEW_BADGE },
    { label: t("nav.assistant"), icon: BrainCircuit, href: "/assistant" },
    { label: "Coach-Inbox", icon: Inbox, href: "/inbox", badge: NEW_BADGE },
  ];

  const manageItems = [
    { label: t("nav.fields"), icon: Map, href: "/fields" },
    { label: t("nav.settings"), icon: Settings, href: "/settings" },
    { label: t("nav.install"), icon: Download, href: "/install" },
    { label: "Tutorial", icon: BookOpen, href: "/tutorial" },
  ];

  const adminItems = isAdmin ? [{ label: t("nav.admin"), icon: Shield, href: "/admin" }] : [];

  // Mobil: vier Ziele plus Aufnahme-Knopf in der Mitte; alles Weitere unter "Mehr".
  const bottomLeft = [
    { label: "Start", icon: Home, href: "/dashboard" },
    { label: t("nav.matches"), icon: Swords, href: "/matches" },
  ];
  const bottomRight = [{ label: "Team", icon: Users, href: "/players" }];
  const moreItems = [
    { label: t("nav.trends"), icon: TrendingUp, href: "/trends" },
    { label: t("nav.matchPrep") ?? "Spielvorbereitung", icon: Brain, href: "/match-prep" },
    { label: "Season Hub", icon: Trophy, href: "/season" },
    { label: "Saison-Wrapped", icon: Trophy, href: "/season/wrapped" },
    { label: t("nav.assistant"), icon: BrainCircuit, href: "/assistant" },
    { label: "Coach-Inbox", icon: Inbox, href: "/inbox" },
    ...manageItems,
    ...adminItems,
  ];

  const isActive = (href: string) => {
    if (href === "/dashboard") return location.pathname === "/dashboard";
    return location.pathname.startsWith(href);
  };

  const handleSignOut = async () => {
    await signOut();
    navigate("/login");
  };

  const planLabel = clubPlan === "starter" ? "Starter" : clubPlan === "club" ? "Club" : clubPlan === "pro" ? "Pro" : "Trial";

  const navLink = (item: { label: string; icon: typeof Home; href: string; badge?: ReactNode }) => (
    <Link
      key={item.href}
      to={item.href}
      aria-current={isActive(item.href) ? "page" : undefined}
      className={`relative flex min-h-11 items-center gap-3 rounded-md px-3 text-[15px] font-medium transition-colors ${
        isActive(item.href)
          ? "bg-sidebar-accent text-foreground before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-full before:bg-club before:content-['']"
          : "text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
      }`}
    >
      <item.icon className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span>{item.label}</span>
      {item.badge}
    </Link>
  );

  const bottomLink = (item: { label: string; icon: typeof Home; href: string }) => (
    <Link
      key={item.href}
      to={item.href}
      aria-current={isActive(item.href) ? "page" : undefined}
      className={`flex min-h-14 flex-col items-center justify-center gap-1 text-xs font-medium ${
        isActive(item.href) ? "text-foreground" : "text-muted-foreground"
      }`}
    >
      <item.icon className="h-6 w-6" aria-hidden="true" />
      <span>{item.label}</span>
    </Link>
  );

  return (
    // minmax(0,1fr) + min-w-0: breite Inhalte (Tabellen) scrollen in ihrem Bereich statt die Seite seitlich zu verschieben.
    <div className="min-h-screen bg-background md:grid md:grid-cols-[248px_minmax(0,1fr)]">
      {/* Desktop: Seitenleiste */}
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

        <div className="flex-1 space-y-6 overflow-y-auto px-3 pb-5">
          <nav aria-label={t("nav.core")} className="space-y-0.5">
            {mainItems.map(navLink)}
          </nav>
          <nav aria-label={t("nav.manage")} className="space-y-0.5">
            <p className="px-3 pb-1 text-xs font-medium text-muted-foreground">{t("nav.manage")}</p>
            {manageItems.map(navLink)}
          </nav>
          {adminItems.length > 0 && (
            <nav aria-label="Admin" className="space-y-0.5">
              <p className="px-3 pb-1 text-xs font-medium text-muted-foreground">Admin</p>
              {adminItems.map(navLink)}
            </nav>
          )}
        </div>

        <div className="border-t border-sidebar-border p-3">
          <div className="mb-2 flex items-center gap-1 px-1">
            <LanguageToggle />
            <ThemeToggle />
          </div>
          <button
            onClick={handleSignOut}
            className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground"
          >
            <LogOut className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{t("nav.signout")}</span>
          </button>
        </div>
      </aside>

      {/* Inhalt */}
      <main className="min-h-[100dvh] min-w-0 pb-28 md:pb-0">
        {/* Im iPhone-App-Modus klebt der Header unter der Statusleiste; ::before füllt die Fläche darüber. */}
        <header className="sticky top-[env(safe-area-inset-top)] z-30 border-b border-border bg-background before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-[env(safe-area-inset-top)] before:bg-background before:content-[''] md:border-b-0 md:bg-transparent">
          <div className="flex h-14 items-center gap-3 px-4 md:h-12 md:justify-end md:px-8">
            <Link to="/dashboard" className="flex min-w-0 items-center gap-2.5 md:hidden">
              <ClubCrest name={clubName} logoUrl={clubLogoUrl} size="sm" />
              <span className="truncate font-display text-lg font-semibold">{clubName ?? "FieldIQ"}</span>
            </Link>
            <div className="ml-auto flex items-center gap-1">
              <NotificationBell />
            </div>
          </div>
        </header>

        <div className="px-4 pb-6 pt-4 md:px-8 md:pb-10 md:pt-2">{children}</div>
        <MobileInstallFab />
      </main>

      {/* Mobil: Daumen-Navigation mit Aufnahme-Knopf in der Mitte */}
      <nav
        aria-label="Hauptnavigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <div className="grid grid-cols-5 items-end px-1">
          {bottomLeft.map(bottomLink)}
          <Link
            to="/matches/new"
            aria-label="Spiel aufnehmen"
            className="flex min-h-14 flex-col items-center justify-end gap-1 pb-1.5 text-xs font-semibold text-foreground"
          >
            <span className="-mt-6 flex h-16 w-16 items-center justify-center rounded-full border-4 border-background bg-primary">
              <span className="h-5 w-5 rounded-full bg-red-card" aria-hidden="true" />
            </span>
            <span>Aufnehmen</span>
          </Link>
          {bottomRight.map(bottomLink)}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className="flex min-h-14 flex-col items-center justify-center gap-1 text-xs font-medium text-muted-foreground"
          >
            <MoreHorizontal className="h-6 w-6" aria-hidden="true" />
            <span>{t("nav.more")}</span>
          </button>
        </div>
      </nav>

      {/* Mehr */}
      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-xl border-border bg-background pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <SheetHeader>
            <SheetTitle className="font-display text-2xl">{t("nav.more")}</SheetTitle>
            <SheetDescription className="sr-only">Weitere Bereiche und Einstellungen</SheetDescription>
          </SheetHeader>

          <div className="mt-4 divide-y divide-border">
            {moreItems.map((item) => (
              <Link
                key={item.href}
                to={item.href}
                onClick={() => setMoreOpen(false)}
                className="flex min-h-12 items-center gap-3 text-[15px] font-medium text-foreground"
              >
                <item.icon className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            ))}
            <div className="flex min-h-12 items-center gap-2">
              <span className="text-[15px] font-medium">Darstellung</span>
              <span className="ml-auto flex items-center gap-1">
                <LanguageToggle />
                <ThemeToggle />
              </span>
            </div>
            <button
              type="button"
              onClick={async () => {
                setMoreOpen(false);
                await handleSignOut();
              }}
              className="flex min-h-12 w-full items-center gap-3 text-[15px] font-medium text-foreground"
            >
              <LogOut className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
              <span>{t("nav.signout")}</span>
            </button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
