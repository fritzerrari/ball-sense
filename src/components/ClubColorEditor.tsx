import { useEffect, useId, useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { extractLogoColors } from "@/lib/extract-logo-colors";
import { normalizeHexColor } from "@/lib/club-theme";
import { toast } from "sonner";

type Slot = "primary" | "secondary";
const SLOT_LABEL: Record<Slot, string> = { primary: "Hauptfarbe", secondary: "Zweitfarbe" };

/**
 * Vereinsfarben: erscheinen als Streifen wie ein Schal (an Tafeln, Wappen, Rückennummern).
 * Knöpfe und Texte bleiben in den App-Farben, damit alles lesbar bleibt.
 */
export function ClubColorEditor() {
  const { clubId, clubLogoUrl, refreshClubData } = useAuth();
  const [colors, setColors] = useState<Record<Slot, string>>({ primary: "", secondary: "" });
  const [saved, setSaved] = useState<Record<Slot, string>>({ primary: "", secondary: "" });
  const [suggested, setSuggested] = useState<string[]>([]);
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const baseId = useId();

  useEffect(() => {
    if (!clubId) return;
    void supabase
      .from("clubs")
      .select("primary_color, secondary_color")
      .eq("id", clubId)
      .single()
      .then(({ data }) => {
        const next = { primary: normalizeHexColor(data?.primary_color) ?? "", secondary: normalizeHexColor(data?.secondary_color) ?? "" };
        setColors(next);
        setSaved(next);
        setLoaded(true);
      });
  }, [clubId]);

  const set = (slot: Slot, value: string) => setColors((c) => ({ ...c, [slot]: value }));

  const suggest = async () => {
    if (!clubLogoUrl) return;
    setExtracting(true);
    try {
      const found = await extractLogoColors(clubLogoUrl, 5);
      setSuggested(found);
      if (found.length === 0) toast.info("Im Logo wurden keine deutlichen Farben gefunden.");
      else setColors((c) => ({ primary: c.primary || found[0] || "", secondary: c.secondary || found[1] || "" }));
    } catch {
      toast.error("Die Farben im Logo konnten nicht gelesen werden.");
    } finally {
      setExtracting(false);
    }
  };

  const save = async () => {
    if (!clubId) return;
    const primary = colors.primary.trim() ? normalizeHexColor(colors.primary) : null;
    const secondary = colors.secondary.trim() ? normalizeHexColor(colors.secondary) : null;
    if ((colors.primary.trim() && !primary) || (colors.secondary.trim() && !secondary)) {
      toast.error("Bitte Farben als Hex-Wert angeben, zum Beispiel #1f6f43.");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("clubs").update({ primary_color: primary, secondary_color: secondary }).eq("id", clubId);
    setSaving(false);
    if (error) {
      toast.error("Speichern hat nicht geklappt. Bitte erneut versuchen.");
      return;
    }
    const next = { primary: primary ?? "", secondary: secondary ?? "" };
    setColors(next);
    setSaved(next);
    await refreshClubData();
    toast.success("Vereinsfarben gespeichert");
  };

  if (!loaded) return <div className="h-32 animate-pulse rounded-md bg-muted" />;

  const changed = colors.primary !== saved.primary || colors.secondary !== saved.secondary;
  const preview = (slot: Slot) => normalizeHexColor(colors[slot]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {(["primary", "secondary"] as const).map((slot) => {
          const value = preview(slot);
          const textId = `${baseId}-${slot}`;
          return (
            <div key={slot} className="min-w-0 space-y-1.5">
              <label htmlFor={textId} className="text-sm font-medium">
                {SLOT_LABEL[slot]}
              </label>
              <div className="flex items-center gap-2">
                <label
                  className="relative h-12 w-12 shrink-0 cursor-pointer overflow-hidden rounded-md border border-border"
                  style={{ backgroundColor: value ?? "transparent" }}
                >
                  <span className="sr-only">{SLOT_LABEL[slot]} im Farbwähler wählen</span>
                  {!value && <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">–</span>}
                  <input
                    type="color"
                    value={value ?? "#1f6f43"}
                    onChange={(e) => set(slot, e.target.value)}
                    className="absolute inset-0 cursor-pointer opacity-0"
                  />
                </label>
                <input
                  id={textId}
                  type="text"
                  value={colors[slot]}
                  onChange={(e) => set(slot, e.target.value)}
                  placeholder="keine"
                  spellCheck={false}
                  autoCapitalize="off"
                  className="h-12 w-0 min-w-0 flex-1 rounded-md border border-input bg-background px-3 font-mono text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                {colors[slot] && (
                  <button type="button" onClick={() => set(slot, "")} className="min-h-11 px-2 text-sm text-muted-foreground hover:text-foreground">
                    Leeren
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="space-y-1.5">
        <p className="text-sm text-muted-foreground">So erscheinen die Farben in der App</p>
        <span aria-hidden="true" className="flex h-2 w-full max-w-xs overflow-hidden rounded-sm border border-border">
          <span className="flex-1" style={{ backgroundColor: preview("primary") ?? "hsl(var(--chalk))" }} />
          <span className="flex-1" style={{ backgroundColor: preview("secondary") ?? preview("primary") ?? "hsl(var(--chalk))" }} />
        </span>
      </div>

      {suggested.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-sm text-muted-foreground">Farben aus dem Logo, antippen zum Übernehmen</p>
          <div className="flex flex-wrap gap-2">
            {suggested.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => (!colors.primary ? set("primary", hex) : set("secondary", hex))}
                className="h-11 w-11 rounded-md border border-border"
                style={{ backgroundColor: hex }}
                aria-label={`Farbe ${hex} übernehmen`}
              />
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button className="h-11" onClick={() => void save()} disabled={saving || !changed}>
          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
          Farben speichern
        </Button>
        {clubLogoUrl && (
          <Button variant="outline" className="h-11" onClick={() => void suggest()} disabled={extracting}>
            {extracting && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
            Aus dem Logo vorschlagen
          </Button>
        )}
      </div>
    </div>
  );
}
