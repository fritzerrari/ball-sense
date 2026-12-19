import type { ReactNode } from "react";
import { clubInitials } from "@/lib/club-initials";
import type { MatchResult } from "@/lib/match-result";
import { cn } from "@/lib/utils";

/** Vereinsfarben als Streifen (wie ein Schal). Ohne Vereinsfarben: ein Kreidestreifen. */
export function ClubStripe({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cn("flex h-1 w-full overflow-hidden", className)}>
      <span className="flex-1 bg-club" />
      <span className="flex-1 bg-club-2" />
    </span>
  );
}

/** Vereinswappen; ohne Logo das Kürzel auf einer Tafel mit Vereinsstreifen. */
export function ClubCrest({
  name,
  logoUrl,
  size = "md",
  opponent = false,
  className,
}: {
  name: string | null | undefined;
  logoUrl?: string | null;
  size?: "sm" | "md" | "lg";
  /** Gegner bekommen keinen Streifen in den eigenen Vereinsfarben. */
  opponent?: boolean;
  className?: string;
}) {
  const box = size === "sm" ? "h-8 w-8 text-sm" : size === "lg" ? "h-14 w-14 text-2xl" : "h-10 w-10 text-base";
  if (logoUrl) {
    return <img src={logoUrl} alt={name ?? "Vereinslogo"} className={cn(box, "shrink-0 rounded-md object-cover", className)} />;
  }
  return (
    <span
      role="img"
      aria-label={name ?? "Verein"}
      className={cn(box, "relative flex shrink-0 flex-col overflow-hidden rounded-md bg-raised font-display font-bold text-foreground", className)}
    >
      <span className="flex flex-1 items-center justify-center leading-none">{clubInitials(name)}</span>
      {opponent ? <span aria-hidden="true" className="h-[3px] w-full bg-foreground/15" /> : <ClubStripe className="h-[3px]" />}
    </span>
  );
}

/** Kreidelinien eines Spielfelds als ruhiger Hintergrund für Tafeln. */
export function PitchLines({ variant = "centre", className }: { variant?: "centre" | "box"; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 120 80"
      preserveAspectRatio="xMidYMid slice"
      className={cn("pointer-events-none absolute inset-0 h-full w-full text-foreground/[0.09]", className)}
      fill="none"
      stroke="currentColor"
      strokeWidth="0.6"
    >
      {variant === "centre" ? (
        <>
          <line x1="78" y1="-2" x2="78" y2="82" />
          <circle cx="78" cy="40" r="15" />
          <circle cx="78" cy="40" r="0.9" fill="currentColor" />
          <rect x="104" y="18" width="20" height="44" />
          <rect x="114" y="29" width="10" height="22" />
        </>
      ) : (
        <>
          <rect x="-4" y="16" width="30" height="48" />
          <rect x="-4" y="28" width="12" height="24" />
          <path d="M26 32 A 11 11 0 0 1 26 48" />
          <circle cx="17" cy="40" r="0.9" fill="currentColor" />
        </>
      )}
    </svg>
  );
}

const RESULT_LABEL: Record<MatchResult, string> = { S: "Sieg", U: "Unentschieden", N: "Niederlage" };

/** S/U/N wie in der Formtabelle. */
export function ResultMark({ result, className }: { result: MatchResult; className?: string }) {
  return (
    <span
      title={RESULT_LABEL[result]}
      aria-label={RESULT_LABEL[result]}
      className={cn(
        "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[3px] font-display text-sm font-bold leading-none",
        result === "S" && "bg-win text-background",
        result === "U" && "bg-muted text-foreground",
        result === "N" && "bg-red-card text-background",
        className,
      )}
    >
      {result}
    </span>
  );
}

/** Gelbe/Rote Karte als Dringlichkeit: Rot = sofort angehen, Gelb = bald angehen. */
export function CardMarker({ level, className }: { level: "red" | "yellow"; className?: string }) {
  return (
    <span
      aria-label={level === "red" ? "Sofort angehen" : "Bald angehen"}
      role="img"
      className={cn(
        "inline-block h-4 w-3 shrink-0 rounded-[2px] rotate-[-6deg]",
        level === "red" ? "bg-red-card" : "bg-yellow-card",
        className,
      )}
    />
  );
}

const CONFIDENCE_LABEL: Record<string, { text: string; dots: number }> = {
  high: { text: "Sicherheit hoch", dots: 3 },
  medium: { text: "Sicherheit mittel", dots: 2 },
  estimated: { text: "geschätzt", dots: 1 },
  low: { text: "Sicherheit niedrig", dots: 1 },
};

/** Wie sicher eine KI-Aussage ist – jede Aussage zeigt das offen. */
export function ConfidenceTag({ confidence, className }: { confidence: string | null | undefined; className?: string }) {
  const info = CONFIDENCE_LABEL[String(confidence ?? "")];
  if (!info) return null;
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs text-muted-foreground", className)}>
      <span aria-hidden="true" className="flex gap-0.5">
        {[0, 1, 2].map((i) => (
          <span key={i} className={cn("h-1.5 w-1.5 rounded-full", i < info.dots ? "bg-foreground/70" : "bg-foreground/20")} />
        ))}
      </span>
      {info.text}
    </span>
  );
}

/** Abschnittsüberschrift in Tafel-Schrift, ohne Großbuchstaben-Etikett. */
export function BoardHeading({ children, action, as: Tag = "h2", id }: { children: ReactNode; action?: ReactNode; as?: "h2" | "h3"; id?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <Tag id={id} className="font-display text-xl font-semibold leading-tight text-foreground">{children}</Tag>
      {action}
    </div>
  );
}

/**
 * Rückennummer wie auf dem Trikotrücken, oben der Kragen in Vereinsfarben.
 * Rein optisch: die Nummer steht für Screenreader im Text daneben.
 */
export function ShirtNumber({
  number,
  size = "md",
  muted = false,
  className,
}: {
  number: number | null | undefined;
  size?: "md" | "lg";
  muted?: boolean;
  className?: string;
}) {
  const box = size === "lg" ? "h-[4.5rem] w-16 text-[2.5rem]" : "h-12 w-11 text-[1.625rem]";
  return (
    <span
      aria-hidden="true"
      className={cn(
        box,
        "relative flex shrink-0 items-center justify-center overflow-hidden rounded-[4px] bg-ink font-display font-bold tabular-nums leading-none text-chalk ring-1 ring-inset ring-chalk/15",
        muted && "opacity-55",
        className,
      )}
    >
      <ClubStripe className="absolute inset-x-0 top-0 h-[3px]" />
      {/* Kragennaht: bleibt sichtbar, auch wenn die Vereinsfarbe so dunkel ist wie das Trikot. */}
      <span className="absolute inset-x-0 top-[3px] h-px bg-chalk/30" />
      <span className="translate-y-[2px]">{typeof number === "number" ? number : "–"}</span>
    </span>
  );
}
