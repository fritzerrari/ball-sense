import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

type Os = "ios" | "android";

const STEPS: Record<Os, { title: string; text: string }[]> = {
  ios: [
    { title: "Safari öffnen", text: "Am zuverlässigsten klappt es in Safari. Die FieldIQ-Adresse aufrufen und anmelden." },
    { title: "Teilen antippen", text: "Unten in der Leiste das Teilen-Symbol antippen, das Quadrat mit dem Pfeil nach oben." },
    { title: "Zum Home-Bildschirm", text: "Im Menü nach unten scrollen und „Zum Home-Bildschirm“ wählen, dann „Hinzufügen“." },
    { title: "Kamera erlauben", text: "Bei der ersten Aufnahme fragt FieldIQ nach der Kamera: „Erlauben“ tippen. Falls versehentlich abgelehnt: Einstellungen, Safari, Kamera." },
  ],
  android: [
    { title: "Chrome öffnen", text: "Die FieldIQ-Adresse in Chrome aufrufen und anmelden. Edge und Brave gehen auch." },
    { title: "Installieren", text: "Meist erscheint unten „App installieren“. Sonst oben rechts das Menü mit den drei Punkten öffnen und „App installieren“ wählen." },
    { title: "Bestätigen", text: "„Installieren“ tippen. FieldIQ liegt danach auf dem Startbildschirm und startet ohne Browserleiste." },
    { title: "Kamera erlauben", text: "Bei der ersten Aufnahme fragt FieldIQ nach der Kamera: „Zulassen“ tippen. Falls versehentlich abgelehnt: Einstellungen, Apps, Chrome, Berechtigungen." },
  ],
};

function detectOs(): Os {
  return typeof navigator !== "undefined" && /iPad|iPhone|iPod/.test(navigator.userAgent) ? "ios" : "android";
}

/** Installationsschritte für iPhone und Android; das eigene Gerät ist vorausgewählt. */
export function OsInstallTabs() {
  const [os, setOs] = useState<Os>("android");
  useEffect(() => setOs(detectOs()), []);

  return (
    <div className="space-y-3">
      <div role="group" aria-label="Gerät" className="grid max-w-sm grid-cols-2 overflow-hidden rounded-md border border-border bg-card">
        {([
          ["ios", "iPhone und iPad"],
          ["android", "Android"],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={os === key}
            onClick={() => setOs(key)}
            className={cn("h-11 text-sm font-medium", os === key ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}
          >
            {label}
          </button>
        ))}
      </div>
      <ol className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
        {STEPS[os].map((step, i) => (
          <li key={step.title} className="flex gap-4 px-4 py-4">
            <span aria-hidden="true" className="w-6 shrink-0 font-display text-2xl font-bold leading-none tabular-nums text-muted-foreground">
              {i + 1}
            </span>
            <div className="min-w-0">
              <h3 className="font-display text-xl font-semibold leading-tight">{step.title}</h3>
              <p className="mt-1 text-[15px] leading-relaxed text-muted-foreground">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
