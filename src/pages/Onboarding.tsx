import { useState, useRef, useEffect, useId } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/components/AuthProvider";
import { useBulkCreatePlayers } from "@/hooks/use-players";
import { useCreateField } from "@/hooks/use-fields";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { extractLogoColors } from "@/lib/extract-logo-colors";
import { POSITION_LABELS } from "@/lib/constants";
import { Camera, Check, Download, Loader2, Plus, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";

const POSITIONS = ["TW", "IV", "LV", "RV", "ZM", "ZDM", "ZOM", "LA", "RA", "ST"];

interface PlayerEntry {
  name: string;
  number: string;
  position: string;
}

const STEPS = ["Verein", "Kader", "Platz", "Handy", "Fertig"];

const INPUT =
  "h-12 w-full rounded-md border border-input bg-card px-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export default function Onboarding() {
  const navigate = useNavigate();
  const { clubId, clubName, refreshClubData } = useAuth();
  const bulkCreatePlayers = useBulkCreatePlayers();
  const createField = useCreateField();

  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);

  // Step 0 — club
  const [newClubName, setNewClubName] = useState("");
  const [city, setCity] = useState("");
  const [league, setLeague] = useState("");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [suggestedColors, setSuggestedColors] = useState<string[]>([]);
  const [extractingColors, setExtractingColors] = useState(false);
  const [primaryColor, setPrimaryColor] = useState<string | null>(null);
  const [secondaryColor, setSecondaryColor] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Step 1 — players
  const [players, setPlayers] = useState<PlayerEntry[]>([
    { name: "", number: "", position: "" },
  ]);

  // Step 2 — field
  const [fieldName, setFieldName] = useState("Hauptplatz");
  const [fieldWidth, setFieldWidth] = useState("105");
  const [fieldHeight, setFieldHeight] = useState("68");

  // Step 3 — PWA
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);

  // Listen for install prompt
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener("beforeinstallprompt", handler as any);
    return () => window.removeEventListener("beforeinstallprompt", handler as any);
  }, []);

  const ids = { club: useId(), city: useId(), league: useId(), field: useId(), length: useId(), width: useId() };

  const addPlayer = () => setPlayers([...players, { name: "", number: "", position: "" }]);
  const removePlayer = (i: number) => setPlayers(players.filter((_, idx) => idx !== i));
  const updatePlayer = (i: number, field: keyof PlayerEntry, value: string) => {
    const updated = [...players];
    updated[i] = { ...updated[i], [field]: value };
    setPlayers(updated);
  };

  const handleLogoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Bitte wähle eine Bilddatei aus.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Maximale Dateigröße: 5 MB");
      return;
    }
    setLogoFile(file);
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const dataUrl = ev.target?.result as string;
      setLogoPreview(dataUrl);
      // Extract dominant colors from the logo
      setExtractingColors(true);
      try {
        const colors = await extractLogoColors(dataUrl, 5);
        setSuggestedColors(colors);
        if (colors[0] && !primaryColor) setPrimaryColor(colors[0]);
        if (colors[1] && !secondaryColor) setSecondaryColor(colors[1]);
      } catch {
        // silent — colors are optional
      } finally {
        setExtractingColors(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const removeLogo = () => {
    setLogoFile(null);
    setLogoPreview(null);
    setSuggestedColors([]);
    setPrimaryColor(null);
    setSecondaryColor(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const uploadLogo = async (): Promise<string | null> => {
    if (!logoFile) return null;
    // Use clubId from auth or wait — saveClubDetails ensures it's set before calling
    const cId = clubId;
    if (!cId) return null;
    setUploadingLogo(true);
    try {
      const ext = logoFile.name.split(".").pop() || "png";
      const path = `${cId}/logo.${ext}`;
      const { error } = await supabase.storage
        .from("club-logos")
        .upload(path, logoFile, { upsert: true });
      if (error) throw error;
      const { data: urlData } = supabase.storage
        .from("club-logos")
        .getPublicUrl(path);
      return urlData.publicUrl;
    } catch {
      toast.error("Logo-Upload fehlgeschlagen.");
      return null;
    } finally {
      setUploadingLogo(false);
    }
  };

  const saveClubDetails = async () => {
    let currentClubId = clubId;

    // Create and link the club atomically. Returning the ID directly avoids a
    // SELECT before the profile points at the new club.
    if (!currentClubId) {
      const name = newClubName.trim() || "Mein Verein";
      const { data: createdClubId, error: clubError } = await supabase
        .rpc("create_user_club", { _name: name });
      if (clubError || !createdClubId) {
        toast.error("Verein konnte nicht erstellt werden.");
        throw clubError ?? new Error("Vereins-ID fehlt");
      }
      currentClubId = createdClubId;
      await refreshClubData();
    }

    // Update club details
    const updates: Record<string, string | null> = {};
    if (city.trim()) updates.city = city.trim();
    if (league.trim()) updates.league = league.trim();
    if (newClubName.trim() && newClubName.trim() !== clubName) updates.name = newClubName.trim();
    // Always sync color choice (null = reset to default theme)
    updates.primary_color = primaryColor;
    updates.secondary_color = secondaryColor;

    // Upload logo if selected
    if (logoFile) {
      const logoUrl = await uploadLogo();
      if (logoUrl) updates.logo_url = logoUrl;
    }

    if (Object.keys(updates).length > 0 && currentClubId) {
      await supabase.from("clubs").update(updates as any).eq("id", currentClubId);
    }

    // Refresh again to pick up name/logo changes
    await refreshClubData();
  };

  // Alle Spieler in einer Anfrage (eine Meldung statt einer pro Spieler). Leer lassen ist erlaubt.
  const savePlayers = async () => {
    const valid = players.filter((p) => p.name.trim());
    if (valid.length === 0) return;
    await bulkCreatePlayers.mutateAsync(
      valid.map((p) => ({
        name: p.name.trim(),
        number: p.number ? Number.parseInt(p.number, 10) : null,
        position: p.position || null,
      })),
    );
  };

  const saveField = async () => {
    if (!fieldName.trim()) return;
    await createField.mutateAsync({
      name: fieldName.trim(),
      width_m: parseFloat(fieldWidth) || 105,
      height_m: parseFloat(fieldHeight) || 68,
    });
  };

  const handleNext = async () => {
    setSaving(true);
    try {
      if (step === 0) await saveClubDetails();
      if (step === 1) await savePlayers();
      if (step === 2) await saveField();
      setStep(step + 1);
    } catch {
      toast.error("Fehler beim Speichern. Bitte versuche es erneut.");
    } finally {
      setSaving(false);
    }
  };

  const handleSkip = async () => {
    if (saving) return;
    setSaving(true);
    try {
      // Ensure a club exists so ProtectedRoute lets us through. The RPC is
      // idempotent, so a retry cannot leave a duplicate club behind.
      if (!clubId) {
        const name = newClubName.trim() || "Mein Verein";
        const { data: createdClubId, error: clubError } = await supabase
          .rpc("create_user_club", { _name: name });
        if (clubError || !createdClubId) throw clubError ?? new Error("Vereins-ID fehlt");
        await refreshClubData();
      }
      toast.success("Einrichtung übersprungen – du kannst alles später ergänzen.");
      navigate("/dashboard");
    } catch {
      toast.error("Konnte Einrichtung nicht überspringen. Bitte erneut versuchen.");
    } finally {
      setSaving(false);
    }
  };

  const handleInstall = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      setDeferredPrompt(null);
    }
  };

  const canProceed = () => {
    if (step === 0) return !!(newClubName.trim() || clubName);
    if (step === 1) return true; // Kader geht auch später (Kader-Seite, Foto-Import)
    if (step === 2) return fieldName.trim().length > 0;
    return true;
  };

  const namedPlayers = players.filter((p) => p.name.trim()).length;

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85">
        <div className="mx-auto max-w-lg px-4 pb-3 pt-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex h-11 items-center font-display text-2xl font-bold leading-none">FieldIQ</span>
            <span className="text-sm text-muted-foreground">Schritt {step + 1} von {STEPS.length}</span>
          </div>
          <ol className="mt-1 grid grid-cols-5 gap-1.5" aria-label="Einrichtung">
            {STEPS.map((label, i) => (
              <li key={label} aria-current={i === step ? "step" : undefined} className="space-y-1">
                <span aria-hidden="true" className={cn("block h-1.5 rounded-full", i <= step ? "bg-foreground" : "bg-border")} />
                <span className={cn("hidden text-xs sm:block", i === step ? "font-semibold text-foreground" : "text-muted-foreground")}>{label}</span>
              </li>
            ))}
          </ol>
        </div>
      </header>

      <main className="flex-1 px-4 py-8">
        <div className="mx-auto w-full max-w-lg space-y-7">
          {step === 0 && (
            <section className="space-y-6" aria-labelledby="ob-club">
              <div>
                <h1 id="ob-club" className="font-display text-4xl font-bold leading-none">Dein Verein</h1>
                <p className="mt-3 text-[15px] text-muted-foreground">Name reicht. Logo und Farben färben die App in euren Vereinsfarben.</p>
              </div>

              <div>
                <label htmlFor={ids.club} className="mb-1.5 block text-sm font-medium">Vereinsname</label>
                <input id={ids.club} value={newClubName || clubName || ""} onChange={(e) => setNewClubName(e.target.value)} placeholder="z. B. FC Musterstadt" autoComplete="organization" className={INPUT} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor={ids.city} className="mb-1.5 block text-sm font-medium">Ort <span className="font-normal text-muted-foreground">(optional)</span></label>
                  <input id={ids.city} value={city} onChange={(e) => setCity(e.target.value)} placeholder="z. B. Aschaffenburg" className={INPUT} />
                </div>
                <div>
                  <label htmlFor={ids.league} className="mb-1.5 block text-sm font-medium">Liga <span className="font-normal text-muted-foreground">(optional)</span></label>
                  <input id={ids.league} value={league} onChange={(e) => setLeague(e.target.value)} placeholder="z. B. Kreisliga A" className={INPUT} />
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-sm font-medium">Logo <span className="font-normal text-muted-foreground">(optional)</span></p>
                <input ref={fileInputRef} type="file" accept="image/*" onChange={handleLogoSelect} className="hidden" />
                {logoPreview ? (
                  <div className="flex items-center gap-4">
                    <img src={logoPreview} alt="Logo-Vorschau" className="h-20 w-20 rounded-md border border-border object-cover" />
                    <Button variant="outline" className="h-11" onClick={removeLogo}>
                      <X className="mr-2 h-4 w-4" aria-hidden="true" /> Logo entfernen
                    </Button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex min-h-[4.5rem] w-full items-center gap-4 rounded-md border border-dashed border-border px-4 text-left hover:bg-raised"
                  >
                    <Camera className="h-6 w-6 shrink-0" aria-hidden="true" />
                    <span>
                      <span className="block font-medium">Logo oder Mannschaftsfoto wählen</span>
                      <span className="block text-sm text-muted-foreground">JPG oder PNG, höchstens 5 MB</span>
                    </span>
                  </button>
                )}
              </div>

              {(extractingColors || suggestedColors.length > 0) && (
                <fieldset className="space-y-3 border-t border-border pt-5">
                  <legend className="text-sm font-medium">Vereinsfarben aus dem Logo</legend>
                  {extractingColors ? (
                    <p className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Farben werden erkannt …
                    </p>
                  ) : (
                    <>
                      <p className="text-sm text-muted-foreground">Erste Farbe antippen für die Hauptfarbe, zweite für die Zweitfarbe.</p>
                      <div className="flex flex-wrap gap-2">
                        {suggestedColors.map((hex) => {
                          const isPrimary = primaryColor === hex;
                          const isSecondary = secondaryColor === hex;
                          return (
                            <button
                              key={hex}
                              type="button"
                              aria-pressed={isPrimary || isSecondary}
                              aria-label={`Farbe ${hex}${isPrimary ? ", Hauptfarbe" : isSecondary ? ", Zweitfarbe" : ""}`}
                              onClick={() => {
                                if (isPrimary) {
                                  setPrimaryColor(null);
                                  setSecondaryColor(hex);
                                } else if (isSecondary) {
                                  setSecondaryColor(null);
                                } else if (!primaryColor) {
                                  setPrimaryColor(hex);
                                } else if (!secondaryColor) {
                                  setSecondaryColor(hex);
                                } else {
                                  setPrimaryColor(hex);
                                }
                              }}
                              className="relative h-12 w-12 rounded-md ring-1 ring-inset ring-foreground/20"
                              style={{ backgroundColor: hex }}
                            >
                              {(isPrimary || isSecondary) && (
                                <span className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-foreground font-display text-sm font-bold text-background">
                                  {isPrimary ? "1" : "2"}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
                        <span className="flex items-center gap-2">
                          <span aria-hidden="true" className="h-5 w-5 rounded-[3px] ring-1 ring-inset ring-foreground/20" style={{ backgroundColor: primaryColor ?? "transparent" }} />
                          Hauptfarbe {primaryColor ? "" : "offen"}
                        </span>
                        <span className="flex items-center gap-2">
                          <span aria-hidden="true" className="h-5 w-5 rounded-[3px] ring-1 ring-inset ring-foreground/20" style={{ backgroundColor: secondaryColor ?? "transparent" }} />
                          Zweitfarbe {secondaryColor ? "" : "offen"}
                        </span>
                        <button
                          type="button"
                          onClick={() => { setPrimaryColor(null); setSecondaryColor(null); }}
                          disabled={!primaryColor && !secondaryColor}
                          className="inline-flex min-h-11 items-center font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline disabled:opacity-40"
                        >
                          Standardfarben nutzen
                        </button>
                      </div>
                    </>
                  )}
                </fieldset>
              )}
            </section>
          )}

          {step === 1 && (
            <section className="space-y-6" aria-labelledby="ob-squad">
              <div>
                <h1 id="ob-squad" className="font-display text-4xl font-bold leading-none">Kader</h1>
                <p className="mt-3 text-[15px] text-muted-foreground">
                  Ein paar Namen reichen für den Anfang. Den Rest kannst du später im Kader ergänzen, auch per Foto der Spielerliste.
                </p>
              </div>
              <ul className="space-y-3">
                {players.map((p, i) => (
                  <li key={i} className="rounded-md border border-border bg-card p-3">
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1 space-y-2">
                        <input
                          value={p.name}
                          onChange={(e) => updatePlayer(i, "name", e.target.value)}
                          placeholder="Name"
                          aria-label={`Spieler ${i + 1}: Name`}
                          autoComplete="off"
                          className={INPUT}
                        />
                        <div className="grid grid-cols-[5.5rem_1fr] gap-2">
                          <input
                            value={p.number}
                            onChange={(e) => updatePlayer(i, "number", e.target.value.replace(/\D/g, "").slice(0, 2))}
                            placeholder="Nr."
                            inputMode="numeric"
                            aria-label={`Spieler ${i + 1}: Rückennummer`}
                            className={cn(INPUT, "tabular-nums")}
                          />
                          <select value={p.position} onChange={(e) => updatePlayer(i, "position", e.target.value)} aria-label={`Spieler ${i + 1}: Position`} className={INPUT}>
                            <option value="">Position</option>
                            {POSITIONS.map((pos) => (
                              <option key={pos} value={pos}>{POSITION_LABELS[pos] ?? pos}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                      {players.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removePlayer(i)}
                          aria-label={`Spieler ${i + 1} entfernen`}
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
                        >
                          <Trash2 className="h-5 w-5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              <Button variant="outline" onClick={addPlayer} className="h-12 w-full text-base">
                <Plus className="mr-2 h-5 w-5" aria-hidden="true" /> Weiteren Spieler
              </Button>
            </section>
          )}

          {step === 2 && (
            <section className="space-y-6" aria-labelledby="ob-field">
              <div>
                <h1 id="ob-field" className="font-display text-4xl font-bold leading-none">Platz</h1>
                <p className="mt-3 text-[15px] text-muted-foreground">Wo ihr meistens spielt. Die Maße eines Großfelds sind schon eingetragen.</p>
              </div>
              <div>
                <label htmlFor={ids.field} className="mb-1.5 block text-sm font-medium">Name des Platzes</label>
                <input id={ids.field} value={fieldName} onChange={(e) => setFieldName(e.target.value)} placeholder="z. B. Hauptplatz" className={INPUT} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor={ids.length} className="mb-1.5 block text-sm font-medium">Länge in Metern</label>
                  <input id={ids.length} value={fieldWidth} onChange={(e) => setFieldWidth(e.target.value)} type="number" inputMode="numeric" className={INPUT} />
                </div>
                <div>
                  <label htmlFor={ids.width} className="mb-1.5 block text-sm font-medium">Breite in Metern</label>
                  <input id={ids.width} value={fieldHeight} onChange={(e) => setFieldHeight(e.target.value)} type="number" inputMode="numeric" className={INPUT} />
                </div>
              </div>
            </section>
          )}

          {step === 3 && (
            <section className="space-y-6" aria-labelledby="ob-phone">
              <div>
                <h1 id="ob-phone" className="font-display text-4xl font-bold leading-none">Das Handy</h1>
                <p className="mt-3 text-[15px] text-muted-foreground">FieldIQ läuft im Browser. Als App auf dem Startbildschirm startet es schneller und im Vollbild.</p>
              </div>
              <ul className="divide-y divide-border border-y border-border">
                {[
                  "Die Kamera läuft direkt im Browser, eine Kamera-App braucht es nicht.",
                  "Während des Spiels schickt das Handy Fotos an den Server. Dort wertet die KI sie aus, nicht auf dem Handy.",
                  "Dafür braucht das Handy Internet. Fällt es kurz aus, schickt die App die Bilder später nach.",
                ].map((text) => (
                  <li key={text} className="flex gap-3 py-3 text-[15px]">
                    <Check className="mt-0.5 h-5 w-5 shrink-0 text-win" aria-hidden="true" />
                    {text}
                  </li>
                ))}
              </ul>
              {deferredPrompt ? (
                <Button className="h-12 w-full text-base" onClick={handleInstall}>
                  <Download className="mr-2 h-5 w-5" aria-hidden="true" /> Als App installieren
                </Button>
              ) : (
                <dl className="space-y-3">
                  <div className="rounded-md border border-border bg-card p-4">
                    <dt className="font-display text-xl font-semibold">iPhone mit Safari</dt>
                    <dd className="mt-1 text-[15px] text-muted-foreground">Teilen-Symbol antippen, dann „Zum Home-Bildschirm“.</dd>
                  </div>
                  <div className="rounded-md border border-border bg-card p-4">
                    <dt className="font-display text-xl font-semibold">Android mit Chrome</dt>
                    <dd className="mt-1 text-[15px] text-muted-foreground">Menü (drei Punkte) antippen, dann „App installieren“.</dd>
                  </div>
                </dl>
              )}
              <a href="/install" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4">
                Ausführliche Anleitung öffnen
              </a>
            </section>
          )}

          {step === 4 && (
            <section className="space-y-6" aria-labelledby="ob-done">
              {logoPreview && <img src={logoPreview} alt="" className="h-20 w-20 rounded-md border border-border object-cover" />}
              <div>
                <h1 id="ob-done" className="font-display text-4xl font-bold leading-none">Startklar</h1>
                <p className="mt-3 text-[15px] text-muted-foreground">{clubName || "Dein Verein"} ist eingerichtet. Am besten legst du gleich das nächste Spiel an.</p>
              </div>
              <ul className="divide-y divide-border border-y border-border">
                <li className="flex gap-3 py-3 text-[15px]"><Check className="mt-0.5 h-5 w-5 shrink-0 text-win" aria-hidden="true" /> Verein{logoFile ? " mit Logo" : ""}</li>
                <li className="flex gap-3 py-3 text-[15px]">
                  <Check className="mt-0.5 h-5 w-5 shrink-0 text-win" aria-hidden="true" />
                  {namedPlayers === 0 ? "Kader: später ergänzen" : namedPlayers === 1 ? "1 Spieler im Kader" : `${namedPlayers} Spieler im Kader`}
                </li>
                <li className="flex gap-3 py-3 text-[15px]"><Check className="mt-0.5 h-5 w-5 shrink-0 text-win" aria-hidden="true" /> Platz „{fieldName.trim() || "Hauptplatz"}“</li>
              </ul>
              <div className="grid gap-3 sm:grid-cols-2">
                <Button className="h-12 text-base" onClick={() => navigate("/matches/new")}>Erstes Spiel anlegen</Button>
                <Button variant="outline" className="h-12 text-base" onClick={() => navigate("/dashboard")}>Zur Übersicht</Button>
              </div>
            </section>
          )}

          {step < 4 && (
            <div className="space-y-3 pt-2">
              <div className="flex gap-3">
                {step > 0 && (
                  <Button variant="outline" onClick={() => setStep(step - 1)} className="h-12 flex-1 text-base">
                    Zurück
                  </Button>
                )}
                {step === 3 ? (
                  <Button onClick={() => setStep(4)} className="h-12 flex-1 text-base">Weiter</Button>
                ) : (
                  <Button onClick={handleNext} disabled={saving || uploadingLogo || !canProceed()} className="h-12 flex-1 text-base">
                    {(saving || uploadingLogo) && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                    {step === 1 && namedPlayers === 0 ? "Ohne Kader weiter" : "Weiter"}
                  </Button>
                )}
              </div>
              <button
                type="button"
                onClick={handleSkip}
                disabled={saving}
                className="mx-auto flex min-h-11 items-center text-sm font-medium text-muted-foreground hover:text-foreground disabled:opacity-50"
              >
                {saving ? "Wird übersprungen …" : "Einrichtung überspringen"}
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
