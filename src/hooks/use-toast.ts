import type { ReactNode } from "react";
import { toast as sonnerToast } from "sonner";

/**
 * Kompatibilität für ältere shadcn-Aufrufe: toast({ title, description, variant }).
 * Die App zeigt Hinweise nur noch über Sonner; ein zweites Toast-System im
 * Start-Paket würde Platz kosten und Meldungen stumm verschlucken.
 */
type LegacyToast = {
  title?: ReactNode;
  description?: ReactNode;
  variant?: "default" | "destructive";
  duration?: number;
};

function toast({ title, description, variant, duration }: LegacyToast) {
  const message = title ?? description ?? "";
  const options = { description: title ? description : undefined, duration };
  const id = variant === "destructive" ? sonnerToast.error(message, options) : sonnerToast(message, options);
  return {
    id: String(id),
    dismiss: () => sonnerToast.dismiss(id),
  };
}

function useToast() {
  return {
    toast,
    dismiss: (toastId?: string | number) => sonnerToast.dismiss(toastId),
  };
}

export { useToast, toast };
