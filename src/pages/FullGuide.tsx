import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { PublicShell } from "@/components/landing/PublicShell";

/*
 * Anleitung: der eine Ort für Einrichtung, Spieltag, Bericht, Datenschutz und Hilfe.
 * Ersetzt die frühere Kurz-Anleitung (/tutorial) und die Ablaufbeschreibung beim Installieren.
 * Nur beschreiben, was die App wirklich tut (Fotos im Abstand von 15–60 s, keine Laufwege).
 */

type Step = { title: string; body: ReactNode };

const SETUP: Step[] = [
  {
    title: "Konto und Verein",
    body: "Konto mit E-Mail und Passwort anlegen. Die Einrichtung fragt Verein, Kader, Platz und Handy ab. Alles lässt sich später unter Einstellungen ändern.",
  },
  {
    title: "Mannschaft von fussball.de übernehmen",
    body: "Unter Einstellungen, Mannschaften die Adresse eurer Vereinsseite auf fussball.de einfügen. Spielplan, Kader und Tabelle kommen dann automatisch, und das nächste Spiel steht auf der Startseite.",
  },
  {
    title: "Kader und Einwilligungen",
    body: "Spieler im Kader anlegen oder aus einer Liste übernehmen. Für jeden Spieler festhalten, ob eine Einwilligung vorliegt, bei Minderjährigen von den Eltern. Ohne Einwilligung gibt es für diesen Spieler keine Einzelwerte aus den Fotos. Werte für die ganze Mannschaft entstehen trotzdem.",
  },
  {
    title: "Platz anlegen und einmessen",
    body: "Unter Plätze den Heimplatz mit seiner Größe anlegen. Zum Einmessen ein Foto aus der Position machen, von der aus ihr filmt, und die vier Ecken antippen. Das verbessert Positionen und Zonen im Bericht.",
  },
];

const MATCHDAY: Step[] = [
  {
    title: "Spiel anlegen",
    body: "Auf Aufnehmen tippen. Das nächste Spiel aus dem Spielplan ist schon eingetragen. Die Trikotfarben helfen der KI, die Teams auseinanderzuhalten, und eure Spielidee, etwa Pressing, nimmt der Bericht als Maßstab.",
  },
  {
    title: "Handy aufstellen",
    body: "Quer, erhöht und möglichst auf Höhe der Mittellinie, sodass das ganze Feld im Bild ist: am Zaun, auf einem Stativ oder auf der Tribüne. Weitwinkel nutzen, Akku voll oder Powerbank dabei, Stromsparmodus aus. FieldIQ macht Fotos, meist alle 15 bis 60 Sekunden, kein Video. Das Display bleibt während der Aufnahme an, wenn das Handy das zulässt.",
  },
  {
    title: "Helfer dazuholen",
    body: "Wer möchte, teilt den Helfer-Code per WhatsApp. Bis zu drei Helfer-Handys können mitmachen, ohne eigenes Konto. Jeder wählt eine Aufgabe: Ganzes Feld filmen, Mein Kind und Szenen oder Nur Ereignisse tippen. In der Übersicht siehst du, welches Handy wann zuletzt ein Bild geschickt hat.",
  },
  {
    title: "Während des Spiels",
    body: "Tore, Gegentore, Karten und Wechsel im Ticker antippen. Diese Einträge sind die sichersten Daten im Bericht: Ergebnis, Spielverlauf und Torzeiten kommen daraus. Zur Pause das Halbzeit-Signal geben.",
  },
  {
    title: "Nach dem Abpfiff",
    body: "Aufnahme beenden und warten, bis die Bilder angekommen sind. Danach läuft die Auswertung auf dem Server weiter, auch wenn die App geschlossen ist. Meist ist der Bericht nach wenigen Minuten fertig. Statt live zu filmen, kannst du auch ein Video hochladen; FieldIQ nimmt daraus alle 30 Sekunden ein Bild.",
  },
];

