import { useEffect } from "react";
import { Link } from "react-router-dom";
import { Check, Minus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Footer } from "@/components/landing/Footer";
import { CardMarker, ConfidenceTag, PitchLines, ResultMark } from "@/components/matchday/primitives";
import { ROLE_COPY, ROLE_ORDER } from "@/lib/camera-roles";
import { cn } from "@/lib/utils";

/*
 * Landingpage: verspricht nur, was die App heute kann.
 * Keine Laufkilometer, keine Videoclips, keine erfundenen Stimmen, keine Preise ohne Kasse.
 * Bewusst ohne Animationsbibliothek und ohne Supabase: lädt als erstes und muss schnell sein.
 */

const REGISTER = "/login?mode=register";

const STEPS = [
  {
    time: "Vor dem Anpfiff",
    text: "Spiel anlegen, Handy quer an Zaun, Stativ oder Tribüne, beide Tore im Bild. Bis zu drei Eltern-Handys kommen mit einem sechsstelligen Code dazu.",
  },
  {
    time: "Während des Spiels",
    text: "Die App macht laufend Fotos vom Feld, kein Video. Das schont Akku und Datenvolumen. Tore, Karten, Ecken und Chancen tippt ihr mit, Eltern können das auch.",
  },
  {
    time: "Nach dem Abpfiff",
    text: "Die KI wertet Fotos und Einträge aus. Im Bericht stehen Ergebnis und Spielverlauf, Stärken und Baustellen und Vorschläge fürs Training. Danach löschen wir die Fotos.",
  },
];

const CAN = [
  "Ergebnis, Spielverlauf und das Spiel in Zahlen, aus euren Einträgen",
  "Grundordnung, Pressinghöhe, Kompaktheit und gefährliche Zonen, aus den Fotos",
  "Stärken und Baustellen mit Begründung, jede Aussage mit Angabe, wie sicher sie ist",
  "Welche Minuten die Kamera gesehen hat, damit du weißt, worauf der Bericht beruht",
  "Muster über mehrere Spiele, zum Beispiel Gegentore nach Standards",
  "Vorschläge fürs nächste Training zu den Baustellen",
];

const CANNOT = [
  { title: "Laufkilometer und Sprints messen", text: "Dafür bräuchte es Video oder GPS-Westen. Fotos in Abständen geben das nicht her." },
  { title: "Videoclips schneiden", text: "Die App macht Fotos, kein Video." },
  { title: "Ohne Bild etwas behaupten", text: "Hat die Kamera eine Viertelstunde nichts gesehen, steht das im Bericht statt einer Vermutung." },
];

const FAQ = [
  {
    q: "Was brauche ich dafür?",
    a: "Ein Handy mit Kamera und Browser, am besten eine Halterung für Zaun oder Stativ und eine Powerbank. Eine App aus dem Store ist nicht nötig, installieren geht auf Wunsch direkt aus dem Browser.",
  },
  {
    q: "Warum Fotos und kein Video?",
    a: "Fotos in kurzen Abständen reichen für Grundordnung, Pressinghöhe und Positionen und schonen Akku und Datenvolumen. Für Videoclips oder Laufkilometer reichen sie nicht. Deshalb verspricht FieldIQ beides auch nicht.",
  },
  {
    q: "Wie genau ist die Auswertung?",
    a: "So gut wie das Bild. Ist das ganze Feld drauf, sind Aussagen zur Taktik belastbar. Kommen Bilder nur von Ausschnitten, zum Beispiel von Eltern-Handys, markiert der Bericht sie als vorläufig. Jede Aussage zeigt, wie sicher sie ist.",
  },
  {
    q: "Was passiert mit den Fotos?",
    a: "Zur Auswertung gehen sie über unseren Hosting-Anbieter an ein KI-Modell von Google (Gemini). Nach der Auswertung löschen wir sie. Im Bericht bleiben Zahlen und Texte.",
  },
  {
    q: "Geht das auch ohne Kader?",
    a: "Ja. Dann gibt es die Auswertung für das ganze Team. Mit Kader kommen Torschützen, Vorlagen und Einsätze je Spieler dazu.",
  },
  {
    q: "Was kostet FieldIQ?",
    a: "Im Early Access testest du kostenlos und ohne Zahlungsdaten.",
  },
];

const SECTION = "scroll-mt-16 border-t border-border";
const INNER = "mx-auto max-w-6xl px-4 py-16 md:py-24";
const H2 = "font-display text-4xl font-bold leading-[0.95] md:text-6xl";

