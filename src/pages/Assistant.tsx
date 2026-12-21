import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import { ArrowLeft, ArrowUp, Loader2 } from "lucide-react";
import AppLayout from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

type Msg = { role: "user" | "assistant"; content: string };

const CHAT_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/ai-assistant`;

const STARTERS = [
  { label: "Letztes Spiel einordnen", message: "Ordne unser letztes Spiel ein: Was lief gut, was sollten wir verbessern?" },
  { label: "Trainingswoche planen", message: "Plane drei Trainingseinheiten für diese Woche, abgeleitet aus unseren letzten Spielen." },
  { label: "Aufstellung besprechen", message: "Welche Aufstellung würdest du für das nächste Spiel vorschlagen, und warum?" },
  { label: "Nachbericht schreiben", message: "Schreib einen kurzen Spielbericht zum letzten Spiel für die Vereinsseite." },
];

/** Liest den Antwort-Stream (Server-Sent Events im OpenAI-Format) und meldet jedes Textstück. */
async function readStream(body: ReadableStream<Uint8Array>, onText: (chunk: string) => void) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const handleLine = (raw: string) => {
    const line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
    if (!line.startsWith("data: ")) return false;
    const payload = line.slice(6).trim();
    if (payload === "[DONE]") return true;
    try {
      const content = JSON.parse(payload).choices?.[0]?.delta?.content;
      if (typeof content === "string" && content) onText(content);
    } catch {
      /* unvollständige Zeile: ignorieren */
    }
    return false;
  };
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let index: number;
    while ((index = buffer.indexOf("\n")) !== -1) {
      const line = buffer.slice(0, index);
      buffer = buffer.slice(index + 1);
      if (handleLine(line)) return;
    }
  }
  if (buffer) handleLine(buffer);
}

/** Co-Trainer (Labs): Fragen an die KI. Sie kennt Kader, die letzten zehn Spiele und die eingetragenen Ereignisse. */
export default function AssistantPage() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputId = useId();

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  const send = async (text: string) => {
    const question = text.trim();
    if (!question || busy) return;
    const history: Msg[] = [...messages, { role: "user", content: question }];
    setMessages(history);
    setInput("");
    setBusy(true);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        toast.error("Sitzung abgelaufen. Bitte neu anmelden.");
        return;
      }
      const resp = await fetch(CHAT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ messages: history, includeContext: true }),
      });
      if (!resp.ok || !resp.body) {
        const err = await resp.json().catch(() => null);
        toast.error(err?.error || "Der Co-Trainer antwortet gerade nicht. Bitte erneut versuchen.");
        return;
      }
      let answer = "";
      await readStream(resp.body, (chunk) => {
        answer += chunk;
        setMessages([...history, { role: "assistant", content: answer }]);
      });
      if (!answer) toast.error("Keine Antwort erhalten. Bitte erneut versuchen.");
    } catch {
      toast.error("Keine Verbindung zum Co-Trainer. Bitte erneut versuchen.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppLayout>
      <div className="mx-auto flex max-w-3xl flex-col">
        <Link to="/labs" className="-ml-1 inline-flex min-h-11 items-center gap-1.5 self-start px-1 text-sm font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Labs
        </Link>

        <header className="mt-2 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-4xl font-bold leading-none">Co-Trainer</h1>
            <p className="mt-2 max-w-prose text-[15px] text-muted-foreground">
              Frag die KI zu euren Spielen, zum Training oder lass dir einen Bericht schreiben. Sie kennt euren Kader, die letzten zehn Spiele und die eingetragenen Ereignisse.
            </p>
          </div>
          {messages.length > 0 && (
            <Button variant="ghost" className="h-11" onClick={() => setMessages([])} disabled={busy}>
              Neues Gespräch
            </Button>
          )}
        </header>

        <div className="mt-6 space-y-4" aria-live="polite">
          {messages.length === 0 ? (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">Zum Beispiel</p>
              <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
                {STARTERS.map((s) => (
                  <li key={s.label}>
                    <button type="button" onClick={() => void send(s.message)} className="flex min-h-14 w-full flex-col items-start px-4 py-3 text-left hover:bg-raised">
                      <span className="font-medium">{s.label}</span>
                      <span className="text-sm text-muted-foreground">{s.message}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            messages.map((m, i) =>
              m.role === "user" ? (
                <div key={i} className="flex justify-end">
                  <p className="max-w-[85%] whitespace-pre-wrap rounded-md bg-raised px-4 py-2.5 text-[15px]">{m.content}</p>
                </div>
              ) : (
                <div key={i} className="prose max-w-none text-[15px] prose-headings:font-display prose-headings:font-semibold prose-p:leading-relaxed">
                  <ReactMarkdown>{m.content}</ReactMarkdown>
                </div>
              ),
            )
          )}
          {busy && messages[messages.length - 1]?.role === "user" && (
            <p className="inline-flex items-center gap-2 text-sm text-muted-foreground" role="status">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Der Co-Trainer schreibt …
            </p>
          )}
          <div ref={endRef} />
        </div>

        <form
          className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] mt-6 bg-background pb-1 pt-2 md:bottom-0 md:pb-4"
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
        >
          <label htmlFor={inputId} className="sr-only">
            Frage an den Co-Trainer
          </label>
          <div className="flex items-end gap-2 rounded-md border border-border bg-card p-2 shadow-sm">
            <textarea
              id={inputId}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send(input);
                }
              }}
              rows={1}
              placeholder="Frage stellen …"
              className="max-h-40 min-h-11 flex-1 resize-none bg-transparent px-2 py-2.5 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-none"
            />
            <Button type="submit" size="icon" className="h-11 w-11 shrink-0" disabled={busy || !input.trim()} aria-label="Frage senden">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ArrowUp className="h-5 w-5" aria-hidden="true" />}
            </Button>
          </div>
          <p className="mt-1.5 px-1 text-sm text-muted-foreground">
            Antworten der KI können falsch sein. Zahlen im Spielbericht nachprüfen.
          </p>
        </form>
      </div>
    </AppLayout>
  );
}
