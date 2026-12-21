import { Button } from "@/components/ui/button";
import { Link, useNavigate, useSearchParams, Navigate } from "react-router-dom";
import { useId, useMemo, useRef, useState } from "react";
import { ArrowLeft, Camera, Download, Eye, EyeOff, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useIsMobile } from "@/hooks/use-mobile";
import { usePwaInstall } from "@/hooks/use-pwa-install";
import { toast } from "sonner";
import { useAuth } from "@/components/AuthProvider";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Checkbox } from "@/components/ui/checkbox";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { cn } from "@/lib/utils";

function getPasswordStrength(pw: string): { score: number; label: string; color: string } {
  let score = 0;
  if (pw.length >= 6) score++;
  if (pw.length >= 10) score++;
  if (/[A-Z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;

  if (score <= 1) return { score: 20, label: "Sehr schwach", color: "bg-red-card" };
  if (score === 2) return { score: 40, label: "Schwach", color: "bg-red-card" };
  if (score === 3) return { score: 60, label: "Mittel", color: "bg-yellow-card" };
  if (score === 4) return { score: 80, label: "Stark", color: "bg-win" };
  return { score: 100, label: "Sehr stark", color: "bg-win" };
}

/** login/register: Formular · reset: Link anfordern · update: neues Passwort nach dem Link aus der Mail */
type LoginMode = "login" | "register" | "reset" | "update";

const INPUT =
  "h-12 w-full rounded-md border border-input bg-card px-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function Wordmark() {
  return (
    <Link to="/" className="inline-flex h-11 items-center font-display text-2xl font-bold leading-none">
      FieldIQ
    </Link>
  );
}

function PasswordField({
  id,
  value,
  onChange,
  autoComplete,
  showStrength,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  showStrength?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const strength = getPasswordStrength(value);
  return (
    <div>
      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          minLength={6}
          required
          className={cn(INPUT, "pr-12")}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
          aria-label={visible ? "Passwort verbergen" : "Passwort anzeigen"}
        >
          {visible ? <EyeOff className="h-5 w-5" aria-hidden="true" /> : <Eye className="h-5 w-5" aria-hidden="true" />}
        </button>
      </div>
      {showStrength && value.length > 0 && (
        <div className="mt-2 flex items-center gap-3">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
            <div className={cn("h-full rounded-full transition-all", strength.color)} style={{ width: `${strength.score}%` }} />
          </div>
          <span className="text-sm text-muted-foreground">{strength.label}</span>
        </div>
      )}
    </div>
  );
}

export default function Login() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isMobile = useIsMobile();
  const { isStandalone, install, deferredPrompt } = usePwaInstall();
  const redirectTarget = safeRedirectPath(searchParams.get("redirect"));
  const ids = { club: useId(), email: useId(), password: useId(), tos: useId() };

  const [installSkipped, setInstallSkipped] = useState(() => {
    try {
      const skippedAt = Number(localStorage.getItem("pwa-install-skipped-at") ?? "0");
      return skippedAt > 0 && Date.now() - skippedAt < 1000 * 60 * 60 * 24 * 30; // 30 Tage
    } catch {
      return false;
    }
  });

  const initialMode = useMemo<LoginMode>(() => {
    const paramMode = searchParams.get("mode");
    if (paramMode === "login" || paramMode === "register" || paramMode === "reset" || paramMode === "update") return paramMode;
    // Link aus der Passwort-Mail ohne mode-Parameter
    if (typeof window !== "undefined" && /(^#|&)type=recovery(&|$)/.test(window.location.hash)) return "update";
    return "login";
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [mode, setMode] = useState<LoginMode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [clubName, setClubName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [acceptedTos, setAcceptedTos] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const failCountRef = useRef(0);
  const lockedUntilRef = useRef<number>(0);

  // Wer gezielt kommt (Anmelden/Registrieren/Rücksprung/Passwort), sieht kein Start-Menü dazwischen.
  const cameWithIntent = !!(searchParams.get("mode") || searchParams.get("redirect") || initialMode === "update");
  const showInstallScreen = isMobile && !isStandalone && !installSkipped && !cameWithIntent;

  if (!loading && user && mode !== "update") {
    return <Navigate to={redirectTarget} replace />;
  }

  const isLogin = mode === "login";
  const isRegister = mode === "register";

  const handleSkipInstall = () => {
    setInstallSkipped(true);
    try {
      localStorage.setItem("pwa-install-skipped-at", String(Date.now()));
    } catch {
      // privater Modus: Auswahl gilt nur für diese Sitzung
    }
  };

  const createClubForUser = async () => {
    const { error } = await supabase.rpc("create_user_club", { _name: clubName.trim() });
    if (error) throw error;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    if (Date.now() < lockedUntilRef.current) {
      const secs = Math.ceil((lockedUntilRef.current - Date.now()) / 1000);
      toast.error(`Zu viele Versuche. Bitte warte ${secs} Sekunden.`);
      return;
    }
    if (!email.trim() || !password.trim()) {
      toast.error("Bitte E-Mail und Passwort eingeben.");
      return;
    }
    if (isRegister && !clubName.trim()) {
      toast.error("Bitte den Vereinsnamen eingeben.");
      return;
    }
    if (password.length < 6) {
      toast.error("Das Passwort braucht mindestens 6 Zeichen.");
      return;
    }
    if (isRegister && !acceptedTos) {
      toast.error("Bitte AGB und Datenschutzerklärung bestätigen.");
      return;
    }

    setSubmitting(true);
    try {
      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          failCountRef.current++;
          if (failCountRef.current >= 5) {
            lockedUntilRef.current = Date.now() + 60000;
            failCountRef.current = 0;
            toast.error("Zu viele Fehlversuche. Anmeldung für 60 Sekunden gesperrt.");
            return;
          }
          if (error.message.includes("Invalid login")) toast.error("E-Mail oder Passwort stimmt nicht.");
          else if (error.message.includes("Email not confirmed")) toast.error("Bitte bestätige zuerst deine E-Mail-Adresse.");
          else toast.error(error.message);
          return;
        }
        failCountRef.current = 0;
        toast.success("Angemeldet");
        navigate(redirectTarget);
      } else {
        const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (signUpError) {
          toast.error(signUpError.message);
          return;
        }
        if (!signUpData.user) {
          toast.error("Registrierung hat nicht geklappt.");
          return;
        }
        if (signUpData.session) {
          await createClubForUser();
          toast.success("Konto angelegt. Willkommen bei FieldIQ.");
          navigate("/onboarding");
        } else {
          toast.success("Fast geschafft: Bitte bestätige deine E-Mail-Adresse über den Link in der Mail.");
        }
      }
    } catch {
      toast.error("Ein unerwarteter Fehler ist aufgetreten.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !email.trim()) return;
    setSubmitting(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/login?mode=update`,
      });
      if (error) throw error;
      setResetSent(true);
    } catch {
      toast.error("Der Link konnte nicht verschickt werden. Bitte später erneut versuchen.");
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (password.length < 6) {
      toast.error("Das Passwort braucht mindestens 6 Zeichen.");
      return;
    }
    setSubmitting(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      toast.success("Neues Passwort gespeichert");
      navigate(redirectTarget, { replace: true });
    } catch {
      toast.error("Das Passwort konnte nicht gespeichert werden. Fordere bitte einen neuen Link an.");
    } finally {
      setSubmitting(false);
    }
  };

  if (showInstallScreen) {
    return (
      <div className="flex min-h-screen flex-col bg-background px-4 pb-8 pt-3">
        <div className="flex items-center justify-between">
          <Wordmark />
          <ThemeToggle />
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-8 py-8">
          <h1 className="font-display text-5xl font-bold leading-[0.95]">Was möchtest du tun?</h1>
          <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
            <li>
              <Link to="/camera" className="flex min-h-[4.5rem] items-center gap-4 px-4 py-3 hover:bg-raised">
                <Camera className="h-6 w-6 shrink-0" aria-hidden="true" />
                <span>
                  <span className="block font-display text-xl font-semibold leading-tight">Als Helfer filmen</span>
                  <span className="block text-sm text-muted-foreground">Mit dem Kamera-Code vom Trainer</span>
                </span>
              </Link>
            </li>
            <li>
              <Link to="/login?mode=login" onClick={handleSkipInstall} className="flex min-h-[4.5rem] items-center gap-4 px-4 py-3 hover:bg-raised">
                <span aria-hidden="true" className="w-6 shrink-0 text-center font-display text-xl font-bold">→</span>
                <span>
                  <span className="block font-display text-xl font-semibold leading-tight">Anmelden</span>
                  <span className="block text-sm text-muted-foreground">Du hast schon ein Konto</span>
                </span>
              </Link>
            </li>
            <li>
              <Link to="/login?mode=register" onClick={handleSkipInstall} className="flex min-h-[4.5rem] items-center gap-4 px-4 py-3 hover:bg-raised">
                <span aria-hidden="true" className="w-6 shrink-0 text-center font-display text-xl font-bold">+</span>
                <span>
                  <span className="block font-display text-xl font-semibold leading-tight">Konto anlegen</span>
                  <span className="block text-sm text-muted-foreground">Für Trainerinnen und Trainer</span>
                </span>
              </Link>
            </li>
          </ul>
          {!isStandalone && (
            <div className="space-y-2 text-sm text-muted-foreground">
              <p>Tipp: Als App auf dem Startbildschirm startet FieldIQ schneller und im Vollbild.</p>
              {deferredPrompt ? (
                <Button variant="outline" className="h-11" onClick={() => void install()}>
                  <Download className="mr-2 h-4 w-4" aria-hidden="true" /> App installieren
                </Button>
              ) : (
                <Link to="/install" className="inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4">
                  So installierst du die App
                </Link>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background px-4 pb-10 pt-3">
      <div className="flex items-center justify-between">
        <Wordmark />
        <ThemeToggle />
      </div>

      <main className="mx-auto w-full max-w-sm flex-1 space-y-6 pt-6 sm:pt-12">
        <Link to="/" className="-ml-1 inline-flex min-h-11 items-center gap-1.5 px-1 text-sm font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Zur Startseite
        </Link>

        {mode === "update" ? (
          <section className="space-y-5">
            <h1 className="font-display text-4xl font-bold leading-none">Neues Passwort</h1>
            {loading ? (
              <p className="flex items-center gap-2 text-[15px] text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> Link wird geprüft …
              </p>
            ) : user ? (
              <form onSubmit={handlePasswordUpdate} className="space-y-4">
                <p className="text-[15px] text-muted-foreground">Für {user.email}. Mindestens 6 Zeichen.</p>
                <div>
                  <label htmlFor={ids.password} className="mb-1.5 block text-sm font-medium">Neues Passwort</label>
                  <PasswordField id={ids.password} value={password} onChange={setPassword} autoComplete="new-password" showStrength />
                </div>
                <Button type="submit" className="h-12 w-full text-base" disabled={submitting}>
                  {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                  Passwort speichern
                </Button>
              </form>
            ) : (
              <div className="space-y-4">
                <p className="text-[15px] text-muted-foreground">Der Link ist abgelaufen oder wurde schon benutzt. Fordere einfach einen neuen an.</p>
                <Button className="h-12 w-full text-base" onClick={() => setMode("reset")}>Neuen Link anfordern</Button>
              </div>
            )}
          </section>
        ) : mode === "reset" ? (
          <section className="space-y-5">
            <h1 className="font-display text-4xl font-bold leading-none">Passwort vergessen</h1>
            {resetSent ? (
              <div className="space-y-4" aria-live="polite">
                <p className="text-[15px]">
                  Wenn es ein Konto für <span className="font-medium">{email.trim()}</span> gibt, ist der Link unterwegs. Schau auch im Spam-Ordner nach.
                </p>
                <Button variant="outline" className="h-12 w-full text-base" onClick={() => { setResetSent(false); setMode("login"); }}>
                  Zurück zur Anmeldung
                </Button>
              </div>
            ) : (
              <form onSubmit={handleResetRequest} className="space-y-4">
                <p className="text-[15px] text-muted-foreground">Wir schicken dir einen Link. Damit legst du ein neues Passwort fest.</p>
                <div>
                  <label htmlFor={ids.email} className="mb-1.5 block text-sm font-medium">E-Mail</label>
                  <input id={ids.email} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="trainer@verein.de" className={INPUT} />
                </div>
                <Button type="submit" className="h-12 w-full text-base" disabled={submitting || !email.trim()}>
                  {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                  Link schicken
                </Button>
                <button type="button" onClick={() => setMode("login")} className="inline-flex min-h-11 items-center text-sm font-medium text-muted-foreground hover:text-foreground">
                  Zurück zur Anmeldung
                </button>
              </form>
            )}
          </section>
        ) : (
          <section className="space-y-5">
            <h1 className="font-display text-4xl font-bold leading-none">{isLogin ? "Anmelden" : "Konto anlegen"}</h1>

            <div role="group" aria-label="Anmelden oder Konto anlegen" className="grid grid-cols-2 overflow-hidden rounded-md border border-border bg-card">
              {(["login", "register"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={mode === m}
                  onClick={() => setMode(m)}
                  className={cn("h-11 text-sm font-medium transition-colors", mode === m ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}
                >
                  {m === "login" ? "Anmelden" : "Konto anlegen"}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {isRegister && (
                <div>
                  <label htmlFor={ids.club} className="mb-1.5 block text-sm font-medium">Verein</label>
                  <input id={ids.club} type="text" required autoComplete="organization" value={clubName} onChange={(e) => setClubName(e.target.value)} placeholder="z. B. FC Musterstadt" className={INPUT} />
                </div>
              )}
              <div>
                <label htmlFor={ids.email} className="mb-1.5 block text-sm font-medium">E-Mail</label>
                <input id={ids.email} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="trainer@verein.de" className={INPUT} />
              </div>
              <div>
                <div className="mb-1.5 flex items-baseline justify-between">
                  <label htmlFor={ids.password} className="block text-sm font-medium">Passwort</label>
                  {isLogin && (
                    <button type="button" onClick={() => setMode("reset")} className="text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                      Vergessen?
                    </button>
                  )}
                </div>
                <PasswordField id={ids.password} value={password} onChange={setPassword} autoComplete={isLogin ? "current-password" : "new-password"} showStrength={isRegister} />
              </div>

              {isRegister && (
                <div className="flex items-start gap-3">
                  <Checkbox id={ids.tos} checked={acceptedTos} onCheckedChange={(v) => setAcceptedTos(v === true)} className="mt-0.5 h-5 w-5" />
                  <label htmlFor={ids.tos} className="cursor-pointer text-sm leading-relaxed text-muted-foreground">
                    Ich akzeptiere die{" "}
                    <Link to="/legal/agb" target="_blank" className="font-medium text-foreground underline underline-offset-4">AGB</Link> und die{" "}
                    <Link to="/legal/datenschutz" target="_blank" className="font-medium text-foreground underline underline-offset-4">Datenschutzerklärung</Link>.
                  </label>
                </div>
              )}

              <Button type="submit" className="h-12 w-full text-base" disabled={submitting || (isRegister && !acceptedTos)}>
                {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                {isLogin ? "Anmelden" : "Konto anlegen"}
              </Button>
              {isRegister && <p className="text-sm text-muted-foreground">Early Access: kostenlos, ohne Zahlungsdaten.</p>}
            </form>

            <Link to="/camera" className="flex min-h-14 items-center gap-3 border-t border-border pt-4 text-[15px] text-muted-foreground hover:text-foreground">
              <Camera className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>
                Du filmst als Helfer? <span className="font-medium text-foreground">Kamera-Code eingeben</span>
              </span>
            </Link>
          </section>
        )}
      </main>
    </div>
  );
}
