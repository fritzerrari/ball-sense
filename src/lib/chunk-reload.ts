// Erkennt Ladefehler von Code-Teilen nach einem neuen Deployment und erlaubt einen einmaligen Reload.

const CHUNK_ERROR_RE = /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError|Loading chunk [\w-]+ failed/i;
const CHUNK_RELOAD_KEY = "fieldiq_chunk_reload_at";

export function isChunkLoadError(error: unknown): boolean {
  const message = error instanceof Error ? `${error.name} ${error.message}` : String(error ?? "");
  return CHUNK_ERROR_RE.test(message);
}

/** Erlaubt höchstens einen automatischen Reload pro Minute, damit keine Schleife entsteht. */
export function reloadOnceForChunkError(now = Date.now(), storage: Pick<Storage, "getItem" | "setItem"> | null = safeSessionStorage()): boolean {
  if (!storage) return false;
  const last = Number(storage.getItem(CHUNK_RELOAD_KEY) ?? 0);
  if (Number.isFinite(last) && now - last < 60_000) return false;
  storage.setItem(CHUNK_RELOAD_KEY, String(now));
  return true;
}

function safeSessionStorage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.sessionStorage : null;
  } catch {
    return null;
  }
}