const REPORT: Step[] = [
  {
    title: "Was sicher ist",
    body: "Ergebnis, Tore, Karten, Wechsel und alles, was ihr eintragt. Daraus berechnet FieldIQ Spielverlauf, Torzeiten und Muster über mehrere Spiele.",
  },
  {
    title: "Was aus den Fotos kommt",
    body: "Grundordnung, Pressinghöhe, Räume und Zonen. Jede KI-Aussage zeigt, wie sicher sie ist.",
  },
  {
    title: "Wie gut das Spiel im Bild war",
    body: "Der Bericht zeigt je Viertelstunde, ob das ganze Feld im Bild war. Lücken senken die Sicherheit der Taktikwerte. Fehlt eine Halbzeit, steht dort nicht aufgezeichnet statt geschätzter Werte.",
  },
  {
    title: "Laufwerte",
    body: "Strecke und Tempo lassen sich aus Fotos im Abstand von 15 bis 60 Sekunden nicht messen. Wo solche Werte auftauchen, sind sie eingeklappt und als grobe Schätzung beschriftet.",
  },
  {
    title: "Was ihr daraus macht",
    body: "Trainingsvorschläge stehen im Bericht, Hinweise auf der Startseite. Unter Spiele, Vorbereitung entsteht ein Matchplan für den nächsten Gegner. Die Saison zeigt eure Spiele und die Liga.",
  },
];

const TROUBLE: { q: string; a: string }[] = [
  {
    q: "Das Display geht während der Aufnahme aus",
    a: "Stromsparmodus ausschalten. Auf dem iPhone unter Einstellungen, Anzeige & Helligkeit, Automatische Sperre einen längeren Wert wählen. Geht das Handy trotzdem in den Ruhezustand, setzt FieldIQ die Aufnahme beim Entsperren fort; die Lücke steht dann im Bericht.",
  },
  {
    q: "Auf der Startseite steht kein nächstes Spiel",
    a: "Unter Einstellungen, Mannschaften eure Mannschaft von fussball.de übernehmen und als Standard festlegen. Ein Spiel kannst du auch jederzeit selbst anlegen.",
  },
  {
    q: "Ein Helfer kommt nicht rein",
    a: "Den Code noch einmal prüfen. Unter Einstellungen, Helfer-Codes siehst du, welche Codes aktiv sind. Höchstens drei sind gleichzeitig aktiv.",
  },
  {
    q: "Die Auswertung hängt oder schlägt fehl",
    a: "Auf der Seite Auswertung läuft steht, ob die Bilder angekommen sind und woran es hakt. Mit Auswertung neu starten geht es noch einmal los.",
  },
  {
    q: "Die zweite Halbzeit fehlt im Bericht",
    a: "Aus der zweiten Halbzeit kamen keine Bilder an, etwa weil das Handy aus war. Der Bericht schätzt sie nicht, sondern zeigt sie als nicht aufgezeichnet.",
  },
  {
    q: "Ein Spieler hat keine Einzelwerte",
    a: "Im Kader prüfen, ob seine Einwilligung eingetragen ist. Ohne Einwilligung bekommt er keine Einzelwerte aus den Fotos.",
  },
];

const CHAPTERS = [
  { id: "einrichten", label: "Einrichten" },
  { id: "spieltag", label: "Spieltag" },
  { id: "bericht", label: "Der Bericht" },
  { id: "datenschutz", label: "Datenschutz" },
  { id: "hilfe", label: "Probleme lösen" },
];

