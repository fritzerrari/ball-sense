import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PublicShell } from "@/components/landing/PublicShell";
// KI- und Nutzer-HTML immer bereinigen, bevor es gerendert wird (Schutz vor XSS).
import { sanitizeHtml } from "@/lib/legal";

const TITLES: Record<string, string> = { impressum: "Impressum", datenschutz: "Datenschutz", agb: "AGB" };

/** Rechtstexte aus der Datenbank (legal_documents), bereinigt angezeigt. */
export default function LegalPage() {
  const { slug } = useParams();

  const { data: doc, isLoading, isError, refetch } = useQuery({
    queryKey: ["legal_doc", slug],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("legal_documents")
        .select("title, html_content, updated_at")
        .eq("slug", slug!)
        .eq("active", true)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!slug,
  });

  const fallbackTitle = TITLES[slug ?? ""] ?? "Dokument";

  return (
    <PublicShell back={{ to: "/", label: "Startseite" }}>
      {isLoading ? (
        <div className="space-y-3" aria-busy="true" aria-label="Wird geladen">
          <div className="h-10 w-56 animate-pulse rounded bg-muted" />
          <div className="h-4 w-full animate-pulse rounded bg-muted" />
          <div className="h-4 w-5/6 animate-pulse rounded bg-muted" />
        </div>
      ) : isError ? (
        <div className="py-8">
          <h1 className="font-display text-4xl font-bold">{fallbackTitle}</h1>
          <p className="mt-3 text-[15px] text-muted-foreground">Der Text konnte gerade nicht geladen werden. Prüf die Verbindung und versuch es noch einmal.</p>
          <button type="button" onClick={() => void refetch()} className="mt-4 inline-flex h-11 items-center rounded-md border border-border px-4 text-sm font-medium">
            Erneut laden
          </button>
        </div>
      ) : !doc ? (
        <div className="py-8">
          <h1 className="font-display text-4xl font-bold">{fallbackTitle}</h1>
          <p className="mt-3 text-[15px] text-muted-foreground">Dieser Text ist noch nicht hinterlegt.</p>
        </div>
      ) : (
        <article>
          <h1 className="font-display text-4xl font-bold leading-tight">{doc.title}</h1>
          <p className="mt-2 text-sm text-muted-foreground">Stand: {new Date(doc.updated_at).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" })}</p>
          <div
            className="prose mt-6 max-w-none text-[15px] prose-headings:font-display prose-headings:font-semibold prose-a:underline-offset-4"
            dangerouslySetInnerHTML={{ __html: sanitizeHtml(doc.html_content ?? "") }}
          />
        </article>
      )}
    </PublicShell>
  );
}
