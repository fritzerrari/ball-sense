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

  const NEW_BADGE = <span className="ml-auto inline-flex items-center rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">Neu</span>;

  const mainItems = [
    { label: t("nav.dashboard"), icon: Home, href: "/dashboard" },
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

  const isActive = (href: string) => {
    if (href === "/dashboard") return location.pathname === "/dashboard";
    return location.pathname.startsWith(href);
  };

  const handleSignOut = async () => {
    await signOut();
    navigate("/login");
  };

  const planLabel = clubPlan === "starter" ? "Starter" : clubPlan === "club" ? "Club" : clubPlan === "pro" ? "Pro" : "Trial";

  return (
    // minmax(0,1fr) + min-w-0: breite Inhalte (Tabellen) scrollen in ihrem Bereich statt die Seite seitlich zu verschieben.
    <div className="min-h-screen bg-background md:grid md:grid-cols-[240px_minmax(0,1fr)]">
      {/* Desktop sidebar */}
      <aside className="hidden border-r border-sidebar-border bg-sidebar md:flex md:min-h-screen md:flex-col">
        <div className="border-b border-sidebar-border px-5 py-5">
          <Link to="/dashboard" className="flex items-center gap-2 font-display text-lg font-bold">
            {clubLogoUrl ? (
              <img src={clubLogoUrl} alt={clubName ?? "FieldIQ"} className="h-9 w-9 rounded-lg border border-border object-cover" />
            ) : (
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-sm font-black text-primary-foreground">F</span>
            )}
            <span>Field<span className="gradient-text">IQ</span></span>
          </Link>
          {clubName && <p className="mt-2 text-sm text-muted-foreground">{clubName}</p>}
        </div>

        <div className="flex-1 space-y-6 px-3 py-5">
          <nav className="space-y-1">
            <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">{t("nav.core")}</p>
            {mainItems.map((item) => (
              <Link
                key={item.href}
                to={item.href}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                  isActive(item.href)
                    ? "border border-primary/20 bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <item.icon className="h-5 w-5 shrink-0" />
                <span>{item.label}</span>
                {(item as any).badge}
              </Link>
            ))}
          </nav>

          <nav className="space-y-1">
            <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">{t("nav.manage")}</p>
            {manageItems.map((item) => (
              <Link
                key={item.href}
                to={item.href}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                  isActive(item.href)
                    ? "border border-primary/20 bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <item.icon className="h-5 w-5 shrink-0" />
                <span>{item.label}</span>
              </Link>
            ))}
          </nav>

          {adminItems.length > 0 && (
            <nav className="space-y-1">
              <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Admin</p>
              {adminItems.map((item) => (
                <Link
                  key={item.href}
                  to={item.href}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                    isActive(item.href)
                      ? "border border-primary/20 bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  <item.icon className="h-5 w-5 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              ))}
            </nav>
          )}
        </div>

        <div className="border-t border-sidebar-border p-3">
          <button
            onClick={handleSignOut}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-muted-foreground transition-all hover:bg-destructive/10 hover:text-destructive"
          >
            <LogOut className="h-5 w-5 shrink-0" />
            <span>{t("nav.signout")}</span>
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="min-h-[100dvh] min-w-0 pb-20 md:pb-0">
        {/* Im iPhone-App-Modus klebt der Header unter der Statusleiste; ::before füllt die Fläche darüber. */}
        <header className="sticky top-[env(safe-area-inset-top)] z-30 border-b border-border bg-background/90 backdrop-blur before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-[env(safe-area-inset-top)] before:bg-background before:content-['']">
          <div className="flex h-14 items-center gap-4 px-4 md:px-6">
            <div className="min-w-0 md:hidden">
              <Link to="/dashboard" className="font-display text-lg font-bold">Field<span className="gradient-text">IQ</span></Link>
            </div>
            <div className="hidden min-w-0 md:block">
              {clubName && <p className="truncate text-sm font-medium font-display">{clubName}</p>}
            </div>
            <div className="ml-auto flex items-center gap-2">
              <NotificationBell />
              <LanguageToggle />
              <ThemeToggle />
              <span className="rounded-full border border-primary/20 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">{planLabel}</span>
            </div>
          </div>
        </header>

        <div className="p-4 md:p-6 lg:p-8">{children}</div>
        <MobileInstallFab />
      </main>

      {/* Mobile bottom navigation — clean 4-tab + more */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 backdrop-blur pb-[env(safe-area-inset-bottom)] md:hidden">
        <div className="grid grid-cols-6 px-1">
          {[
            { label: t("nav.dashboard"), icon: Home, href: "/dashboard" },
            { label: t("nav.matches"), icon: Swords, href: "/matches" },
            { label: t("nav.squad"), icon: Users, href: "/players" },
            { label: t("nav.trends"), icon: TrendingUp, href: "/trends" },
            { label: "Season", icon: Trophy, href: "/season" },
          ].map((item) => (
            <Link
              key={item.href}
              to={item.href}
              className={`flex flex-col items-center gap-0.5 py-2.5 text-[10px] font-medium transition-colors ${
                isActive(item.href) ? "text-primary" : "text-muted-foreground"
              }`}
            >
              <item.icon className={`h-5 w-5 ${isActive(item.href) ? "" : "opacity-70"}`} />
              <span>{item.label}</span>
            </Link>
          ))}

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className="flex flex-col items-center gap-0.5 py-2.5 text-[10px] font-medium text-muted-foreground"
          >
            <MoreHorizontal className="h-5 w-5 opacity-70" />
            <span>{t("nav.more")}</span>
          </button>
        </div>
      </div>

      {/* More sheet */}
      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom" className="rounded-t-3xl border-border bg-background">
          <SheetHeader>
            <SheetTitle className="font-display">{t("nav.more")}</SheetTitle>
            <SheetDescription>{t("nav.manage")}</SheetDescription>
          </SheetHeader>

          <div className="mt-6 space-y-2">
            {[
              { label: t("nav.assistant"), icon: BrainCircuit, href: "/assistant" },
              ...manageItems,
              ...adminItems,
            ].map((item) => (
              <Link
                key={item.href}
                to={item.href}
                onClick={() => setMoreOpen(false)}
                className="flex items-center gap-3 rounded-xl border border-border bg-card/60 px-4 py-3 text-sm font-medium text-foreground"
              >
                <item.icon className="h-5 w-5 text-primary" />
                <span>{item.label}</span>
              </Link>
            ))}

            <button
              type="button"
              onClick={async () => {
                setMoreOpen(false);
                await handleSignOut();
              }}
              className="flex w-full items-center gap-3 rounded-xl border border-border bg-card/60 px-4 py-3 text-sm font-medium text-foreground"
            >
              <LogOut className="h-5 w-5 text-primary" />
              <span>{t("nav.signout")}</span>
            </button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
