import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isChunkLoadError, reloadOnceForChunkError } from "@/lib/chunk-reload";

interface Props {
  children: ReactNode;
  /** "page": ganze Seite ersetzen, "section": nur den betroffenen Bereich. */
  variant?: "page" | "section";
  /** Name des Bereichs für die Meldung, z. B. "Kamera-Abdeckung". */
  label?: string;
  /** Ändert sich einer dieser Werte (z. B. die Route), wird der Fehler zurückgesetzt. */
  resetKeys?: unknown[];
}

interface State {
  error: Error | null;
}


/**
 * Fängt Renderfehler ab, damit ein einzelnes kaputtes Widget nicht die
 * ganze Seite weiß macht. Abschnitte zeigen eine kompakte Meldung mit
 * "Erneut versuchen", die Seite selbst bietet Neu laden und den Weg zurück.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[ErrorBoundary${this.props.label ? `:${this.props.label}` : ""}]`, error, info.componentStack);
    // Nach einem neuen Deployment fehlen alte Code-Teile. Einmal neu laden holt die aktuelle Version.
    if (isChunkLoadError(error) && reloadOnceForChunkError()) {
      window.location.reload();
    }
  }

  componentDidUpdate(prev: Props) {
    if (!this.state.error) return;
    const a = prev.resetKeys ?? [];
    const b = this.props.resetKeys ?? [];
    if (a.length !== b.length || a.some((v, i) => !Object.is(v, b[i]))) {
      this.setState({ error: null });
    }
  }

  private reset = () => this.setState({ error: null });

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    if (this.props.variant === "section") {
      return (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden />
            <div>
              <p className="font-medium text-foreground">
                {this.props.label ? `„${this.props.label}“ konnte nicht angezeigt werden.` : "Dieser Bereich konnte nicht angezeigt werden."}
              </p>
              <p className="text-muted-foreground">Der Rest der Seite funktioniert weiter.</p>
            </div>
          </div>
          <Button size="sm" variant="outline" onClick={this.reset} className="min-h-11 shrink-0 gap-2 sm:min-h-9">
            <RefreshCw className="h-4 w-4" aria-hidden />
            Erneut versuchen
          </Button>
        </div>
      );
    }

    return (
      <div role="alert" className="flex min-h-[60vh] items-center justify-center px-6 py-16">
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10">
            <AlertTriangle className="h-6 w-6 text-destructive" aria-hidden />
          </div>
          <h1 className="font-display text-xl font-semibold text-foreground">Da ist etwas schiefgelaufen</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Diese Seite konnte nicht geladen werden. Deine Daten sind sicher. Lade die Seite neu oder geh zurück zur Übersicht.
          </p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Button onClick={() => window.location.reload()} className="min-h-11 gap-2">
              <RefreshCw className="h-4 w-4" aria-hidden />
              Neu laden
            </Button>
            <Button variant="outline" className="min-h-11" onClick={() => window.location.assign("/dashboard")}>
              Zur Übersicht
            </Button>
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
