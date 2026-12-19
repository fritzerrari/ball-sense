import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { Pencil, Plus, Trash2 } from "lucide-react";
import AppLayout from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCreateField, useDeleteField, useFields, useUpdateField } from "@/hooks/use-fields";

type FieldRow = {
  id: string;
  name: string;
  width_m: number;
  height_m: number;
  calibration: unknown;
};

const COVERAGE_LABEL: Record<string, string> = {
  full: "ganzes Feld",
  left_half: "linke Hälfte",
  right_half: "rechte Hälfte",
  custom: "Ausschnitt",
};

/** Einmessung lesbar machen; ohne Datum (ältere Einmessungen) nur der Bereich. */
function calibrationText(calibration: unknown): string | null {
  if (!calibration || typeof calibration !== "object") return null;
  const c = calibration as { calibrated_at?: unknown; coverage?: unknown };
  const parts = ["Eingemessen"];
  const date = typeof c.calibrated_at === "string" ? new Date(c.calibrated_at) : null;
  if (date && Number.isFinite(date.getTime())) parts.push(`am ${date.toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" })}`);
  const coverage = typeof c.coverage === "string" ? COVERAGE_LABEL[c.coverage] : null;
  return coverage ? `${parts.join(" ")}, ${coverage}` : parts.join(" ");
}

const inputClass =
  "h-12 w-full rounded-md border border-input bg-background px-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Plätze des Vereins: Name, Größe und ob das Feld eingemessen ist. */
export default function Fields() {
  const { data: fields, isLoading } = useFields();
  const createField = useCreateField();
  const updateField = useUpdateField();
  const deleteField = useDeleteField();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<FieldRow | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [formName, setFormName] = useState("");
  const [formLength, setFormLength] = useState("105");
  const [formWidth, setFormWidth] = useState("68");
  const ids = { name: useId(), length: useId(), width: useId() };

  const openCreate = () => {
    setEditing(null);
    setFormName("");
    setFormLength("105");
    setFormWidth("68");
    setDialogOpen(true);
  };
  const openEdit = (field: FieldRow) => {
    setEditing(field);
    setFormName(field.name);
    // width_m ist die Längsseite (105), height_m die Breite (68), wie bei der Einmessung.
    setFormLength(String(field.width_m));
    setFormWidth(String(field.height_m));
    setDialogOpen(true);
  };

  const submit = async () => {
    if (!formName.trim()) return;
    const data = { name: formName.trim(), width_m: parseFloat(formLength) || 105, height_m: parseFloat(formWidth) || 68 };
    try {
      if (editing) await updateField.mutateAsync({ id: editing.id, ...data });
      else await createField.mutateAsync(data);
      setDialogOpen(false);
    } catch {
      // Fehlermeldung kommt aus dem Hook; der Dialog bleibt offen.
    }
  };

  const remove = async () => {
    if (!deleteId) return;
    try {
      await deleteField.mutateAsync(deleteId);
    } catch {
      // Fehlermeldung kommt aus dem Hook.
    }
    setDeleteId(null);
  };

  const list = (fields ?? []) as FieldRow[];

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-4xl font-bold leading-none">Plätze</h1>
            <p className="mt-2 max-w-prose text-[15px] text-muted-foreground">
              Jedes Spiel braucht einen Platz. Eingemessene Plätze liefern genauere Positionen und Zonen.
            </p>
          </div>
          <Button className="h-11" onClick={openCreate}>
            <Plus className="mr-2 h-4 w-4" aria-hidden="true" /> Platz anlegen
          </Button>
        </header>

        {isLoading ? (
          <div className="h-32 animate-pulse rounded-md bg-muted" />
        ) : list.length === 0 ? (
          <div className="rounded-md border border-dashed border-border p-6">
            <p className="font-display text-xl font-semibold">Noch kein Platz</p>
            <p className="mt-1 max-w-prose text-[15px] text-muted-foreground">Lege euren Heimplatz an. Einmessen kannst du ihn später, am besten vor dem ersten Spiel.</p>
            <Button className="mt-4 h-11" onClick={openCreate}>
              Platz anlegen
            </Button>
          </div>
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
            {list.map((field) => {
              const status = calibrationText(field.calibration);
              return (
                <li key={field.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-xl font-semibold leading-tight">{field.name}</p>
                    <p className="text-sm text-muted-foreground">
                      <span className="tabular-nums">
                        {field.width_m} × {field.height_m} m
                      </span>
                      {", "}
                      {status ?? <span className="font-medium text-foreground">noch nicht eingemessen</span>}
                    </p>
                  </div>
                  <div className="-ml-2 flex items-center gap-1 sm:ml-0">
                    <Button asChild variant={status ? "ghost" : "outline"} className="h-11">
                      <Link to={`/fields/${field.id}/calibrate`}>{status ? "Neu einmessen" : "Einmessen"}</Link>
                    </Button>
                    <button
                      type="button"
                      onClick={() => openEdit(field)}
                      aria-label={`${field.name} bearbeiten`}
                      className="flex h-11 w-11 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteId(field.id)}
                      aria-label={`${field.name} löschen`}
                      className="flex h-11 w-11 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="border-border bg-card">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">{editing ? "Platz bearbeiten" : "Platz anlegen"}</DialogTitle>
            <DialogDescription>Die Größe lässt sich beim Einmessen noch anpassen.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <div className="space-y-1.5">
              <label htmlFor={ids.name} className="text-sm font-medium">
                Name
              </label>
              <input id={ids.name} type="text" value={formName} onChange={(e) => setFormName(e.target.value)} placeholder="z. B. Hauptplatz" required className={inputClass} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor={ids.length} className="text-sm font-medium">
                  Länge in Metern
                </label>
                <input id={ids.length} type="number" inputMode="decimal" min={10} max={130} value={formLength} onChange={(e) => setFormLength(e.target.value)} className={inputClass} />
              </div>
              <div className="space-y-1.5">
                <label htmlFor={ids.width} className="text-sm font-medium">
                  Breite in Metern
                </label>
                <input id={ids.width} type="number" inputMode="decimal" min={10} max={100} value={formWidth} onChange={(e) => setFormWidth(e.target.value)} className={inputClass} />
              </div>
            </div>
            <Button type="submit" className="h-12 w-full text-base font-semibold" disabled={!formName.trim() || createField.isPending || updateField.isPending}>
              {editing ? "Speichern" : "Platz anlegen"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteId}
        onOpenChange={(open) => !open && setDeleteId(null)}
        title="Platz löschen?"
        description="Der Platz und seine Einmessung werden gelöscht. Ein Platz, auf dem schon Spiele stattfanden, lässt sich nicht löschen."
        confirmLabel="Löschen"
        onConfirm={remove}
        destructive
      />
    </AppLayout>
  );
}
