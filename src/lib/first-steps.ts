/** Erste Schritte auf der Startseite: echter Stand statt einer Textwand. */
export type FirstStepId = "team" | "match" | "record" | "report";

export interface FirstStep {
  id: FirstStepId;
  title: string;
  hint: string;
  done: boolean;
  /** Genau ein Schritt ist der nächste: der erste noch offene. */
  next: boolean;
}

export interface FirstStepsInput {
  hasTeam: boolean;
  matchStatuses: string[];
}

const RECORDED = new Set(["processing", "done", "completed"]);
const REPORTED = new Set(["done", "completed"]);

export function firstSteps({ hasTeam, matchStatuses }: FirstStepsInput): FirstStep[] {
  const reported = matchStatuses.some((s) => REPORTED.has(s));
  const recorded = reported || matchStatuses.some((s) => RECORDED.has(s));
  const hasMatch = recorded || matchStatuses.length > 0;

  const steps: Omit<FirstStep, "next">[] = [
    {
      id: "team",
      title: "Mannschaft verknüpfen",
      hint: "Spielplan und Tabelle kommen danach automatisch von fussball.de.",
      done: hasTeam,
    },
    {
      id: "match",
      title: "Erstes Spiel anlegen",
      hint: "Gegner und Datum reichen. Du bekommst einen Code für mitfilmende Eltern.",
      done: hasMatch,
    },
    {
      id: "record",
      title: "Spiel mit dem Handy aufnehmen",
      hint: "Handy quer an Zaun oder Stativ, Aufnahme starten. Den Rest macht die App.",
      done: recorded,
    },
    {
      id: "report",
      title: "Bericht lesen",
      hint: "Nach dem Abpfiff: Baustellen, Stärken und Ideen fürs Training.",
      done: reported,
    },
  ];

  const nextIndex = steps.findIndex((s) => !s.done);
  return steps.map((s, i) => ({ ...s, next: i === nextIndex }));
}

export function firstStepsComplete(steps: FirstStep[]): boolean {
  return steps.every((s) => s.done);
}
