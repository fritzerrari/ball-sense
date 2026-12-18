// Folgeaufträge sicher im Hintergrund weiterlaufen lassen.
//
// Ein nicht abgewartetes fetch() kann abbrechen, sobald die Edge Function
// ihre Antwort gesendet hat. EdgeRuntime.waitUntil hält die Laufzeit am
// Leben, bis der Auftrag fertig ist. Fehler werden protokolliert statt
// verschluckt.

// deno-lint-ignore-file no-explicit-any

export function runInBackground(label: string, task: Promise<unknown>): void {
  const guarded = task.then(
    async (res) => {
      if (res instanceof Response && !res.ok) {
        const text = await res.text().catch(() => "");
        console.error(`[background:${label}] HTTP ${res.status} ${text.slice(0, 300)}`);
      }
    },
    (err) => console.error(`[background:${label}]`, err),
  );
  const runtime = (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }).EdgeRuntime;
  if (runtime && typeof runtime.waitUntil === "function") {
    runtime.waitUntil(guarded);
  }
}
