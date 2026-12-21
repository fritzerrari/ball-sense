import { RECOMMENDATION, toPreparationData } from "@/lib/preparation";

const escapeHtml = (value: unknown) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/**
 * Druckfassung eines Matchplans als eigenständiges HTML (zum Ausdrucken oder als PDF speichern).
 * Alle Texte stammen von der KI und werden maskiert.
 */
export function preparationPrintHtml(prep: { opponent_name: string; created_at: string; preparation_data: unknown }, clubName?: string | null): string {
  const data = toPreparationData(prep.preparation_data);
  const date = new Date(prep.created_at).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" });
  const section = (title: string, body: string) => (body ? `<h2>${escapeHtml(title)}</h2>${body}` : "");
  const list = (rows: string[]) => (rows.length ? `<ul>${rows.join("")}</ul>` : "");
  const row = (title?: string, text?: string, extra = "") =>
    `<li><strong>${escapeHtml(title)}</strong>${extra}${text ? `<br><span>${escapeHtml(text)}</span>` : ""}</li>`;

  let body = "";
  if (typeof data === "string") body = `<p>${escapeHtml(data)}</p>`;
  else if (data) {
    const priorities = [...(data.tactical_priorities ?? [])].sort((a, b) => (a.priority ?? 9) - (b.priority ?? 9));
    body = [
      data.recommended_formation
        ? `<p class="formation">Grundordnung: <strong>${escapeHtml(data.recommended_formation)}</strong></p>${data.formation_reasoning ? `<p>${escapeHtml(data.formation_reasoning)}</p>` : ""}`
        : "",
      section("Schwerpunkte", priorities.length ? `<ol>${priorities.map((p) => row(p.title, p.description)).join("")}</ol>` : ""),
      section(
        "Darauf achten",
        list(
          (data.opponent_warnings ?? []).map((w) =>
            row(w.title, w.description, w.severity === "high" ? " (wichtig)" : ""),
          ),
        ),
      ),
      section(
        "Aufstellung",
        list(
          (data.lineup_suggestions ?? []).map((l) =>
            row(l.player_name ?? l.title, l.reasoning ?? l.description, l.recommendation ? `: ${escapeHtml(RECOMMENDATION[l.recommendation] ?? l.recommendation)}` : ""),
          ),
        ),
      ),
      section("Standards", data.set_piece_plan ? `<p>${escapeHtml(data.set_piece_plan)}</p>` : ""),
      section("Eigene Risiken", list((data.own_risk_factors ?? []).map((r) => row(r.title, r.description)))),
      data.confidence_note ? `<p class="note">${escapeHtml(data.confidence_note)}</p>` : "",
    ].join("");
  }

  return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><title>Matchplan gegen ${escapeHtml(prep.opponent_name)}</title>
<style>
body{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;color:#111;max-width:720px;margin:32px auto;padding:0 24px;line-height:1.5;font-size:15px}
h1{font-size:28px;margin:0 0 4px}h2{font-size:18px;margin:24px 0 8px;border-bottom:1px solid #ccc;padding-bottom:4px}
.meta,.note{color:#555;font-size:13px}.formation{font-size:18px}ul,ol{padding-left:20px}li{margin:0 0 8px}li span{color:#333}
@media print{body{margin:0}}
</style></head><body>
<h1>Matchplan gegen ${escapeHtml(prep.opponent_name)}</h1>
<p class="meta">${clubName ? `${escapeHtml(clubName)}, ` : ""}erstellt am ${escapeHtml(date)} mit FieldIQ. Vorschlag der KI, vom Trainer zu prüfen.</p>
${body}
</body></html>`;
}

/** Öffnet die Druckfassung in einem neuen Fenster und startet den Druckdialog. */
export function printPreparation(prep: { opponent_name: string; created_at: string; preparation_data: unknown }, clubName?: string | null): boolean {
  const w = window.open("", "_blank");
  if (!w) return false;
  w.document.write(preparationPrintHtml(prep, clubName));
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 300);
  return true;
}
