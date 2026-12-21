import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

/**
 * Hinweise der KI auf der Startseite (früher eigene Seite „Coach-KI-Inbox“).
 * Offene Hinweise, die wichtigsten zuerst; erledigen oder ausblenden direkt hier.
 */

type HintItem = {
  id: string;
  category: string;
  title: string;
  body: string;
  priority: number;
  status: string;
  action_url: string | null;
  created_at: string;
};

const CATEGORY: Record<string, string> = {
  praise: "Lob",
  warning: "Warnung",
  tactic: "Taktik",
  fitness: "Belastung",
  development: "Entwicklung",
  admin: "Organisation",
};

const VISIBLE = 3;

function internalPath(url: string | null): string | null {
  if (!url || !url.startsWith("/") || url.startsWith("//") || url.includes("\\")) return null;
  return url;
}

export function CoachHints() {
  const [items, setItems] = useState<HintItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("coach_inbox_items")
      .select("id, category, title, body, priority, status, action_url, created_at")
      .in("status", ["new", "read"])
      .order("priority")
      .order("created_at", { ascending: false })
      .limit(30);
    setItems((data as HintItem[] | null) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const setStatus = async (id: string, status: "done" | "dismissed") => {
    const previous = items;
    setItems((list) => list.filter((item) => item.id !== id));
    const { error } = await supabase.from("coach_inbox_items").update({ status }).eq("id", id);
    if (error) {
      setItems(previous);
      toast.error("Das hat nicht geklappt. Bitte erneut versuchen.");
      return;
    }
    toast.success(status === "done" ? "Als erledigt markiert" : "Ausgeblendet");
  };

  const generate = async () => {
    setGenerating(true);
    try {
      const { error } = await supabase.functions.invoke("coach-inbox-generate", { body: {} });
      if (error) throw error;
      await load();
      toast.success("Hinweise aktualisiert");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Hinweise konnten nicht erstellt werden");
    } finally {
      setGenerating(false);
    }
  };

  const shown = showAll ? items : items.slice(0, VISIBLE);

  return (
    <section id="hinweise" aria-labelledby="hints-heading" className="scroll-mt-24 space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="hints-heading" className="font-display text-2xl font-bold">
          Hinweise
          {items.length > 0 && <span className="ml-2 font-normal tabular-nums text-muted-foreground">{items.length}</span>}
        </h2>
        <button
          type="button"
          onClick={generate}
          disabled={generating}
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground disabled:opacity-50"
        >
          {generating && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {generating ? "Wird erstellt …" : "Neu erstellen"}
        </button>
      </div>

      {loading ? (
        <div className="h-24 animate-pulse rounded-md bg-muted" />
      ) : items.length === 0 ? (
        <p className="rounded-md border border-dashed border-border p-4 text-[15px] text-muted-foreground">
          Keine offenen Hinweise. Nach dem nächsten ausgewerteten Spiel schlägt die KI hier vor, was ihr angehen könnt.
        </p>
      ) : (
        <>
          <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
            {shown.map((item) => {
              const path = internalPath(item.action_url);
              const urgent = item.priority === 1;
              return (
                <li key={item.id} className="px-4 py-3">
                  <div className="flex items-start gap-3">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "mt-1 inline-block h-4 w-3 shrink-0 -rotate-6 rounded-[2px]",
                        urgent ? "bg-red-card" : item.category === "warning" ? "bg-yellow-card" : "bg-border",
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-muted-foreground">
                        {CATEGORY[item.category] ?? "Hinweis"}
                        {urgent && <span className="font-medium text-foreground">, wichtig</span>}
                      </p>
                      <p className="mt-0.5 font-display text-xl font-semibold leading-tight">{item.title}</p>
                      <p className="mt-1 whitespace-pre-wrap text-[15px] text-muted-foreground">{item.body}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-1">
                        {path && (
                          <Button asChild variant="outline" className="h-11">
                            <Link to={path}>Ansehen</Link>
                          </Button>
                        )}
                        <button
                          type="button"
                          onClick={() => void setStatus(item.id, "done")}
                          className="inline-flex min-h-11 items-center gap-1.5 px-2 text-sm font-medium text-muted-foreground hover:text-foreground"
                        >
                          <Check className="h-4 w-4" aria-hidden="true" /> Erledigt
                        </button>
                        <button
                          type="button"
                          onClick={() => void setStatus(item.id, "dismissed")}
                          className="inline-flex min-h-11 items-center gap-1.5 px-2 text-sm font-medium text-muted-foreground hover:text-foreground"
                        >
                          <X className="h-4 w-4" aria-hidden="true" /> Ausblenden
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          {items.length > VISIBLE && (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              aria-expanded={showAll}
              className="inline-flex min-h-11 items-center text-sm font-medium underline-offset-4 hover:underline"
            >
              {showAll ? "Weniger zeigen" : `Alle ${items.length} Hinweise zeigen`}
            </button>
          )}
        </>
      )}
    </section>
  );
}