function Steps({ steps }: { steps: Step[] }) {
  return (
    <ol className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
      {steps.map((step, i) => (
        <li key={step.title} className="flex gap-4 px-4 py-4">
          <span aria-hidden="true" className="w-6 shrink-0 font-display text-2xl font-bold leading-none tabular-nums text-muted-foreground">
            {i + 1}
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-xl font-semibold leading-tight">{step.title}</h3>
            <p className="mt-1 text-[15px] leading-relaxed text-muted-foreground">{step.body}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

function Chapter({ id, title, intro, children }: { id: string; title: string; intro?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-20 space-y-3">
      <div>
        <h2 id={`${id}-heading`} className="font-display text-3xl font-bold">
          {title}
        </h2>
        {intro && <p className="mt-1 max-w-prose text-[15px] text-muted-foreground">{intro}</p>}
      </div>
      {children}
    </section>
  );
}

export default function FullGuide() {
  return (
    <PublicShell back={{ to: "/", label: "Startseite" }}>
      <div className="space-y-10">
        <header className="space-y-4">
          <h1 className="font-display text-5xl font-bold leading-none">Anleitung</h1>
          <p className="max-w-prose text-[15px] text-muted-foreground">Vom ersten Anmelden bis zum Spielbericht. Die Einrichtung macht ihr einmal, danach ist ein Spieltag in fünf Schritten erledigt.</p>
          <nav aria-label="Kapitel" className="-mx-4 overflow-x-auto px-4">
            <ul className="flex w-max gap-2">
              {CHAPTERS.map((c) => (
                <li key={c.id}>
                  <a href={`#${c.id}`} className="inline-flex h-11 items-center rounded-md border border-border bg-card px-3 text-sm font-medium text-muted-foreground hover:text-foreground">
                    {c.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </header>

        <Chapter id="einrichten" title="Einrichten" intro="Einmal vor dem ersten Spiel, etwa zehn Minuten.">
          <Steps steps={SETUP} />
          <p className="text-[15px] text-muted-foreground">
            Damit FieldIQ wie eine App auf dem Startbildschirm liegt:{" "}
            <Link to="/install" className="font-medium text-foreground underline underline-offset-4">
              App installieren
            </Link>
          </p>
        </Chapter>

        <Chapter id="spieltag" title="Spieltag">
          <Steps steps={MATCHDAY} />
        </Chapter>

        <Chapter id="bericht" title="Der Bericht" intro="Was im Bericht steht und wie sicher es ist.">
          <Steps steps={REPORT} />
        </Chapter>

        <Chapter id="datenschutz" title="Datenschutz">
          <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card text-[15px] leading-relaxed">
            <li className="px-4 py-3">Für die Auswertung schickt FieldIQ die Fotos an ein KI-Modell (Google Gemini). Nach der fertigen Auswertung werden die Fotos gelöscht.</li>
            <li className="px-4 py-3">Einzelwerte für einen Spieler gibt es nur mit seiner Einwilligung, bei Minderjährigen mit der der Eltern. Werte für die ganze Mannschaft betrifft das nicht.</li>
            <li className="px-4 py-3">Einwilligungen pflegt ihr im Kader, auch einen Widerruf.</li>
          </ul>
          <p className="text-[15px] text-muted-foreground">
            Alles Weitere steht in der{" "}
            <Link to="/legal/datenschutz" className="font-medium text-foreground underline underline-offset-4">
              Datenschutzerklärung
            </Link>
            .
          </p>
        </Chapter>

        <Chapter id="hilfe" title="Probleme lösen">
          <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
            {TROUBLE.map((t) => (
              <li key={t.q}>
                <details className="group">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-medium">
                    {t.q}
                    <span aria-hidden="true" className="shrink-0 text-muted-foreground transition-transform group-open:rotate-90">
                      ›
                    </span>
                  </summary>
                  <p className="px-4 pb-4 text-[15px] leading-relaxed text-muted-foreground">{t.a}</p>
                </details>
              </li>
            ))}
          </ul>
        </Chapter>

        <div className="flex flex-wrap gap-2 border-t border-border pt-6">
          <Button asChild className="h-12 text-base">
            <Link to="/login?mode=register">Kostenlos testen</Link>
          </Button>
          <Button asChild variant="outline" className="h-12 text-base">
            <Link to="/dashboard">Zur App</Link>
          </Button>
        </div>
      </div>
    </PublicShell>
  );
}
