import { Link } from "react-router-dom";
import { PublicShell } from "@/components/landing/PublicShell";
import { OsInstallTabs } from "@/components/install/OsInstallTabs";
import { DeviceSelector } from "@/components/install/DeviceSelector";
import { PwaInstallPrompt } from "@/components/PwaInstallPrompt";

/** App installieren: FieldIQ als App auf den Startbildschirm, Kamera erlauben, Geräte-Tipps. */
export default function InstallGuide() {
  return (
    <PublicShell back={{ to: "/", label: "Startseite" }}>
      <div className="space-y-10">
        <header className="space-y-3">
          <h1 className="font-display text-5xl font-bold leading-none">App installieren</h1>
          <p className="max-w-prose text-[15px] text-muted-foreground">
            FieldIQ läuft im Browser. Auf den Startbildschirm gelegt, startet es wie eine App, ohne Browserleiste und mit einem Tipp. Aus einem App-Store laden musst du nichts.
          </p>
        </header>

        <PwaInstallPrompt />

        <section aria-labelledby="steps-heading" className="space-y-3">
          <h2 id="steps-heading" className="font-display text-3xl font-bold">
            So geht's
          </h2>
          <OsInstallTabs />
        </section>

        <DeviceSelector />

        <p className="border-t border-border pt-6 text-[15px] text-muted-foreground">
          Wie ein Spieltag mit FieldIQ abläuft, steht in der{" "}
          <Link to="/guide" className="font-medium text-foreground underline underline-offset-4">
            Anleitung
          </Link>
          .
        </p>
      </div>
    </PublicShell>
  );
}
