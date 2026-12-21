import { useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { ClubCrest } from "@/components/matchday/primitives";
import { toast } from "sonner";

const MAX_BYTES = 2 * 1024 * 1024;

/** Vereinslogo hochladen oder entfernen; die App übernimmt es sofort, ohne Neuladen. */
export function ClubLogoUpload() {
  const { clubId, clubLogoUrl, clubName, refreshClubData } = useAuth();
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !clubId) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Bitte ein Bild wählen (JPG, PNG oder SVG).");
      return;
    }
    if (file.size > MAX_BYTES) {
      toast.error("Das Bild ist größer als 2 MB.");
      return;
    }

    setBusy(true);
    try {
      const ext = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
      const path = `${clubId}/logo.${ext}`;
      const { error: uploadErr } = await supabase.storage.from("club-logos").upload(path, file, { upsert: true });
      if (uploadErr) throw uploadErr;
      const { data } = supabase.storage.from("club-logos").getPublicUrl(path);
      const { error: updateErr } = await supabase.from("clubs").update({ logo_url: `${data.publicUrl}?t=${Date.now()}` }).eq("id", clubId);
      if (updateErr) throw updateErr;
      await refreshClubData();
      toast.success("Logo gespeichert");
    } catch {
      toast.error("Hochladen hat nicht geklappt. Bitte erneut versuchen.");
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async () => {
    if (!clubId) return;
    setBusy(true);
    const { error } = await supabase.from("clubs").update({ logo_url: null }).eq("id", clubId);
    if (error) toast.error("Entfernen hat nicht geklappt. Bitte erneut versuchen.");
    else {
      await refreshClubData();
      toast.success("Logo entfernt");
    }
    setBusy(false);
  };

  return (
    <div className="flex items-center gap-4">
      <ClubCrest name={clubName} logoUrl={clubLogoUrl} size="lg" />
      <div className="space-y-1">
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="h-11" onClick={() => inputRef.current?.click()} disabled={busy}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
            {clubLogoUrl ? "Logo ändern" : "Logo hochladen"}
          </Button>
          {clubLogoUrl && (
            <Button variant="ghost" className="h-11" onClick={() => void handleRemove()} disabled={busy}>
              Entfernen
            </Button>
          )}
        </div>
        <p className="text-sm text-muted-foreground">JPG, PNG oder SVG, höchstens 2 MB.</p>
      </div>
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleUpload} aria-hidden="true" tabIndex={-1} />
    </div>
  );
}
