import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import AppLayout from "@/components/AppLayout";

const LABS = [
  { href: "/assistant", title: "Co-Trainer fragen", text: "Stell der KI Fragen zu euren Spielen, Gegnern und Trainingsideen." },
  { href: "/season/wrapped", title: "Saison-Rückblick", text: "Eure Saison in Zahlen und Momenten, zum Teilen mit Team und Eltern." },
];

/** Labs: Funktionen, die noch reifen. Getrennt vom Kernablauf Spiel festhalten, Bericht, Training. */
export default function Labs() {
  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl space-y-6">
        <header>
          <h1 className="font-display text-4xl font-bold leading-none">Labs</h1>
          <p className="mt-3 max-w-prose text-[15px] text-muted-foreground">
            Funktionen, die noch reifen. Sie können sich ändern. Prüf die Ergebnisse mit eigenem Blick, bevor du sie weitergibst.
          </p>
        </header>
        <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
          {LABS.map((lab) => (
            <li key={lab.href}>
              <Link to={lab.href} className="flex min-h-[4.5rem] items-center gap-4 px-4 py-3 hover:bg-raised">
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-xl font-semibold leading-tight">{lab.title}</span>
                  <span className="mt-0.5 block text-[15px] text-muted-foreground">{lab.text}</span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </AppLayout>
  );
}
