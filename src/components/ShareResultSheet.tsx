import { useEffect, useMemo, useState } from "react";
import { Loader2, Share2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { drawShareCard, scorerLines, type GoalEvent } from "@/lib/share-card";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  opponent: string;
  homeScore: number;
  awayScore: number;
  date: string;
  events: GoalEvent[];
}

export function ShareResultSheet({ open, onOpenChange, opponent, homeScore, awayScore, date, events }: Props) {
  const { clubName, clubPrimaryColor, clubSecondaryColor } = useAuth();
  // Namen von Kindern erst zeigen, wenn die Trainerin oder der Trainer es will.
  const [withNames, setWithNames] = useState(false);
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const scorers = useMemo(() => scorerLines(events), [events]);
  const names = withNames ? scorers.join("|") : "";

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let url: string | null = null;
    setImage(null);
    setFailed(false);
    drawShareCard({
      clubName: clubName ?? "Wir",
      opponent,
      homeScore,
      awayScore,
      dateLabel: new Date(`${date}T12:00:00`).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" }),
      scorers: names ? names.split("|") : [],
      clubColors: [clubPrimaryColor ?? "#f2f4ec", clubSecondaryColor ?? "#f2f4ec"],
    })
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setImage({ blob, url });
      })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [open, names, clubName, opponent, homeScore, awayScore, date, clubPrimaryColor, clubSecondaryColor]);

  const share = async () => {
    if (!image) return;
    const file = new File([image.blob], `Ergebnis ${date}.png`, { type: "image/png" });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
        return;
      }
    } catch (error) {
      if ((error as Error).name === "AbortError") return;
    }
    const link = document.createElement("a");
    link.href = image.url;
    link.download = file.name;
    link.click();
    toast.success("Bild gespeichert");
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader className="mb-4 text-left">
          <SheetTitle className="font-display text-3xl">Ergebnis teilen</SheetTitle>
          <SheetDescription>Ein Bild für den Mannschafts-Chat oder die Vereinsseite.</SheetDescription>
        </SheetHeader>
        <div className="space-y-4">
          <div className="mx-auto aspect-[4/5] w-full max-w-xs overflow-hidden rounded-lg border border-border bg-card">
            {image ? (
              <img src={image.url} alt={`Ergebniskarte ${homeScore} zu ${awayScore} gegen ${opponent}`} className="h-full w-full" />
            ) : (
              <div className="flex h-full items-center justify-center p-4 text-center text-sm" role="status">
                {failed ? "Das Bild konnte nicht erzeugt werden." : <Loader2 className="h-6 w-6 animate-spin" aria-label="Bild wird erzeugt" />}
              </div>
            )}
          </div>
          {scorers.length > 0 && (
            <label className="flex min-h-12 items-center justify-between gap-4 rounded-lg border border-border bg-card px-4 py-2">
              <span>
                <span className="block text-[15px] font-semibold">Torschützen mit Vornamen</span>
                <span className="block text-sm text-muted-foreground">Nur, wenn die Eltern damit einverstanden sind.</span>
              </span>
              <Switch checked={withNames} onCheckedChange={setWithNames} />
            </label>
          )}
          <Button className="h-12 w-full text-base font-semibold" onClick={share} disabled={!image}>
            <Share2 className="h-5 w-5" aria-hidden="true" /> Teilen
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
