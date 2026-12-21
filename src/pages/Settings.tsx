import { useCallback, useEffect, useId, useState, type ReactNode } from "react";
import { Copy, Loader2, Trash2 } from "lucide-react";
import AppLayout from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/components/AuthProvider";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { PLAN_CONFIG } from "@/lib/constants";
import type { PlanType } from "@/lib/types";
import { useMonthlyMatchCount } from "@/hooks/use-match-stats";
import { ClubLogoUpload } from "@/components/ClubLogoUpload";
import { ClubColorEditor } from "@/components/ClubColorEditor";
import { ClubTeamsManager } from "@/components/ClubTeamsManager";
import { useBenchmarkOptIn } from "@/hooks/use-benchmark";
import { getUltraWidePreference, setUltraWidePreference } from "@/hooks/use-ultra-wide-camera";

async function hashCode(code: string) {
  const buffer = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code));
  return Array.from(new Uint8Array(buffer)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function generateCode() {
  const values = new Uint32Array(1);
  crypto.getRandomValues(values);
  return String(values[0] % 1_000_000).padStart(6, "0");
}

type CameraCodeRow = {
  id: string;
  label: string;
  active: boolean;
  last_used_at: string | null;
  created_at: string;
};

const MAX_ACTIVE_CODES = 3;

const SECTIONS = [
  { id: "verein", label: "Verein" },
  { id: "logo", label: "Logo und Farben" },
  { id: "mannschaften", label: "Mannschaften" },
  { id: "helfer-codes", label: "Helfer-Codes" },
  { id: "aufnahme", label: "Aufnahme" },
  { id: "tarif", label: "Tarif" },
];

const inputClass =
  "h-12 w-full rounded-md border border-input bg-background px-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function Section({ id, title, intro, children }: { id: string; title: string; intro?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-24 space-y-3">
      <div>
        <h2 id={`${id}-heading`} className="font-display text-2xl font-bold">
          {title}
        </h2>
        {intro && <p className="mt-1 max-w-prose text-[15px] text-muted-foreground">{intro}</p>}
      </div>
      <div className="rounded-md border border-border bg-card p-4">{children}</div>
    </section>
  );
}

/** Einstellungen: Verein, Logo und Farben, Mannschaften, Helfer-Codes, Aufnahme, Tarif. */
export default function SettingsPage() {
  const { isPro } = useBenchmarkOptIn();
  const sections = isPro ? [...SECTIONS.slice(0, 5), { id: "liga-vergleich", label: "Liga-Vergleich" }, SECTIONS[5]] : SECTIONS;

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl space-y-8">
        <header className="space-y-4">
          <h1 className="font-display text-4xl font-bold leading-none">Einstellungen</h1>
          <nav aria-label="Abschnitte" className="-mx-4 overflow-x-auto px-4">
            <ul className="flex w-max gap-2">
              {sections.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="inline-flex h-11 items-center rounded-md border border-border bg-card px-3 text-sm font-medium text-muted-foreground hover:text-foreground">
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </header>

        <ClubDataSection />

        <Section id="logo" title="Logo und Farben" intro="Das Logo steht im Kopf der App und auf geteilten Berichten. Die Vereinsfarben erscheinen als Streifen wie ein Schal.">
          <div className="space-y-6">
            <ClubLogoUpload />
            <div className="border-t border-border pt-4">
              <ClubColorEditor />
            </div>
          </div>
        </Section>

        <Section
          id="mannschaften"
          title="Mannschaften"
          intro="Die Standard-Mannschaft bestimmt, welches nächste Spiel auf der Startseite steht und beim Anlegen eines Spiels vorausgefüllt wird."
        >
          <ClubTeamsManager />
        </Section>

        <HelperCodesSection />
        <RecordingSection />
        {isPro && <BenchmarkSection />}
        <PlanSection />
      </div>
    </AppLayout>
  );
}

function ClubDataSection() {
  const { clubId, refreshClubData } = useAuth();
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [league, setLeague] = useState("");
  const [saving, setSaving] = useState(false);
  const ids = { name: useId(), city: useId(), league: useId() };

  useEffect(() => {
    if (!clubId) return;
    void supabase
      .from("clubs")
      .select("name, city, league")
      .eq("id", clubId)
      .single()
      .then(({ data }) => {
        if (!data) return;
        setName(data.name ?? "");
        setCity(data.city ?? "");
        setLeague(data.league ?? "");
      });
  }, [clubId]);

  const save = async () => {
    if (!clubId || !name.trim()) return;
    setSaving(true);
    const { error } = await supabase
      .from("clubs")
      .update({ name: name.trim(), city: city.trim() || null, league: league.trim() || null })
      .eq("id", clubId);
    setSaving(false);
    if (error) {
      toast.error("Speichern hat nicht geklappt. Bitte erneut versuchen.");
      return;
    }
    await refreshClubData();
    toast.success("Vereinsdaten gespeichert");
  };

  return (
    <Section id="verein" title="Verein">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="space-y-1.5">
          <label htmlFor={ids.name} className="text-sm font-medium">
            Vereinsname
          </label>
          <input id={ids.name} type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="FC Musterstadt" required className={inputClass} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor={ids.city} className="text-sm font-medium">
              Ort
            </label>
            <input id={ids.city} type="text" value={city} onChange={(e) => setCity(e.target.value)} placeholder="Musterstadt" className={inputClass} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor={ids.league} className="text-sm font-medium">
              Liga
            </label>
            <input id={ids.league} type="text" value={league} onChange={(e) => setLeague(e.target.value)} placeholder="Kreisliga A" className={inputClass} />
          </div>
        </div>
        <Button type="submit" className="h-11" disabled={saving || !name.trim()}>
          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
          Speichern
        </Button>
      </form>
    </Section>
  );
}

