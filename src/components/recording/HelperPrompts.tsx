import { useEffect } from "react";
import { LogOut, Play } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

/**
 * Vollbild-Aufforderung zur 2. Halbzeit für Helfer-Handys. Vibriert alle
 * 15 Sekunden, bis jemand tippt (Android; iPhones vibrieren im Browser nicht).
 */
export function SecondHalfPrompt({
  open,
  onContinue,
  onLeave,
  busy = false,
}: {
  open: boolean;
  onContinue: () => void;
  onLeave: () => void;
  busy?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const buzz = () => { try { navigator.vibrate?.([300, 120, 300, 120, 300]); } catch { /* egal */ } };
    buzz();
    const timer = setInterval(buzz, 15_000);
    return () => clearInterval(timer);
  }, [open]);

  if (!open) return null;
  return (
    <div className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-5 bg-ink/95 px-6 text-center text-chalk" role="alertdialog" aria-labelledby="h2-title" aria-describedby="h2-text">
      <p className="rounded-full bg-yellow-card px-3 py-1 text-xs font-semibold text-ink">Anpfiff</p>
      <h2 id="h2-title" className="font-display text-4xl font-bold leading-none">2. Halbzeit läuft</h2>
      <p id="h2-text" className="max-w-sm text-base text-chalk/85">Bitte wieder filmen. Halte das Handy wie in der ersten Halbzeit.</p>
      <button
        type="button"
        onClick={onContinue}
        disabled={busy}
        className="inline-flex h-16 w-full max-w-sm items-center justify-center gap-2 rounded-2xl bg-chalk text-lg font-semibold text-ink active:scale-[0.98] disabled:opacity-60"
        autoFocus
      >
        <Play className="h-6 w-6" aria-hidden /> Weiterfilmen
      </button>
      <button
        type="button"
        onClick={onLeave}
        className="inline-flex h-12 items-center gap-2 rounded-full px-5 text-sm font-medium text-chalk/80 underline-offset-4 hover:underline"
      >
        <LogOut className="h-4 w-4" aria-hidden /> Ich muss los
      </button>
    </div>
  );
}

/** Rückfrage für „Ich muss los“: Bilder sichern, Trainer informieren. */
export function LeaveDialog({
  open,
  onOpenChange,
  onConfirm,
  pendingFrames,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  pendingFrames: number;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Aufnahme beenden?</AlertDialogTitle>
          <AlertDialogDescription>
            {pendingFrames > 1
              ? `Deine letzten ${pendingFrames} Bilder werden jetzt gesichert. `
              : pendingFrames === 1
                ? "Dein letztes Bild wird jetzt gesichert. "
                : "Deine Bilder sind gesichert. "}
            Der Trainer sieht in seiner Übersicht, dass du gegangen bist. Die Analyse läuft ohne dich weiter.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-11">Weiterfilmen</AlertDialogCancel>
          <AlertDialogAction className="h-11" onClick={onConfirm}>Beenden und sichern</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
