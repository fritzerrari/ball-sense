import { useEffect, useState } from "react";
import { Eye, Moon, CloudUpload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RECORDING_DIM_AFTER_MS } from "@/lib/recording-power";

interface Props {
  active: boolean;
  confirmed: number;
  pending: number;
  error: string | null;
  onDimChange: (dimmed: boolean) => void;
  /** Ändert sich der Wert, wird der Dunkelmodus beendet (wichtiger Hinweis, z. B. Kamera-Alarm). */
  wakeKey?: string;
  /**
   * Nach einer Minute automatisch abdunkeln (Stativ/Zaun). Aus für Eltern, die
   * ihr Kind filmen: Sie brauchen die Vorschau zum Zielen.
   */
  autoDim?: boolean;
}

export default function RecordingPowerSaver({ active, confirmed, pending, error, onDimChange, wakeKey, autoDim = true }: Props) {
  const [dimmed, setDimmed] = useState(false);
  const [restart, setRestart] = useState(0);
  useEffect(() => {
    if (!wakeKey) return;
    setDimmed(false);
    setRestart((n) => n + 1);
  }, [wakeKey]);
  useEffect(() => {
    if (!active) { setDimmed(false); return; }
    if (dimmed || !autoDim) return;
    const timer = window.setTimeout(() => setDimmed(true), RECORDING_DIM_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [active, dimmed, restart, autoDim]);
  useEffect(() => { onDimChange(active && dimmed); }, [active, dimmed, onDimChange]);
  if (!active) return null;
  if (!dimmed) return (
    <Button variant="secondary" size="sm" className="fixed bottom-40 left-4 z-40 h-11 md:h-9" onClick={() => setDimmed(true)}>
      <Moon className="mr-2 h-4 w-4" /> Dunkelmodus
    </Button>
  );
  return (
    <section className="recording-dark-screen fixed inset-0 z-[60] flex flex-col items-center justify-center gap-6 px-6 text-center" aria-label="Dunkelmodus">
      <Moon className="h-8 w-8" />
      <div>
        <h2 className="text-lg font-semibold">Aufnahme läuft weiter</h2>
        <p className="mt-2 text-sm opacity-75">Dunkelmodus · App geöffnet lassen</p>
      </div>
      <div role="status" className="max-w-sm text-sm">
        <CloudUpload className="mx-auto mb-2 h-5 w-5" />
        <p>{confirmed} Bilder bestätigt · {pending} ausstehend</p>
        {error && <p className="mt-3 text-destructive">{error}</p>}
      </div>
      <Button variant="outline" className="border-current bg-transparent text-inherit hover:bg-transparent hover:text-inherit" onClick={() => { setDimmed(false); setRestart((n) => n + 1); }}>
        <Eye className="mr-2 h-4 w-4" /> Vorschau anzeigen
      </Button>
      <p className="max-w-sm text-xs opacity-60">Im Schatten aufstellen. Bei starker Hitze Aufnahme pausieren und Gerät abkühlen lassen.</p>
    </section>
  );
}