function HelperCodesSection() {
  const { clubId, user } = useAuth();
  const [codes, setCodes] = useState<CameraCodeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [label, setLabel] = useState("");
  const [creating, setCreating] = useState(false);
  const [latest, setLatest] = useState<string | null>(null);
  const labelId = useId();

  const load = useCallback(async () => {
    if (!clubId) return;
    const { data, error } = await supabase
      .from("camera_access_codes")
      .select("id, label, active, last_used_at, created_at")
      .eq("club_id", clubId)
      .order("active", { ascending: false })
      .order("created_at", { ascending: false });
    if (error) toast.error("Helfer-Codes konnten nicht geladen werden.");
    else setCodes((data ?? []) as CameraCodeRow[]);
    setLoading(false);
  }, [clubId]);

  useEffect(() => {
    void load();
  }, [load]);

  const activeCount = codes.filter((c) => c.active).length;

  const create = async () => {
    if (!clubId || !user || activeCount >= MAX_ACTIVE_CODES) return;
    const plain = generateCode();
    setCreating(true);
    const { error } = await supabase.from("camera_access_codes").insert({
      club_id: clubId,
      label: label.trim() || `Fester Code ${codes.length + 1}`,
      code_hash: await hashCode(plain),
      created_by_user_id: user.id,
      active: true,
    });
    setCreating(false);
    if (error) {
      toast.error("Der Code konnte nicht angelegt werden.");
      return;
    }
    setLatest(plain);
    setLabel("");
    void load();
  };

  const toggle = async (code: CameraCodeRow) => {
    if (!code.active && activeCount >= MAX_ACTIVE_CODES) {
      toast.error(`Höchstens ${MAX_ACTIVE_CODES} Codes können gleichzeitig aktiv sein. Schalte zuerst einen anderen ab.`);
      return;
    }
    const { error } = await supabase.from("camera_access_codes").update({ active: !code.active }).eq("id", code.id);
    if (error) toast.error("Das hat nicht geklappt. Bitte erneut versuchen.");
    void load();
  };

  const remove = async (code: CameraCodeRow) => {
    const { error } = await supabase.from("camera_access_codes").delete().eq("id", code.id);
    if (error) toast.error("Löschen hat nicht geklappt. Bitte erneut versuchen.");
    else toast.success(`„${code.label}“ gelöscht`);
    void load();
  };

  const copy = async () => {
    if (!latest) return;
    try {
      await navigator.clipboard.writeText(latest);
      toast.success("Code kopiert");
    } catch {
      toast.error("Kopieren geht hier nicht. Bitte den Code abschreiben.");
    }
  };

  return (
    <Section
      id="helfer-codes"
      title="Helfer-Codes"
      intro="Mit einem Code filmen Eltern oder Betreuer vom Spielfeldrand mit, ohne eigenes Konto. Beim Anlegen eines Spiels entsteht automatisch ein Code. Hier kannst du feste Codes anlegen und alte abschalten. Höchstens drei sind gleichzeitig aktiv."
    >
      <div className="space-y-4">
        <form
          className="space-y-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            void create();
          }}
        >
          <label htmlFor={labelId} className="text-sm font-medium">
            Name für einen festen Code
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input id={labelId} type="text" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="z. B. Stativ an der Tribüne" className={inputClass} />
            <Button type="submit" className="h-12 shrink-0" disabled={creating || activeCount >= MAX_ACTIVE_CODES}>
              {creating && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              Code anlegen
            </Button>
          </div>
          {activeCount >= MAX_ACTIVE_CODES && <p className="text-sm text-muted-foreground">Drei Codes sind aktiv. Schalte einen ab, um einen neuen anzulegen.</p>}
        </form>

        {latest && (
          <div className="flex flex-wrap items-center gap-4 rounded-md border border-border bg-raised p-4" role="status">
            <div className="min-w-0 flex-1">
              <p className="text-sm text-muted-foreground">Neuer Code, jetzt notieren: Er wird nur einmal angezeigt.</p>
              <p className="mt-1 flex gap-1.5" aria-label={`Code ${latest.split("").join(" ")}`}>
                {latest.split("").map((digit, i) => (
                  <span key={i} aria-hidden="true" className="flex h-12 w-9 items-center justify-center rounded-[3px] bg-ink font-display text-3xl font-bold tabular-nums text-chalk">
                    {digit}
                  </span>
                ))}
              </p>
            </div>
            <Button variant="outline" className="h-11" onClick={() => void copy()}>
              <Copy className="mr-2 h-4 w-4" aria-hidden="true" /> Kopieren
            </Button>
          </div>
        )}

        {loading ? (
          <div className="h-20 animate-pulse rounded-md bg-muted" />
        ) : codes.length === 0 ? (
          <p className="text-[15px] text-muted-foreground">Noch kein Code angelegt.</p>
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-md border border-border">
            {codes.map((code) => (
              <li key={code.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{code.label}</p>
                  <p className="text-sm text-muted-foreground">
                    {code.last_used_at
                      ? `Zuletzt genutzt am ${new Date(code.last_used_at).toLocaleDateString("de-DE", { day: "numeric", month: "long" })}`
                      : "Noch nicht genutzt"}
                  </p>
                </div>
                <label className="flex min-h-11 shrink-0 items-center gap-2 text-sm">
                  <Switch checked={code.active} onCheckedChange={() => void toggle(code)} aria-label={`${code.label} ${code.active ? "abschalten" : "einschalten"}`} />
                  <span className="w-12 text-muted-foreground">{code.active ? "Aktiv" : "Aus"}</span>
                </label>
                <button
                  type="button"
                  onClick={() => void remove(code)}
                  aria-label={`${code.label} löschen`}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Section>
  );
}

function RecordingSection() {
  const [preferUltraWide, setPreferUltraWide] = useState(getUltraWidePreference);

  const change = (value: boolean) => {
    setPreferUltraWide(value);
    setUltraWidePreference(value);
    toast.success(value ? "Weitwinkel ist jetzt Standard" : "Normale Kamera ist jetzt Standard");
  };

  return (
    <Section id="aufnahme" title="Aufnahme">
      <label className="flex items-start gap-3">
        <Switch checked={preferUltraWide} onCheckedChange={change} className="mt-0.5" aria-labelledby="ultrawide-title" aria-describedby="ultrawide-hint" />
        <span>
          <span id="ultrawide-title" className="block font-medium">Weitwinkel als Standard</span>
          <span id="ultrawide-hint" className="mt-0.5 block text-[15px] text-muted-foreground">
            Startet die Aufnahme mit der 0,5×-Kamera, wenn das Handy eine hat. So passt mehr vom Feld ins Bild. Gilt für dieses Gerät.
          </span>
        </span>
      </label>
    </Section>
  );
}

function BenchmarkSection() {
  const { optedIn, loading, toggle, toggling } = useBenchmarkOptIn();
  return (
    <Section
      id="liga-vergleich"
      title="Liga-Vergleich"
      intro="Vergleicht eure Mannschaftswerte anonym mit dem Durchschnitt anderer Teilnehmer. Laufwerte darin sind grobe Schätzungen aus Fotos. Einzelne Vereine sind nie sichtbar, Durchschnitte erst ab fünf Teilnehmern."
    >
      <label className="flex items-center gap-3">
        <Switch checked={optedIn} onCheckedChange={toggle} disabled={loading || toggling} aria-label="Am Liga-Vergleich teilnehmen" />
        <span className="font-medium">{optedIn ? "Wir nehmen teil" : "Wir nehmen nicht teil"}</span>
      </label>
      {optedIn && <p className="mt-2 text-sm text-muted-foreground">Du kannst die Teilnahme jederzeit beenden. Eure Werte fließen dann nicht mehr ein.</p>}
    </Section>
  );
}

function PlanSection() {
  const { clubPlan } = useAuth();
  const { data: monthlyCount } = useMonthlyMatchCount();
  const plan = (clubPlan && clubPlan in PLAN_CONFIG ? clubPlan : "trial") as PlanType;
  const config = PLAN_CONFIG[plan];

  return (
    <Section id="tarif" title="Tarif">
      <dl className="grid gap-4 sm:grid-cols-2">
        <div>
          <dt className="text-sm text-muted-foreground">Euer Tarif</dt>
          <dd className="font-display text-3xl font-bold leading-tight">{plan === "trial" ? "Testphase" : config.label}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Spiele in diesem Monat</dt>
          <dd className="font-display text-3xl font-bold leading-tight tabular-nums">
            {monthlyCount ?? 0}
            {config.maxMatches ? <span className="text-xl font-semibold text-muted-foreground"> von {config.maxMatches}</span> : null}
          </dd>
        </div>
      </dl>
      <p className="mt-3 max-w-prose text-[15px] text-muted-foreground">
        Tarif wechseln oder kündigen geht noch nicht in der App. Bis die Online-Buchung kommt, stellt euer Ansprechpartner bei FieldIQ das für euch um.
      </p>
    </Section>
  );
}
