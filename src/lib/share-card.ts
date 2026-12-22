/** Ergebniskarte als Bild für den Mannschafts-Chat: entsteht auf dem Gerät, nichts wird hochgeladen. */
export interface GoalEvent {
  event_type: string;
  team: string;
  minute: number;
  player_name: string | null;
}

export interface ShareCardData {
  clubName: string;
  opponent: string;
  homeScore: number;
  awayScore: number;
  dateLabel: string;
  scorers: string[];
  clubColors: [string, string];
}

/** Eigene Torschützen, nur mit Vornamen (Jugendschutz): „Ben 12', 54'“. */
export function scorerLines(events: GoalEvent[]): string[] {
  const minutes = new Map<string, number[]>();
  for (const e of [...events].sort((a, b) => a.minute - b.minute)) {
    const first = e.event_type === "goal" && e.team === "home" ? e.player_name?.trim().split(/\s+/)[0] : undefined;
    if (!first) continue;
    // Zwei Kinder mit gleichem Vornamen dürfen nicht zu einem Schützen verschmelzen.
    const key = e.player_name!.trim();
    minutes.set(key, [...(minutes.get(key) ?? []), e.minute]);
  }
  return [...minutes].map(([name, list]) => `${name.split(/\s+/)[0]} ${list.map((m) => `${m}'`).join(", ")}`);
}

export function resultHeadline(home: number, away: number): string {
  return home > away ? "Sieg!" : home < away ? "Endstand" : "Unentschieden";
}

const W = 1080;
const H = 1350;
const DISPLAY = '"Barlow Condensed", "Arial Narrow", sans-serif';

/** Schrift so weit verkleinern, bis der Text in die Breite passt. */
function fitText(ctx: CanvasRenderingContext2D, text: string, y: number, size: number, maxWidth: number) {
  let px = size;
  do {
    ctx.font = `700 ${px}px ${DISPLAY}`;
    px -= 4;
  } while (ctx.measureText(text).width > maxWidth && px > 28);
  ctx.fillText(text, W / 2, y, maxWidth);
}

export async function drawShareCard(data: ShareCardData): Promise<Blob> {
  await document.fonts?.load(`700 100px ${DISPLAY}`).catch(() => undefined);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Bild konnte nicht erzeugt werden");

  ctx.fillStyle = "#0a1f19";
  ctx.fillRect(0, 0, W, H);
  // Gemähter Rasen und Flutlicht, wie auf der Anzeigetafel in der App.
  ctx.fillStyle = "rgba(242,244,236,0.028)";
  for (let x = 0; x < W; x += 216) ctx.fillRect(x, 0, 108, H);
  const light = ctx.createRadialGradient(W / 2, -120, 60, W / 2, -120, 900);
  light.addColorStop(0, "rgba(214,255,232,0.22)");
  light.addColorStop(1, "rgba(214,255,232,0)");
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(242,244,236,0.12)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(W / 2, 690, 250, 0, Math.PI * 2);
  ctx.moveTo(0, 690);
  ctx.lineTo(W, 690);
  ctx.stroke();

  ctx.fillStyle = data.clubColors[0];
  ctx.fillRect(0, 0, W / 2, 20);
  ctx.fillStyle = data.clubColors[1];
  ctx.fillRect(W / 2, 0, W / 2, 20);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#f2f4ec";
  fitText(ctx, resultHeadline(data.homeScore, data.awayScore), 170, 150, 920);
  ctx.fillStyle = "#a9bfb3";
  fitText(ctx, data.dateLabel, 270, 46, 920);

  ctx.fillStyle = "#f2f4ec";
  fitText(ctx, data.clubName, 420, 80, 960);
  ctx.fillStyle = "#061510";
  for (const x of [140, 580]) {
    ctx.beginPath();
    ctx.roundRect?.(x, 510, 360, 360, 36);
    ctx.fill();
  }
  ctx.fillStyle = "#f2f4ec";
  ctx.font = `700 300px ${DISPLAY}`;
  ctx.fillText(String(data.homeScore), 320, 705);
  ctx.fillText(String(data.awayScore), 760, 705);
  fitText(ctx, data.opponent, 960, 80, 960);

  ctx.fillStyle = "#ff8a4c";
  data.scorers.slice(0, 5).forEach((line, i) => fitText(ctx, line, 1060 + i * 46, 44, 920));
  ctx.fillStyle = "#6f8b7e";
  fitText(ctx, "FieldIQ", 1310, 34, 300);

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Bild konnte nicht erzeugt werden"))), "image/png"),
  );
}
