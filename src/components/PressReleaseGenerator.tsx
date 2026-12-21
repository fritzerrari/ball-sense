// PressReleaseGenerator.tsx
// Pressetexte (Vor- und Spielbericht) erstellen, bearbeiten und teilen.
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { openWhatsAppShare } from "@/lib/share-whatsapp";
import { ReportBlock } from "@/components/report/ReportBlock";
// KI- und Nutzer-HTML immer bereinigen, bevor es gerendert wird (Schutz vor XSS).
import { sanitizeHtml } from "@/lib/legal";
import { escapeHtml, isSuggestedQuote, publishableQuotes } from "@/lib/press";

type Tone = "neutral" | "enthusiastic" | "analytical";
type Length = "short" | "medium" | "long";
type Kind = "pre_match" | "post_match";

interface PressQuote {
  author: string;
  text: string;
  suggested?: boolean;
}

interface PressRelease {
  id: string;
  match_id: string;
  kind: Kind;
  language: string;
  headline: string;
  lead: string;
  body_html: string;
  quotes: PressQuote[] | null;
  tone: Tone;
  length: Length;
  status: "draft" | "approved" | "published";
  manually_edited: boolean;
  generated_at: string;
}

interface Props {
  matchId: string;
  /** Spiel ist beendet: dann gibt es den Spielbericht. */
  finished: boolean;
  homeTeam?: string;
  awayTeam?: string;
}

const TONES: { value: Tone; label: string }[] = [
  { value: "neutral", label: "Sachlich" },
  { value: "enthusiastic", label: "Begeistert" },
  { value: "analytical", label: "Analytisch" },
];

const LENGTHS: { value: Length; label: string; words: string }[] = [
  { value: "short", label: "Kurz", words: "etwa 300 Wörter" },
  { value: "medium", label: "Mittel", words: "etwa 600 Wörter" },
  { value: "long", label: "Lang", words: "etwa 1.200 Wörter" },
];

const chip = (active: boolean) =>
  `min-h-11 rounded-md border px-4 text-[15px] transition-colors ${
    active ? "border-foreground bg-foreground text-background" : "border-border bg-card text-foreground hover:bg-muted"
  }`;

