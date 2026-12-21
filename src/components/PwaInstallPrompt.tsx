import { Link } from "react-router-dom";
import { Download, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { usePwaInstall } from "@/hooks/use-pwa-install";

/** Hinweis zum Installieren, nur wenn das Gerät es anbietet und er nicht weggeklickt wurde. */
export function PwaInstallPrompt() {
  const { canInstall, dismiss, install, isIos, setShowIosModal, showIosModal } = usePwaInstall();
  if (!canInstall) return null;

  return (
    <>
      <div className="flex flex-col gap-3 rounded-md border border-border bg-card p-4 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <p className="font-medium">FieldIQ auf den Startbildschirm legen</p>
          <p className="mt-0.5 text-[15px] text-muted-foreground">Dann startet die Aufnahme am Spielfeldrand mit einem Tipp, ohne Browserleiste.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button className="h-11" onClick={() => void install()}>
            <Download className="mr-2 h-4 w-4" aria-hidden="true" />
            {isIos ? "So geht's" : "Installieren"}
          </Button>
          <button
            type="button"
            onClick={dismiss}
            className="flex h-11 w-11 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
            aria-label="Hinweis zum Installieren ausblenden"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <Dialog open={showIosModal} onOpenChange={setShowIosModal}>
        <DialogContent className="border-border bg-card sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">Auf dem iPhone installieren</DialogTitle>
            <DialogDescription>Dauert zehn Sekunden.</DialogDescription>
          </DialogHeader>
          <ol className="divide-y divide-border overflow-hidden rounded-md border border-border text-[15px]">
            <li className="px-3 py-2.5">1. Unten in Safari auf Teilen tippen.</li>
            <li className="px-3 py-2.5">2. „Zum Home-Bildschirm“ wählen.</li>
            <li className="px-3 py-2.5">3. Mit „Hinzufügen“ bestätigen.</li>
          </ol>
          <Button asChild variant="outline" className="h-11 w-full">
            <Link to="/install" onClick={() => setShowIosModal(false)}>
              Ausführliche Anleitung
            </Link>
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
