import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, Loader2, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import { toast } from "sonner";
import { openWhatsAppShare } from "@/lib/share-whatsapp";

interface CameraCodeShareProps {
  matchId: string;
  onDone: () => void;
}

async function sha256Hex(text: string): Promise<string> {
  const enc = new TextEncoder().encode(text);
  const buf = await crypto.subtle.digest("SHA-256", enc);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function generateCode(): string {
  const arr = new Uint8Array(3);
  crypto.getRandomValues(arr);
  return String(arr[0] * 10000 + arr[1] * 100 + arr[2]).padStart(6, "0").slice(-6);
}

/**
 * Ein Kamera-Code für das Spiel. Bis zu drei Helfer-Handys nutzen denselben Code
 * (jedes Handy wird beim Beitreten wiedererkannt), deshalb gibt es nur noch einen.
 */
export default function CameraCodeShare({ onDone }: CameraCodeShareProps) {
  const { clubId, session } = useAuth();
  const [code, setCode] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const started = useRef(false);
  const userId = session?.user?.id;

  const createCode = useCallback(async () => {
    if (!clubId || !userId) return;
    setFailed(false);
    try {
      const next = generateCode();
      const codeHash = await sha256Hex(next);
      // Höchstens drei aktive Codes je Verein: den ältesten abschalten.
      const { data: existing } = await supabase
        .from("camera_access_codes")
        .select("id")
        .eq("club_id", clubId)
        .eq("active", true)
        .order("created_at", { ascending: true });
      if (existing && existing.length >= 3) {
        await supabase.from("camera_access_codes").update({ active: false }).eq("id", existing[0].id);
      }
      const { error } = await supabase.from("camera_access_codes").insert({
        club_id: clubId,
        code_hash: codeHash,
        created_by_user_id: userId,
        label: `Helfer-Code ${new Date().toLocaleDateString("de-DE")}`,
        active: true,
      });
      if (error) throw error;
      setCode(next);
      if (navigator.vibrate) navigator.vibrate([30, 50, 30]);
    } catch (err) {
      setFailed(true);
      toast.error(err instanceof Error ? err.message : "Code konnte nicht erstellt werden");
    }
  }, [clubId, userId]);

  useEffect(() => {
    if (started.current || !clubId || !userId) return;
    started.current = true;
    void createCode();
  }, [clubId, userId, createCode]);

  const link = code ? `${window.location.origin}/camera?code=${code}` : "";

  const copyCode = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      if (navigator.vibrate) navigator.vibrate(20);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Kopieren hat nicht geklappt. Bitte den Code abtippen.");
    }
  };

  const shareWhatsApp = () => {
    if (!code) return;
    openWhatsAppShare(`FieldIQ Kamera-Code: ${code}\n\nMit diesem Link startest du die Kamera direkt:\n${link}`);
  };

  return (
    <section aria-labelledby="code-title" className="space-y-5">
      <div>
        <h2 id="code-title" className="font-display text-2xl font-bold">Kamera-Code</h2>
        <p className="mt-1 text-[15px] text-muted-foreground">Schick ihn den Eltern oder Helfern. Bis zu drei Handys können denselben Code nutzen.</p>
      </div>

      <div className="rounded-md border border-border bg-card p-5">
        {code ? (
          <p className="flex justify-center gap-1.5" aria-label={`Code ${code.split("").join(" ")}`}>
            {code.split("").map((digit, i) => (
              <span
                key={i}
                aria-hidden="true"
                className={`flex h-14 w-11 items-center justify-center rounded-[4px] bg-ink font-display text-4xl font-bold tabular-nums text-chalk ring-1 ring-inset ring-chalk/15 ${i === 3 ? "ml-2" : ""}`}
              >
                {digit}
              </span>
            ))}
          </p>
        ) : failed ? (
          <div className="space-y-3 text-center">
            <p className="text-[15px] text-muted-foreground">Der Code konnte nicht erstellt werden.</p>
            <Button variant="outline" className="h-11" onClick={() => void createCode()}>Erneut versuchen</Button>
          </div>
        ) : (
          <p className="flex items-center justify-center gap-2 py-3 text-[15px] text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> Code wird erstellt …
          </p>
        )}

        {code && (
          <div className="mt-5 grid grid-cols-2 gap-2">
            <Button className="h-12" onClick={shareWhatsApp}>
              <MessageCircle className="mr-2 h-5 w-5" aria-hidden="true" /> WhatsApp
            </Button>
            <Button variant="outline" className="h-12" onClick={copyCode}>
              {copied ? <Check className="mr-2 h-5 w-5" aria-hidden="true" /> : <Copy className="mr-2 h-5 w-5" aria-hidden="true" />}
              {copied ? "Kopiert" : "Kopieren"}
            </Button>
          </div>
        )}
      </div>

      <ol className="divide-y divide-border border-y border-border">
        {[
          "Link aus der Nachricht öffnen, oder im Browser die Kamera-Seite aufrufen und den Code eingeben.",
          "Aufgabe wählen: „Ganzes Feld filmen“, „Mein Kind und Szenen“ oder „Nur Ereignisse tippen“.",
          "Handy quer halten oder befestigen. Die App führt durch die ersten Sekunden.",
        ].map((text, i) => (
          <li key={i} className="flex gap-3 py-3 text-[15px]">
            <span className="font-display text-xl font-bold leading-none tabular-nums text-muted-foreground">{i + 1}</span>
            <span>{text}</span>
          </li>
        ))}
      </ol>

      <Button onClick={onDone} variant="outline" className="h-12 w-full text-base">
        Fertig, zum Spiel
      </Button>
    </section>
  );
}