export default function PressReleaseGenerator({ matchId, finished, homeTeam, awayTeam }: Props) {
  const qc = useQueryClient();
  const [activeKind, setActiveKind] = useState<Kind>(finished ? "post_match" : "pre_match");
  const [tone, setTone] = useState<Tone>("neutral");
  const [length, setLength] = useState<Length>("medium");
  const [quote1, setQuote1] = useState({ author: "Trainer", text: "" });
  const [quote2, setQuote2] = useState({ author: "", text: "" });
  const [generating, setGenerating] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editFields, setEditFields] = useState<Partial<PressRelease>>({});

  const { data: releases, isLoading } = useQuery({
    queryKey: ["press_releases", matchId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("press_releases")
        .select("*")
        .eq("match_id", matchId)
        .order("generated_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as PressRelease[];
    },
  });

  async function handleGenerate() {
    setGenerating(true);
    try {
      const quotes = [quote1, quote2].filter((q) => q.text.trim().length > 5);
      const { data, error } = await supabase.functions.invoke("generate-press-release", {
        body: { match_id: matchId, kind: activeKind, tone, length, quotes, language: "de" },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(activeKind === "pre_match" ? "Vorbericht erstellt" : "Spielbericht erstellt");
      setQuote1({ author: "Trainer", text: "" });
      setQuote2({ author: "", text: "" });
      qc.invalidateQueries({ queryKey: ["press_releases", matchId] });
    } catch (e) {
      toast.error("Der Text konnte nicht erstellt werden.", { description: e instanceof Error ? e.message : undefined });
    } finally {
      setGenerating(false);
    }
  }

  async function handleSaveEdit(release: PressRelease) {
    const { error } = await supabase
      .from("press_releases")
      .update({
        headline: editFields.headline ?? release.headline,
        lead: editFields.lead ?? release.lead,
        body_html: editFields.body_html ?? release.body_html,
        manually_edited: true,
      })
      .eq("id", release.id);
    if (error) {
      toast.error("Speichern hat nicht geklappt.", { description: error.message });
      return;
    }
    toast.success("Änderungen gespeichert");
    setEditId(null);
    setEditFields({});
    qc.invalidateQueries({ queryKey: ["press_releases", matchId] });
  }

  async function handleDelete(id: string) {
    if (!confirm("Diesen Pressetext wirklich löschen?")) return;
    const { error } = await supabase.from("press_releases").delete().eq("id", id);
    if (error) {
      toast.error("Löschen hat nicht geklappt.", { description: error.message });
      return;
    }
    toast.success("Pressetext gelöscht");
    qc.invalidateQueries({ queryKey: ["press_releases", matchId] });
  }

  function buildPlainText(r: PressRelease): string {
    // DOMParser erzeugt ein inertes Dokument: nichts wird geladen oder ausgeführt.
    const doc = new DOMParser().parseFromString(
      sanitizeHtml(
        (r.body_html ?? "")
          .replace(/<\/(p|h[1-6]|li|ul|ol)>/gi, "$&\n\n")
          .replace(/<br\s*\/?>/gi, "\n")
          .replace(/<li[^>]*>/gi, "$&• "),
      ),
      "text/html",
    );
    const body = (doc.body.textContent ?? "").replace(/\n{3,}/g, "\n\n").trim();
    const quotesText = publishableQuotes(r.quotes)
      .map((q) => `„${q.text}“ (${q.author})`)
      .join("\n\n");
    return [r.headline, "", r.lead, "", body, quotesText && "\n" + quotesText].filter(Boolean).join("\n");
  }

  async function copyToClipboard(r: PressRelease) {
    try {
      await navigator.clipboard.writeText(buildPlainText(r));
      toast.success("Text kopiert");
    } catch {
      toast.error("Kopieren hat nicht geklappt. Markiere den Text und kopiere ihn von Hand.");
    }
  }

  function shareWhatsApp(r: PressRelease) {
    openWhatsAppShare(`*${r.headline}*\n\n${buildPlainText(r)}`);
  }

  function shareMail(r: PressRelease) {
    const subject = encodeURIComponent(r.headline);
    const body = encodeURIComponent(buildPlainText(r));
    window.location.href = `mailto:?subject=${subject}&body=${body}`;
  }

  function downloadHtml(r: PressRelease) {
    const teams = [homeTeam, awayTeam].filter(Boolean).map(escapeHtml).join(" gegen ");
    const quotes = publishableQuotes(r.quotes)
      .map((q) => `<blockquote>„${escapeHtml(q.text)}“ <strong>${escapeHtml(q.author)}</strong></blockquote>`)
      .join("");
    const html = `<!DOCTYPE html><html lang="de"><head><meta charset="UTF-8"><title>${escapeHtml(r.headline)}</title>
<style>
  body{font-family:Georgia,serif;max-width:680px;margin:40px auto;padding:24px;color:#1a1a1a;line-height:1.6}
  h1{font-size:28px;margin:0 0 8px;font-weight:700}
  .lead{font-size:18px;font-weight:600;color:#333;margin:0 0 24px}
  .meta{color:#666;font-size:13px;margin-bottom:24px;border-bottom:1px solid #ddd;padding-bottom:12px}
  blockquote{border-left:3px solid #888;padding:8px 16px;margin:16px 0;color:#555;font-style:italic}
  h3{margin-top:24px;font-size:18px}
</style></head><body>
<div class="meta">${r.kind === "pre_match" ? "Vorbericht" : "Spielbericht"}${teams ? `, ${teams}` : ""}</div>
<h1>${escapeHtml(r.headline)}</h1>
<p class="lead">${escapeHtml(r.lead)}</p>
${sanitizeHtml(r.body_html ?? "")}
${quotes}
</body></html>`;
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pressetext_${r.kind === "pre_match" ? "vorbericht" : "spielbericht"}_${matchId.slice(0, 8)}.html`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-8">
      <ReportBlock title="Pressetext" note="Für Vereinsseite, Zeitung oder WhatsApp. Die KI schreibt nur aus euren Einträgen zu diesem Spiel.">
        <div className="space-y-5 rounded-md border border-border bg-card p-4">
          <fieldset className="space-y-2">
            <legend className="text-sm text-muted-foreground">Art</legend>
            <div className="flex flex-wrap gap-2">
              <button type="button" aria-pressed={activeKind === "post_match"} disabled={!finished} onClick={() => setActiveKind("post_match")} className={`${chip(activeKind === "post_match")} disabled:cursor-not-allowed disabled:opacity-50`}>
                Spielbericht
              </button>
              <button type="button" aria-pressed={activeKind === "pre_match"} onClick={() => setActiveKind("pre_match")} className={chip(activeKind === "pre_match")}>
                Vorbericht
              </button>
            </div>
            {!finished && <p className="text-sm text-muted-foreground">Den Spielbericht gibt es, sobald das Spiel beendet ist.</p>}
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="text-sm text-muted-foreground">Ton</legend>
            <div className="flex flex-wrap gap-2">
              {TONES.map((t) => (
                <button key={t.value} type="button" aria-pressed={tone === t.value} onClick={() => setTone(t.value)} className={chip(tone === t.value)}>
                  {t.label}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="text-sm text-muted-foreground">Länge</legend>
            <div className="flex flex-wrap gap-2">
              {LENGTHS.map((l) => (
                <button key={l.value} type="button" aria-pressed={length === l.value} onClick={() => setLength(l.value)} className={chip(length === l.value)} title={l.words}>
                  {l.label}
                </button>
              ))}
            </div>
            <p className="text-sm text-muted-foreground">{LENGTHS.find((l) => l.value === length)?.words}</p>
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="text-sm text-muted-foreground">Zitate (freiwillig)</legend>
            {[
              { q: quote1, set: setQuote1, n: 1, placeholder: "Was sagt der Trainer zum Spiel?" },
              { q: quote2, set: setQuote2, n: 2, placeholder: "Zweites Zitat, zum Beispiel vom sportlichen Leiter" },
            ].map(({ q, set, n, placeholder }) => (
              <div key={n} className="space-y-2">
                <Label htmlFor={`press-quote-author-${n}`} className="sr-only">
                  Wer spricht (Zitat {n})
                </Label>
                <Input id={`press-quote-author-${n}`} value={q.author} onChange={(e) => set({ ...q, author: e.target.value })} placeholder={n === 1 ? "Trainer" : "Name oder Rolle"} className="h-12 text-base" />
                <Label htmlFor={`press-quote-text-${n}`} className="sr-only">
                  Zitat {n}
                </Label>
                <Textarea id={`press-quote-text-${n}`} value={q.text} onChange={(e) => set({ ...q, text: e.target.value })} placeholder={placeholder} rows={2} className="text-base" />
              </div>
            ))}
            <p className="text-sm text-muted-foreground">Ohne eigene Zitate macht die KI höchstens Vorschläge. Die stehen getrennt unter dem Text und gehen nicht mit, wenn du teilst oder kopierst.</p>
          </fieldset>

          <Button onClick={handleGenerate} disabled={generating || (activeKind === "post_match" && !finished)} className="h-12 w-full gap-2 text-base">
            {generating && <Loader2 className="h-4 w-4 animate-spin" />}
            {activeKind === "pre_match" ? "Vorbericht schreiben" : "Spielbericht schreiben"}
          </Button>
        </div>
      </ReportBlock>

      <ReportBlock title="Deine Pressetexte">
        {isLoading && <p className="text-[15px] text-muted-foreground">Wird geladen …</p>}
        {!isLoading && (releases?.length ?? 0) === 0 && <p className="text-[15px] text-muted-foreground">Noch keine Pressetexte zu diesem Spiel.</p>}

        {releases?.map((r) => {
          const isEditing = editId === r.id;
          const own = publishableQuotes(r.quotes);
          const suggested = (r.quotes ?? []).filter((q) => q && q.text && isSuggestedQuote(q));
          return (
            <article key={r.id} className="rounded-md border border-border bg-card p-4">
              <p className="text-sm text-muted-foreground">
                {r.kind === "pre_match" ? "Vorbericht" : "Spielbericht"}, {new Date(r.generated_at).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" })}
                {r.manually_edited ? ", von dir bearbeitet" : ""}
              </p>

              {isEditing ? (
                <div className="mt-3 space-y-3">
                  <Label htmlFor={`press-edit-headline-${r.id}`}>Überschrift</Label>
                  <Input id={`press-edit-headline-${r.id}`} value={editFields.headline ?? r.headline} onChange={(e) => setEditFields({ ...editFields, headline: e.target.value })} className="h-12 text-base font-semibold" />
                  <Label htmlFor={`press-edit-lead-${r.id}`}>Einleitung</Label>
                  <Textarea id={`press-edit-lead-${r.id}`} value={editFields.lead ?? r.lead} onChange={(e) => setEditFields({ ...editFields, lead: e.target.value })} rows={3} className="text-base" />
                  <Label htmlFor={`press-edit-body-${r.id}`}>Text (HTML)</Label>
                  <Textarea id={`press-edit-body-${r.id}`} value={editFields.body_html ?? r.body_html} onChange={(e) => setEditFields({ ...editFields, body_html: e.target.value })} rows={12} className="font-mono text-sm" />
                </div>
              ) : (
                <div className="mt-2 space-y-3">
                  <h4 className="font-display text-2xl font-semibold leading-tight">{r.headline}</h4>
                  <p className="text-[15px] font-medium">{r.lead}</p>
                  <div className="prose prose-sm max-w-none dark:prose-invert" dangerouslySetInnerHTML={{ __html: sanitizeHtml(r.body_html ?? "") }} />
                  {own.length > 0 && (
                    <div className="space-y-2 border-l-2 border-foreground/40 pl-3">
                      {own.map((q, i) => (
                        <p key={i} className="text-[15px]">
                          „{q.text}“ <span className="text-muted-foreground">({q.author})</span>
                        </p>
                      ))}
                    </div>
                  )}
                  {suggested.length > 0 && (
                    <div className="rounded-md border border-dashed border-border p-3">
                      <p className="text-sm font-medium">Zitatvorschläge der KI</p>
                      <p className="text-sm text-muted-foreground">Nur verwenden, wenn die genannte Person das so sagen möchte. Gehen beim Teilen nicht mit.</p>
                      {suggested.map((q, i) => (
                        <p key={i} className="mt-2 text-[15px] text-muted-foreground">
                          „{q.text}“ ({q.author})
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-3">
                {isEditing ? (
                  <>
                    <Button className="h-11" onClick={() => handleSaveEdit(r)}>
                      Speichern
                    </Button>
                    <Button variant="outline" className="h-11" onClick={() => { setEditId(null); setEditFields({}); }}>
                      Abbrechen
                    </Button>
                  </>
                ) : (
                  <>
                    <Button variant="outline" className="h-11" onClick={() => copyToClipboard(r)}>
                      Kopieren
                    </Button>
                    <Button variant="outline" className="h-11" onClick={() => shareWhatsApp(r)}>
                      WhatsApp
                    </Button>
                    <Button variant="outline" className="h-11" onClick={() => shareMail(r)}>
                      E-Mail
                    </Button>
                    <Button variant="outline" className="h-11" onClick={() => downloadHtml(r)}>
                      Als Datei
                    </Button>
                    <Button variant="outline" className="h-11" onClick={() => { setEditId(r.id); setEditFields({}); }}>
                      Bearbeiten
                    </Button>
                    <Button variant="ghost" className="h-11 text-red-card hover:text-red-card" onClick={() => handleDelete(r.id)}>
                      Löschen
                    </Button>
                  </>
                )}
              </div>
            </article>
          );
        })}
      </ReportBlock>
    </div>
  );
}
