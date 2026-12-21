import AppLayout from "@/components/AppLayout";
import { useParams, useNavigate, Link, useSearchParams } from "react-router-dom";
import { useState, useRef, useEffect, useCallback, useId } from "react";
import { ArrowLeft, Camera, ImageUp, Loader2, RotateCcw, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useField, useSaveCalibration } from "@/hooks/use-fields";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

import type { FieldCoverage, FieldRect } from "@/lib/types";

type CornerPoint = { x: number; y: number };

const COVERAGE_OPTIONS: { value: FieldCoverage; label: string; desc: string; rect: FieldRect }[] = [
  { value: "full", label: "Ganzes Feld", desc: "Alle vier Ecken im Bild", rect: { x: 0, y: 0, w: 1, h: 1 } },
  { value: "left_half", label: "Linke Hälfte", desc: "Bis zur Mittellinie", rect: { x: 0, y: 0, w: 0.5, h: 1 } },
  { value: "right_half", label: "Rechte Hälfte", desc: "Ab der Mittellinie", rect: { x: 0.5, y: 0, w: 0.5, h: 1 } },
  { value: "custom", label: "Anderer Ausschnitt", desc: "Nur ein Teil des Feldes", rect: { x: 0, y: 0, w: 1, h: 1 } },
];

const FIELD_PRESETS = [
  { label: "Großfeld", width: "105", height: "68" },
  { label: "Jugend", width: "80", height: "55" },
  { label: "Kleinfeld", width: "68", height: "50" },
  { label: "Futsal", width: "40", height: "20" },
];

const CORNER_LABELS = ["links oben", "rechts oben", "rechts unten", "links unten"];

