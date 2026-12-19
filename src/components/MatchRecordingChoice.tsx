import { KeyRound, Upload, Video } from "lucide-react";

type RecordingMode = "self" | "helper" | "upload";

interface MatchRecordingChoiceProps {
  onSelect: (mode: RecordingMode) => void;
}

const choices: { mode: RecordingMode; icon: typeof Video; title: string; desc: string; recommended?: boolean }[] = [
  {
    mode: "self",
    icon: Video,
    title: "Ich filme selbst",
    desc: "Handy quer an Zaun, Stativ oder Tribüne, beide Tore im Bild. Eltern können später mit dem Kamera-Code dazukommen.",
    recommended: true,
  },
  {
    mode: "helper",
    icon: KeyRound,
    title: "Jemand anderes filmt",
    desc: "Du schickst einen sechsstelligen Code. Bis zu drei Handys können ihn nutzen.",
  },
  {
    mode: "upload",
    icon: Upload,
    title: "Video hochladen",
    desc: "Ein vorhandenes Video vom Spiel. Die App nimmt daraus Einzelbilder.",
  },
];

export default function MatchRecordingChoice({ onSelect }: MatchRecordingChoiceProps) {
  return (
    <section aria-labelledby="recording-choice-title" className="space-y-3">
      <h2 id="recording-choice-title" className="font-display text-2xl font-bold">Wie wird aufgenommen?</h2>
      <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
        {choices.map(({ mode, icon: Icon, title, desc, recommended }) => (
          <li key={mode}>
            <button
              type="button"
              onClick={() => {
                if (navigator.vibrate) navigator.vibrate(20);
                onSelect(mode);
              }}
              className="flex min-h-[5rem] w-full items-start gap-4 px-4 py-4 text-left hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              <Icon className="mt-1 h-6 w-6 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-display text-xl font-semibold leading-tight">{title}</span>
                  {recommended && <span className="text-sm text-muted-foreground">empfohlen</span>}
                </span>
                <span className="mt-1 block text-[15px] leading-snug text-muted-foreground">{desc}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
