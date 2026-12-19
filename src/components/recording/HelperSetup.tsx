import { useEffect, useState } from "react";
import { Hand, Heart, Lock, Maximize2, Video } from "lucide-react";
import { Input } from "@/components/ui/input";
import { HELPER_PRIVACY_NOTE, ROLE_COPY, ROLE_ORDER, type CameraRole } from "@/lib/camera-roles";

/**
 * Beitritt für Helfer (Eltern, Betreuer): Rolle wählen, 20-Sekunden-Anleitung,
 * Datenschutz-Hinweis, Gerätename. Ersetzt für Helfer die Kamera-Tipps des Trainers.
 */

const DEVICE_LABEL_KEY = "fieldiq_device_label";

const ROLE_ICON: Record<CameraRole, typeof Video> = {
  overview: Maximize2,
  scenes: Heart,
  events: Hand,
};

interface Props {
  initialRole?: CameraRole | null;
  /** Der Trainer tippt heute selbst: Rolle „Nur Ereignisse“ nicht anbieten. */
  eventLeadOnly?: boolean;
  onStart: (role: CameraRole, deviceLabel: string) => void;
}

export default function HelperSetup({ initialRole = null, eventLeadOnly = false, onStart }: Props) {
  const [role, setRole] = useState<CameraRole | null>(initialRole);
  const [label, setLabel] = useState("");

  useEffect(() => {
    try {
      const stored = localStorage.getItem(DEVICE_LABEL_KEY);
      if (stored && stored.trim()) setLabel(stored.trim());
    } catch { /* privates Surfen */ }
  }, []);

  useEffect(() => {
    if (eventLeadOnly && role === "events") setRole(null);
  }, [eventLeadOnly, role]);

  const copy = role ? ROLE_COPY[role] : null;

  const start = () => {
    if (!role) return;
    const finalLabel = label.trim() || ROLE_COPY[role].short;
    try { localStorage.setItem(DEVICE_LABEL_KEY, finalLabel); } catch { /* egal */ }
    onStart(role, finalLabel);
  };

  return (
    <div className="absolute inset-0 z-50 flex flex-col overflow-y-auto bg-background p-4 text-foreground safe-area-pad">
      <div className="mx-auto w-full max-w-lg flex-1 space-y-5 pb-28">
        <header className="space-y-1 pt-2">
          <h2 className="font-display text-3xl font-semibold leading-tight">Wie hilfst du heute?</h2>
          <p className="text-sm text-muted-foreground">Der Trainer hat dich eingeladen. Wähle, was du beim Spiel machst.</p>
        </header>

        <div role="radiogroup" aria-label="Deine Aufgabe" className="space-y-3">
          {ROLE_ORDER.map((r) => {
            const c = ROLE_COPY[r];
            const Icon = ROLE_ICON[r];
            const disabled = r === "events" && eventLeadOnly;
            const active = role === r;
            return (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={disabled}
                onClick={() => setRole(r)}
                className={`flex w-full items-start gap-3 rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  active ? "border-primary bg-primary/10 ring-1 ring-primary/40" : "border-border bg-card hover:bg-accent/40"
                } ${disabled ? "opacity-60" : ""}`}
              >
                <span className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${active ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"}`}>
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-semibold">{c.title}</span>
                    {r === "overview" && (
                      <span className="rounded-full bg-yellow-card px-2 py-0.5 text-xs font-semibold text-ink">Wichtigste Kamera</span>
                    )}
                  </span>
                  <span className="mt-1 block text-sm text-muted-foreground">
                    {disabled ? "Heute tippt der Trainer die Ereignisse selbst." : c.description}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {copy && (
          <section aria-labelledby="helper-guide-title" className="space-y-4 rounded-xl border border-border bg-card p-4">
            <h3 id="helper-guide-title" className="font-display text-xl font-semibold">So geht's · {copy.short}</h3>
            <ol className="space-y-3">
              {copy.steps.map((step, index) => (
                <li key={index} className="flex gap-3 text-sm">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary font-display text-base font-semibold text-primary-foreground" aria-hidden>
                    {index + 1}
                  </span>
                  <span className="pt-0.5">{step}</span>
                </li>
              ))}
            </ol>

            <div className="flex gap-3 rounded-lg bg-muted/60 p-3 text-sm">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              <p className="text-muted-foreground">{HELPER_PRIVACY_NOTE}</p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="helper-device-label" className="text-sm font-semibold">Name für den Trainer</label>
              <Input
                id="helper-device-label"
                value={label}
                onChange={(e) => setLabel(e.target.value.slice(0, 40))}
                placeholder={role === "overview" ? "z. B. Zaun Mittellinie" : "z. B. Papa von Leo"}
                className="h-11 text-base"
                maxLength={40}
                autoComplete="off"
              />
              <p className="text-xs text-muted-foreground">So erkennt der Trainer dein Handy in seiner Übersicht.</p>
            </div>
          </section>
        )}
      </div>

      <div className="sticky bottom-0 -mx-4 border-t border-border bg-background/95 px-4 pb-2 pt-3 backdrop-blur">
        <div className="mx-auto max-w-lg">
          <button
            type="button"
            onClick={start}
            disabled={!role}
            className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-primary text-base font-semibold text-primary-foreground transition-transform active:scale-[0.98] disabled:opacity-50"
          >
            {role === "events" ? <Hand className="h-5 w-5" aria-hidden /> : <Video className="h-5 w-5" aria-hidden />}
            {role === "events" ? "Los geht's" : role ? "Kamera starten" : "Erst Aufgabe wählen"}
          </button>
        </div>
      </div>
    </div>
  );
}
