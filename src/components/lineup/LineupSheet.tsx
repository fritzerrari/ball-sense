import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { LineupEditor } from "./LineupEditor";

export function LineupSheet({ matchId, open, onOpenChange }: { matchId: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto pb-0 sm:max-w-md">
        <SheetHeader className="mb-3 text-left">
          <SheetTitle className="font-display text-3xl">Wer ist dabei?</SheetTitle>
          <SheetDescription className="sr-only">Aufstellung für dieses Spiel wählen</SheetDescription>
        </SheetHeader>
        {open && <LineupEditor matchId={matchId} onDone={() => onOpenChange(false)} />}
      </SheetContent>
    </Sheet>
  );
}