/** Beispiel eines Spielberichts in der echten Gestaltung der App (fiktive Vereine). */
function ReportSample() {
  const windows: { label: string; status: "overview" | "partial" | "patchy" }[] = [
    { label: "1.–15.", status: "overview" },
    { label: "16.–30.", status: "overview" },
    { label: "31.–45.", status: "patchy" },
    { label: "46.–60.", status: "overview" },
    { label: "61.–75.", status: "partial" },
    { label: "76.–90.", status: "overview" },
  ];
  return (
    <figure className="overflow-hidden rounded-md border border-border bg-card shadow-[0_24px_60px_-30px_rgba(0,0,0,0.45)]">
      <figcaption className="flex items-center justify-between border-b border-border px-4 py-2.5 text-sm">
        <span className="font-semibold">Spielbericht</span>
        <span className="text-muted-foreground">Beispiel mit erfundenen Vereinen</span>
      </figcaption>

      <div className="relative px-4 py-5 sm:px-5">
        <PitchLines className="text-foreground/[0.07]" />
        <div className="relative grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <p className="text-right font-display text-lg font-semibold leading-tight sm:text-xl">SV Musterdorf</p>
          <p className="flex items-center gap-1" aria-label="Ergebnis 2 zu 1">
            <span className="flex h-12 w-10 items-center justify-center rounded-[4px] bg-ink font-display text-4xl font-bold tabular-nums text-chalk ring-1 ring-inset ring-chalk/15">2</span>
            <span className="flex h-12 w-10 items-center justify-center rounded-[4px] bg-ink font-display text-4xl font-bold tabular-nums text-chalk ring-1 ring-inset ring-chalk/15">1</span>
          </p>
          <p className="font-display text-lg font-semibold leading-tight sm:text-xl">TSV Beispielstadt</p>
        </div>
        <p className="relative mt-3 flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <ResultMark result="S" /> U15, Sonntag, 11 Uhr, Hauptplatz
        </p>
      </div>

      <div className="border-t border-border px-4 py-4 sm:px-5">
        <p className="text-sm font-medium">Was die Kamera gesehen hat</p>
        <ol className="mt-2 grid grid-cols-6 gap-1" aria-label="Abdeckung je Viertelstunde">
          {windows.map((w) => (
            <li key={w.label} className="space-y-1">
              <span
                aria-hidden="true"
                className={cn(
                  "block h-3 rounded-[2px]",
                  w.status === "overview" && "bg-foreground",
                  w.status === "partial" && "bg-foreground/45",
                  w.status === "patchy" && "bg-[repeating-linear-gradient(135deg,hsl(var(--foreground))_0_3px,transparent_3px_6px)] ring-1 ring-inset ring-foreground/40",
                )}
              />
              <span className="block text-center text-xs tabular-nums text-muted-foreground">{w.label}</span>
              <span className="sr-only">
                {w.status === "overview" ? "ganzes Feld" : w.status === "partial" ? "nur Ausschnitt" : "lückenhaft"}
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-sm text-muted-foreground">Ganzes Feld in 62 von 94 Minuten. Taktikwerte für die 61. bis 75. Minute vorläufig.</p>
      </div>

      <div className="space-y-1.5 border-t border-border px-4 py-4 sm:px-5">
        <p className="font-display text-xl font-semibold leading-tight">Gegentor wieder nach einer Ecke</p>
        <p className="text-[15px] text-muted-foreground">Zum dritten Mal in den letzten vier Spielen, laut euren Einträgen.</p>
        <ConfidenceTag confidence="high" />
      </div>

      <div className="flex items-start gap-3 border-t border-border px-4 py-4 sm:px-5">
        <CardMarker level="yellow" className="mt-1" />
        <div>
          <p className="text-sm text-muted-foreground">Fürs nächste Training</p>
          <p className="font-medium">Ecken verteidigen, Zuordnung am zweiten Pfosten</p>
        </div>
      </div>
    </figure>
  );
}

export default function LandingPage() {
  // Links aus Bestätigungs- oder Passwort-Mails landen ohne erlaubte Weiterleitung hier (Site-URL).
  // Die Startseite lädt bewusst kein Supabase: Token-Fragment an die Anmeldung weiterreichen.
  useEffect(() => {
    const { hash } = window.location;
    if (!/(^#|&)(access_token|error_code)=/.test(hash)) return;
    const recovery = /(^#|&)type=recovery(&|$)/.test(hash);
    window.location.replace(`/login${recovery ? "?mode=update" : ""}${hash}`);
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <a href="#inhalt" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2">
        Zum Inhalt
      </a>

      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-4">
          <Link to="/" className="inline-flex h-11 items-center font-display text-2xl font-bold leading-none">FieldIQ</Link>
          <nav aria-label="Hauptnavigation" className="flex items-center gap-1">
            <a href="#spieltag" className="hidden h-11 items-center px-3 text-sm text-muted-foreground hover:text-foreground lg:inline-flex">So läuft es</a>
            <a href="#bericht" className="hidden h-11 items-center px-3 text-sm text-muted-foreground hover:text-foreground lg:inline-flex">Was der Bericht kann</a>
            <a href="#datenschutz" className="hidden h-11 items-center px-3 text-sm text-muted-foreground hover:text-foreground lg:inline-flex">Datenschutz</a>
            <ThemeToggle />
            <Link to="/login" className="inline-flex h-11 items-center px-3 text-sm font-medium">Anmelden</Link>
            <Button asChild className="hidden h-11 sm:inline-flex">
              <Link to={REGISTER}>Kostenlos testen</Link>
            </Button>
          </nav>
        </div>
      </header>

      <main id="inhalt">
        <section className="mx-auto grid max-w-6xl gap-12 px-4 pb-16 pt-10 md:pt-16 lg:grid-cols-[1.15fr_1fr] lg:items-center lg:gap-16 lg:pb-24">
          <div>
            <h1 className="font-display text-[3.4rem] font-bold leading-[0.9] tracking-[-0.01em] sm:text-7xl lg:text-[5.75rem]">
              Ein Handy am Zaun. Nach dem Abpfiff der Spielbericht.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground md:text-xl">
              Die App fotografiert dein Spiel vom Spielfeldrand, ihr tippt Tore und Karten mit. Nach dem Abpfiff schreibt die KI daraus
              einen Bericht: was gut lief, wo es hakt und was ins nächste Training gehört.
            </p>
            <p className="mt-3 max-w-xl text-lg text-foreground md:text-xl">Für Trainerinnen und Trainer im Amateur- und Jugendfußball.</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Button asChild size="lg" className="h-12 px-6 text-base">
                <Link to={REGISTER}>Kostenlos testen</Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-12 px-6 text-base">
                <a href="#spieltag">So läuft ein Spieltag</a>
              </Button>
            </div>
            <p className="mt-4 text-sm text-muted-foreground">Early Access: kostenlos und ohne Zahlungsdaten. Läuft im Browser auf dem Handy.</p>
          </div>
          <ReportSample />
        </section>

        <section id="spieltag" aria-labelledby="spieltag-titel" className={SECTION}>
          <div className={INNER}>
            <h2 id="spieltag-titel" className={H2}>So läuft ein Spieltag</h2>
            <ol className="mt-10 grid gap-10 md:grid-cols-3 md:gap-8">
              {STEPS.map((step) => (
                <li key={step.time} className="border-t-2 border-foreground pt-4">
                  <h3 className="font-display text-2xl font-bold leading-tight">{step.time}</h3>
                  <p className="mt-3 max-w-prose text-[17px] leading-relaxed text-muted-foreground">{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="bericht" aria-labelledby="bericht-titel" className={SECTION}>
          <div className={INNER}>
            <h2 id="bericht-titel" className={H2}>Was der Bericht kann. Und was nicht.</h2>
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted-foreground">
              Lieber eine Aussage weniger als eine erfundene. Darum steht bei jeder Aussage, wie sicher sie ist, und worauf sie beruht.
            </p>
            <div className="mt-10 grid gap-12 md:grid-cols-[1.3fr_1fr]">
              <div>
                <h3 className="font-display text-2xl font-bold">Das steht im Bericht</h3>
                <ul className="mt-4 divide-y divide-border border-y border-border">
                  {CAN.map((item) => (
                    <li key={item} className="flex gap-3 py-3 text-[17px] leading-snug">
                      <Check className="mt-0.5 h-5 w-5 shrink-0 text-win" aria-hidden="true" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="font-display text-2xl font-bold">Das kann FieldIQ nicht</h3>
                <ul className="mt-4 divide-y divide-border border-y border-border">
                  {CANNOT.map((item) => (
                    <li key={item.title} className="flex gap-3 py-3">
                      <Minus className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span>
                        <span className="block text-[17px] font-medium leading-snug">{item.title}</span>
                        <span className="mt-0.5 block text-[15px] leading-snug text-muted-foreground">{item.text}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        <section id="eltern" aria-labelledby="eltern-titel" className={SECTION}>
          <div className={cn(INNER, "grid gap-10 lg:grid-cols-[1fr_1.3fr] lg:gap-16")}>
            <div>
              <h2 id="eltern-titel" className={H2}>Eltern helfen mit</h2>
              <p className="mt-5 max-w-md text-lg leading-relaxed text-muted-foreground">
                Bis zu drei weitere Handys kommen mit dem Kamera-Code dazu. Jedes wählt eine Aufgabe, und die Auswertung weiß, wie sie die
                Bilder einordnen muss.
              </p>
              <p className="mt-4 max-w-md text-[15px] leading-relaxed text-muted-foreground">
                Handy kurz in der Tasche? Die Aufnahme pausiert von selbst. Zur zweiten Halbzeit vibriert es, und du siehst als Trainer, welches
                Handy noch Bilder schickt.
              </p>
            </div>
            <dl className="divide-y divide-border border-y border-border">
              {ROLE_ORDER.map((role) => (
                <div key={role} className="py-5">
                  <dt className="font-display text-2xl font-bold leading-tight">{ROLE_COPY[role].title}</dt>
                  <dd className="mt-1.5 text-[17px] leading-relaxed text-muted-foreground">{ROLE_COPY[role].description}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section id="datenschutz" aria-labelledby="datenschutz-titel" className={SECTION}>
          <div className={INNER}>
            <h2 id="datenschutz-titel" className={H2}>Datenschutz, auch bei Kindern</h2>
            <ul className="mt-10 grid gap-8 md:grid-cols-3">
              <li className="border-t-2 border-foreground pt-4">
                <h3 className="font-display text-2xl font-bold">Fotos werden gelöscht</h3>
                <p className="mt-2 text-[17px] leading-relaxed text-muted-foreground">Nach der Auswertung löschen wir die Spielfotos. Im Bericht bleiben Zahlen und Texte.</p>
              </li>
              <li className="border-t-2 border-foreground pt-4">
                <h3 className="font-display text-2xl font-bold">Keine Gesichtserkennung</h3>
                <p className="mt-2 text-[17px] leading-relaxed text-muted-foreground">Die KI sucht Positionen und Rückennummern, keine Gesichter.</p>
              </li>
              <li className="border-t-2 border-foreground pt-4">
                <h3 className="font-display text-2xl font-bold">Einwilligungen im Blick</h3>
                <p className="mt-2 text-[17px] leading-relaxed text-muted-foreground">
                  Im Kader hältst du je Spieler fest, ob die Einwilligung vorliegt. Ohne Einwilligung gibt es für ihn keine Einzelwerte aus den Fotos.
                </p>
              </li>
            </ul>
            <p className="mt-8 text-[15px] text-muted-foreground">
              Alles Weitere steht in der{" "}
              <Link to="/legal/datenschutz" className="font-medium text-foreground underline underline-offset-4">Datenschutzerklärung</Link>.
            </p>
          </div>
        </section>

        <section id="fragen" aria-labelledby="fragen-titel" className={SECTION}>
          <div className={cn(INNER, "grid gap-10 lg:grid-cols-[1fr_1.6fr] lg:gap-16")}>
            <h2 id="fragen-titel" className={H2}>Häufige Fragen</h2>
            <div className="divide-y divide-border border-y border-border">
              {FAQ.map((item) => (
                <details key={item.q} className="group">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-lg font-medium [&::-webkit-details-marker]:hidden">
                    {item.q}
                    <span aria-hidden="true" className="text-2xl leading-none text-muted-foreground transition-transform group-open:rotate-45">+</span>
                  </summary>
                  <p className="max-w-prose pb-5 text-[17px] leading-relaxed text-muted-foreground">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="start-titel" className={SECTION}>
          <div className={cn(INNER, "flex flex-col gap-8 md:flex-row md:items-end md:justify-between")}>
            <div>
              <h2 id="start-titel" className={H2}>Nimm dein nächstes Spiel einfach mal mit.</h2>
              <p className="mt-4 max-w-xl text-lg text-muted-foreground">Konto anlegen, Spiel eintragen, Handy an den Zaun. Den Rest erklärt die App beim ersten Mal.</p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row md:flex-col lg:flex-row">
              <Button asChild size="lg" className="h-12 px-6 text-base">
                <Link to={REGISTER}>Kostenlos testen</Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-12 px-6 text-base">
                <Link to="/tutorial">Anleitung ansehen</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