export default function FieldCalibration() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { data: field, isLoading } = useField(id);
  const saveCalibration = useSaveCalibration();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const lastInputRef = useRef<{ x: number; y: number; ts: number } | null>(null);

  const [points, setPoints] = useState<CornerPoint[]>([]);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [width, setWidth] = useState("105");
  const [height, setHeight] = useState("68");
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const [coverage, setCoverage] = useState<FieldCoverage>("full");
  const [fieldRect, setFieldRect] = useState<FieldRect>({ x: 0, y: 0, w: 1, h: 1 });
  const canSave = points.length === 4;
  const returnTo = searchParams.get("returnTo");
  const fromSnapshot = searchParams.get("fromSnapshot") === "1";
  const backHref = returnTo || "/fields";
  const backLabel = returnTo ? "Zurück zur Aufnahme" : "Plätze";
  const saveLabel = returnTo ? "Speichern und weiter" : "Einmessung speichern";
  // width_m ist die Längsseite (z. B. 105 m), height_m die Breite (68 m).
  const widthId = useId();
  const heightId = useId();

  useEffect(() => {
    if (field) {
      setWidth(String(field.width_m));
      setHeight(String(field.height_m));
    }
  }, [field]);

  // Auto-load snapshot from live camera if available
  useEffect(() => {
    if (fromSnapshot) {
      const snapshot = sessionStorage.getItem("calibration_snapshot");
      if (snapshot) {
        sessionStorage.removeItem("calibration_snapshot");
        setImageUrl(snapshot);
        toast.success("Kamerabild übernommen. Tippe jetzt die vier Ecken des Feldes an.");
      }
    }
  }, [fromSnapshot]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    e.target.value = "";
    setImageUrl(URL.createObjectURL(file));
    setPoints([]);
  };

  const getRelativePos = useCallback((clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const x = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));
    return { x, y };
  }, []);

  const addPoint = useCallback((x: number, y: number) => {
    setPoints((prev) => {
      if (prev.length >= 4) return prev;
      return [...prev, { x, y }];
    });
    if (navigator.vibrate) navigator.vibrate(30);
  }, []);

  const handlePointInput = useCallback((clientX: number, clientY: number) => {
    const pos = getRelativePos(clientX, clientY);
    if (!pos) return;
    const now = Date.now();
    const last = lastInputRef.current;
    if (last && now - last.ts < 350 && Math.abs(last.x - pos.x) < 1.5 && Math.abs(last.y - pos.y) < 1.5) {
      return;
    }
    lastInputRef.current = { x: pos.x, y: pos.y, ts: now };
    addPoint(pos.x, pos.y);
  }, [addPoint, getRelativePos]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingIndex !== null) return;
    if ((e.target as HTMLElement).closest("[data-drag-handle]")) return;
    handlePointInput(e.clientX, e.clientY);
  };

  // onClick as fallback for mobile browsers where pointerDown doesn't fire reliably
  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (draggingIndex !== null) return;
    if ((e.target as HTMLElement).closest("[data-drag-handle]")) return;
    handlePointInput(e.clientX, e.clientY);
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (draggingIndex !== null) return;
    if ((e.target as HTMLElement).closest("[data-drag-handle]")) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    e.preventDefault();
    handlePointInput(touch.clientX, touch.clientY);
  };

  const startDrag = (index: number, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDraggingIndex(index);
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  useEffect(() => {
    if (draggingIndex === null) return;

    const movePoint = (clientX: number, clientY: number) => {
      const pos = getRelativePos(clientX, clientY);
      if (!pos) return;
      setPoints((prev) => prev.map((p, i) => (i === draggingIndex ? pos : p)));
    };

    const handlePointerMove = (e: PointerEvent) => {
      e.preventDefault();
      movePoint(e.clientX, e.clientY);
    };
    const handlePointerUp = () => setDraggingIndex(null);

    window.addEventListener("pointermove", handlePointerMove, { passive: false });
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [draggingIndex, getRelativePos]);

  useEffect(() => {
    return () => {
      if (imageUrl?.startsWith("blob:")) URL.revokeObjectURL(imageUrl);
    };
  }, [imageUrl]);

  const undoLastPoint = () => {
    setPoints((prev) => prev.slice(0, -1));
  };

  const applyPreset = (preset: (typeof FIELD_PRESETS)[number]) => {
    setWidth(preset.width);
    setHeight(preset.height);
  };

  const handleCoverageChange = (value: FieldCoverage) => {
    setCoverage(value);
    const opt = COVERAGE_OPTIONS.find(o => o.value === value);
    if (opt) setFieldRect(opt.rect);
  };

  const handleSave = async () => {
    if (!id || points.length !== 4) return;
    const calibration = {
      points,
      width_m: parseFloat(width) || 105,
      height_m: parseFloat(height) || 68,
      calibrated_at: new Date().toISOString(),
      coverage,
      field_rect: fieldRect,
    };
    try {
      await saveCalibration.mutateAsync({ fieldId: id, calibration });
      navigate(backHref);
    } catch {
      // Fehlermeldung kommt aus dem Hook; auf der Seite bleiben, damit nichts verloren geht.
    }
  };

  if (isLoading) {
    return (
      <AppLayout>
        <div className="mx-auto max-w-3xl space-y-4" aria-busy="true">
          <div className="h-10 w-48 animate-pulse rounded bg-muted" />
          <div className="aspect-video animate-pulse rounded-md bg-muted" />
        </div>
      </AppLayout>
    );
  }

  if (!field) {
    return (
      <AppLayout>
        <div className="mx-auto max-w-3xl space-y-3 py-12">
          <h1 className="font-display text-3xl font-bold">Platz nicht gefunden</h1>
          <Button asChild variant="outline" className="h-11">
            <Link to="/fields">Zu den Plätzen</Link>
          </Button>
        </div>
      </AppLayout>
    );
  }

  const next = points.length < 4 ? CORNER_LABELS[points.length] : null;

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl space-y-6">
        <Link to={backHref} className="-ml-1 inline-flex min-h-11 items-center gap-1.5 px-1 text-sm font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {backLabel}
        </Link>

        <header>
          <h1 className="font-display text-4xl font-bold leading-none">{field.name} einmessen</h1>
          <p className="mt-2 max-w-prose text-[15px] text-muted-foreground">
            Ein Foto aus der Position, von der aus ihr filmt. Dann die vier Ecken des Feldes antippen. So kann FieldIQ Positionen auf dem Feld richtig zuordnen.
          </p>
        </header>

        <section aria-labelledby="photo-heading" className="space-y-3">
          <h2 id="photo-heading" className="font-display text-2xl font-bold">
            1. Foto und Ecken
          </h2>
          <div className="flex flex-wrap gap-2">
            <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileUpload} className="hidden" aria-hidden="true" tabIndex={-1} />
            <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" onChange={handleFileUpload} className="hidden" aria-hidden="true" tabIndex={-1} />
            <Button variant="outline" className="h-11" onClick={() => cameraInputRef.current?.click()}>
              <Camera className="mr-2 h-4 w-4" aria-hidden="true" /> Foto machen
            </Button>
            <Button variant="outline" className="h-11" onClick={() => fileInputRef.current?.click()}>
              <ImageUp className="mr-2 h-4 w-4" aria-hidden="true" /> Bild auswählen
            </Button>
          </div>

          <div
            ref={containerRef}
            className="relative aspect-video cursor-crosshair select-none overflow-hidden rounded-md border border-border bg-muted"
            style={{ touchAction: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none" } as React.CSSProperties}
            onPointerDown={handlePointerDown}
            onClick={handleClick}
            onTouchEnd={handleTouchEnd}
            onContextMenu={(e) => e.preventDefault()}
            aria-label={imageUrl ? `Spielfeldfoto. ${next ? `Als Nächstes die Ecke ${next} antippen.` : "Alle vier Ecken sind gesetzt."}` : "Noch kein Foto"}
            role="img"
          >
            {imageUrl && <img src={imageUrl} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover" draggable={false} />}

            {/* Diese Ebene darf keine Berührungen abfangen. */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              {!imageUrl ? (
                <span className="px-6 text-center text-[15px] text-muted-foreground">Mach ein Foto vom Feld oder wähle ein Bild aus.</span>
              ) : next ? (
                <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-md bg-ink px-3 py-1.5 text-sm font-medium text-chalk">
                  Ecke {points.length + 1} von 4: {next}
                </span>
              ) : null}
            </div>

            {points.length >= 2 && (
              <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
                {points.map((p, i) => {
                  if (i === 0) return null;
                  const prev = points[i - 1];
                  return <line key={i} x1={`${prev.x}%`} y1={`${prev.y}%`} x2={`${p.x}%`} y2={`${p.y}%`} stroke="hsl(var(--chalk))" strokeWidth="2" strokeDasharray="6" />;
                })}
                {points.length === 4 && (
                  <line x1={`${points[3].x}%`} y1={`${points[3].y}%`} x2={`${points[0].x}%`} y2={`${points[0].y}%`} stroke="hsl(var(--chalk))" strokeWidth="2" strokeDasharray="6" />
                )}
              </svg>
            )}

            {points.map((p, i) => (
              <div
                key={`corner-${i}`}
                data-drag-handle
                className="absolute z-10 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 cursor-grab items-center justify-center rounded-full border-2 border-chalk bg-ink font-display text-lg font-bold text-chalk active:cursor-grabbing"
                style={{ left: `${p.x}%`, top: `${p.y}%` }}
                onPointerDown={(e) => startDrag(i, e)}
                aria-hidden="true"
              >
                {i + 1}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-x-1 gap-y-2">
            <p className="mr-auto text-sm text-muted-foreground" aria-live="polite">
              {points.length === 4 ? "Alle vier Ecken gesetzt. Punkte lassen sich noch verschieben." : `${points.length} von 4 Ecken gesetzt. Reihenfolge: links oben, rechts oben, rechts unten, links unten.`}
            </p>
            {points.length > 0 && (
              <Button variant="ghost" className="h-11" onClick={undoLastPoint}>
                <Undo2 className="mr-2 h-4 w-4" aria-hidden="true" /> Letzte Ecke
              </Button>
            )}
            {points.length > 0 && (
              <Button variant="ghost" className="h-11" onClick={() => setPoints([])}>
                <RotateCcw className="mr-2 h-4 w-4" aria-hidden="true" /> Alle Ecken neu
              </Button>
            )}
          </div>
        </section>

        <section aria-labelledby="coverage-heading" className="space-y-3">
          <h2 id="coverage-heading" className="font-display text-2xl font-bold">
            2. Was ist im Bild?
          </h2>
          <div role="group" aria-labelledby="coverage-heading" className="grid grid-cols-2 gap-2">
            {COVERAGE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-pressed={coverage === opt.value}
                onClick={() => handleCoverageChange(opt.value)}
                className={cn(
                  "rounded-md border p-3 text-left",
                  coverage === opt.value ? "border-foreground bg-raised" : "border-border bg-card hover:border-foreground/40",
                )}
              >
                <span aria-hidden="true" className="relative mb-2 block h-8 w-full overflow-hidden rounded-[3px] border border-border bg-muted">
                  <span
                    className="absolute bg-win/40"
                    style={{ left: `${opt.rect.x * 100}%`, top: `${opt.rect.y * 100}%`, width: `${opt.rect.w * 100}%`, height: `${opt.rect.h * 100}%` }}
                  />
                  <span className="absolute left-1/2 top-0 h-full w-px bg-foreground/30" />
                </span>
                <span className="block font-medium">{opt.label}</span>
                <span className="block text-sm text-muted-foreground">{opt.desc}</span>
              </button>
            ))}
          </div>
          {coverage !== "full" && (
            <p className="text-sm text-muted-foreground">Bei einem Ausschnitt rechnet FieldIQ die Positionen auf das ganze Feld um. Setze die Ecken dann an den Rändern des sichtbaren Bereichs.</p>
          )}
        </section>

        <section aria-labelledby="size-heading" className="space-y-3">
          <h2 id="size-heading" className="font-display text-2xl font-bold">
            3. Größe des Feldes
          </h2>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Vorlagen">
            {FIELD_PRESETS.map((preset) => {
              const active = width === preset.width && height === preset.height;
              return (
                <button
                  key={preset.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => applyPreset(preset)}
                  className={cn(
                    "h-11 rounded-md border px-3 text-sm font-medium",
                    active ? "border-foreground bg-foreground text-background" : "border-border bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  {preset.label} {preset.width} × {preset.height} m
                </button>
              );
            })}
          </div>
          <div className="flex gap-4">
            <div className="space-y-1.5">
              <label htmlFor={widthId} className="text-sm font-medium">
                Länge in Metern
              </label>
              <input
                id={widthId}
                type="number"
                inputMode="decimal"
                min={10}
                max={130}
                value={width}
                onChange={(e) => setWidth(e.target.value)}
                className="h-12 w-28 rounded-md border border-input bg-background px-3 text-base tabular-nums text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor={heightId} className="text-sm font-medium">
                Breite in Metern
              </label>
              <input
                id={heightId}
                type="number"
                inputMode="decimal"
                min={10}
                max={100}
                value={height}
                onChange={(e) => setHeight(e.target.value)}
                className="h-12 w-28 rounded-md border border-input bg-background px-3 text-base tabular-nums text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
          </div>
        </section>

        <div className="flex flex-col gap-2 border-t border-border pt-4 sm:flex-row">
          <Button className="h-12 text-base font-semibold" disabled={!canSave || saveCalibration.isPending} onClick={() => void handleSave()}>
            {saveCalibration.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
            {saveLabel}
          </Button>
          {returnTo && (
            <Button asChild variant="ghost" className="h-12">
              <Link to={backHref}>Später einmessen</Link>
            </Button>
          )}
          {!canSave && <p className="self-center text-sm text-muted-foreground">Speichern geht, sobald alle vier Ecken gesetzt sind.</p>}
        </div>
      </div>
    </AppLayout>
  );
}
