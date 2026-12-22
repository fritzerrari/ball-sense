import AppLayout from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { useState, useEffect, useRef, useCallback, useId } from "react";
import { ArrowLeft, Check, Loader2, Search, Upload } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useFields } from "@/hooks/use-fields";
import { useAuth } from "@/components/AuthProvider";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Progress } from "@/components/ui/progress";
import { captureFramesFromFile, type FrameCaptureResult } from "@/lib/frame-capture";
import MatchRecordingChoice from "@/components/MatchRecordingChoice";
import CameraCodeShare from "@/components/CameraCodeShare";
import { LineupEditor } from "@/components/lineup/LineupEditor";
import { localDateString } from "@/lib/dates";

type Step = "info" | "squad" | "choice" | "code" | "upload" | "processing";

export default function NewMatch() {
  const navigate = useNavigate();
  const { clubId } = useAuth();
  const { data: fields } = useFields();

  const [step, setStep] = useState<Step>("info");

  // Step 1: Match info
  const [date, setDate] = useState(localDateString());
  const [kickoff, setKickoff] = useState("");
  const [fieldId, setFieldId] = useState("");
  const [awayName, setAwayName] = useState("");
  const [teamIdentity, setTeamIdentity] = useState<string>("");
  const [homeJerseyColor, setHomeJerseyColor] = useState<string>("#22c55e");
  const [awayJerseyColor, setAwayJerseyColor] = useState<string>("#ef4444");

  const [creating, setCreating] = useState(false);
  const [matchId, setMatchId] = useState<string | null>(null);

  // Football-API opponent suggestion
  const [oppSuggesting, setOppSuggesting] = useState(false);
  const [oppSuggestions, setOppSuggestions] = useState<any[]>([]);
  const [selectedOpp, setSelectedOpp] = useState<{ id: number; name: string; logo: string; form?: any } | null>(null);

  // 🆕 Club-Teams library
  const [clubTeams, setClubTeams] = useState<any[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState<string>("");
  const [nextFixture, setNextFixture] = useState<any | null>(null);

  useEffect(() => {
    if (!clubId) return;
    supabase
      .from("club_teams")
      .select("id, name, age_group, league, is_default")
      .eq("club_id", clubId)
      .eq("active", true)
      .order("is_default", { ascending: false })
      .order("name")
      .then(({ data }) => {
        const list = data ?? [];
        setClubTeams(list);
        const def = list.find((t: any) => t.is_default) || list[0];
        if (def && !selectedTeamId) setSelectedTeamId(def.id);
      });
  }, [clubId]);

  useEffect(() => {
    if (!selectedTeamId) { setNextFixture(null); return; }
    supabase
      .from("team_fixtures")
      .select("*")
      .eq("team_id", selectedTeamId)
      .eq("status", "scheduled")
      .gte("match_date", localDateString())
      .order("match_date", { ascending: true })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        setNextFixture(data);
        if (data) {
          setDate(data.match_date);
          const time = (data as { kickoff_time?: string | null }).kickoff_time;
          if (time) setKickoff(time.slice(0, 5));
          const opp = data.is_home ? data.away_team_name : data.home_team_name;
          if (opp && !awayName) setAwayName(opp);
        }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTeamId]);


  const searchOpponent = useCallback(async () => {
    if (!awayName || awayName.length < 3) return;
    setOppSuggesting(true);
    try {
      const { data, error } = await supabase.functions.invoke("api-football", {
        body: { action: "search_team", query: awayName, country: "Germany", club_id: clubId },
      });
      if (error) throw error;
      setOppSuggestions((data?.teams ?? []).slice(0, 5));
    } catch {
      setOppSuggestions([]);
    } finally {
      setOppSuggesting(false);
    }
  }, [awayName, clubId]);

  const pickOpponent = (t: any) => {
    setSelectedOpp({ id: t.team?.id, name: t.team?.name, logo: t.team?.logo });
    setAwayName(t.team?.name ?? awayName);
    setOppSuggestions([]);
  };

  // Upload state
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [statusText, setStatusText] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (fields?.length && !fieldId) setFieldId(fields[0].id);
  }, [fields, fieldId]);

  const handleCreateMatch = async () => {
    if (!fieldId || !clubId) {
      toast.error("Bitte wähle einen Platz");
      return;
    }
    setCreating(true);
    try {
      const { data: newMatch, error } = await supabase
        .from("matches")
        .insert({
          date,
          kickoff: kickoff || null,
          field_id: fieldId,
          away_club_name: awayName || null,
          home_club_id: clubId,
          match_type: "match",
          status: "setup",
          // Keine pauschale Einwilligungs-Bestätigung mehr ohne Nachfrage: Einwilligung gilt je Spieler im Kader.
          team_identity: teamIdentity || null,
          home_jersey_color: homeJerseyColor || null,
          away_jersey_color: awayJerseyColor || null,
          opponent_logo_url: selectedOpp?.logo ?? null,
          opponent_api_team_id: selectedOpp?.id ?? null,
        } as any)
        .select()
        .single();
      if (error) throw error;
      setMatchId(newMatch.id);
      if (nextFixture?.id) {
        await supabase.from("team_fixtures").update({ used_for_match_id: newMatch.id }).eq("id", nextFixture.id);
      }
      setStep("squad");
      toast.success("Spiel angelegt");
    } catch (err: any) {
      toast.error(err.message ?? "Fehler beim Erstellen");
    } finally {
      setCreating(false);
    }
  };

  const analyzeFrames = useCallback(async (captureResult: FrameCaptureResult) => {
    if (!matchId || !clubId) return;

    setStatusText("Bilder werden gespeichert …");
    setUploadProgress(75);

    try {
      const framesJson = JSON.stringify({
        frames: captureResult.frames,
        duration_sec: captureResult.durationSec,
        captured_at: new Date().toISOString(),
      });
      await supabase.storage
        .from("match-frames")
        .upload(`${matchId}.json`, new Blob([framesJson], { type: "application/json" }), { upsert: true });

      setStatusText("Auswertung wird gestartet …");
      setUploadProgress(85);

      const { data: job, error: jobError } = await supabase.from("analysis_jobs").insert({
        match_id: matchId,
        status: "queued",
        progress: 0,
      }).select().single();
      if (jobError) throw jobError;

      await supabase.from("matches").update({ status: "processing" }).eq("id", matchId);
      setUploadProgress(90);

      // Invoke analyze-match WITHOUT inline frames — it loads from storage
      const { error: fnError } = await supabase.functions.invoke("analyze-match", {
        body: {
          match_id: matchId,
          job_id: job.id,
          duration_sec: captureResult.durationSec,
        },
      });
      if (fnError) console.error("analyze-match error:", fnError);

      setUploadProgress(100);
      setStep("processing");
      toast.success("Auswertung gestartet");
      setTimeout(() => navigate(`/matches/${matchId}/processing`), 1000);
    } catch (err: any) {
      toast.error(err.message ?? "Auswertung konnte nicht gestartet werden");
      setUploading(false);
    }
  }, [matchId, clubId, navigate]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setUploadProgress(0);
    setStatusText("Bilder werden aus dem Video genommen …");

    try {
      const result = await captureFramesFromFile(file, (pct) => {
        setUploadProgress(Math.round(pct * 0.7));
        setStatusText(`Bilder werden aus dem Video genommen … ${Math.round(pct)} %`);
      });

      if (result.frames.length === 0) throw new Error("Aus dem Video ließen sich keine brauchbaren Bilder nehmen.");

      setStatusText(`${result.frames.length} Bilder aus dem Video`);
      await analyzeFrames(result);
    } catch (err: any) {
      toast.error(err.message ?? "Das Video konnte nicht gelesen werden.");
      setUploading(false);
    }
  };

  const handleRecordingChoice = (mode: "self" | "helper" | "upload" | "external") => {
    if (mode === "self" && matchId) {
      navigate(`/camera/${matchId}/track`);
    } else if (mode === "external" && matchId) {
      navigate(`/camera/${matchId}/track?mode=external`);
    } else if (mode === "helper") {
      setStep("code");
    } else {
      setStep("upload");
    }
  };

  const flowSteps = ["Spiel", "Wer ist dabei?", "Aufnahme"];
  const currentIndex = step === "info" ? 0 : step === "squad" ? 1 : 2;
  const canProceed = Boolean(date && fieldId);
  const ids = { team: useId(), opponent: useId(), date: useId(), field: useId() };
  const inputClass =
    "h-12 w-full rounded-md border border-input bg-card px-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <AppLayout>
      <div className="mx-auto max-w-xl space-y-6">
        <Link to="/matches" className="-ml-1 inline-flex min-h-11 items-center gap-1.5 px-1 text-sm font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Spiele
        </Link>

        <header className="space-y-4">
          <h1 className="font-display text-4xl font-bold leading-none">Spiel anlegen</h1>
          <ol className="grid grid-cols-3 gap-2" aria-label="Fortschritt">
            {flowSteps.map((label, i) => (
              <li key={label} aria-current={i === currentIndex ? "step" : undefined} className="space-y-1.5">
                <span aria-hidden="true" className={`block h-1.5 rounded-full ${i <= currentIndex ? "bg-foreground" : "bg-border"}`} />
                <span className={`block text-sm ${i === currentIndex ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{label}</span>
              </li>
            ))}
          </ol>
        </header>

        {step === "info" && (
          <form
            className="space-y-6"
            onSubmit={(e) => {
              e.preventDefault();
              if (!canProceed || creating) return;
              if (navigator.vibrate) navigator.vibrate(20);
              handleCreateMatch();
            }}
          >
            {clubTeams.length > 0 && (
              <div>
                <label htmlFor={ids.team} className="mb-1.5 block text-sm font-medium">Mannschaft</label>
                <select id={ids.team} value={selectedTeamId} onChange={(e) => setSelectedTeamId(e.target.value)} className={inputClass}>
                  {clubTeams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}{t.age_group ? `, ${t.age_group}` : ""}
                    </option>
                  ))}
                </select>
                {nextFixture && (
                  <p className="mt-2 flex items-start gap-2 text-sm text-muted-foreground">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-win" aria-hidden="true" />
                    <span>
                      Nächstes Spiel laut Spielplan: {new Date(`${nextFixture.match_date}T12:00:00`).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" })},{" "}
                      {nextFixture.is_home ? "zu Hause" : "auswärts"} gegen {nextFixture.is_home ? nextFixture.away_team_name : nextFixture.home_team_name}. Datum und Gegner sind übernommen.
                    </span>
                  </p>
                )}
              </div>
            )}

            <div>
              <label htmlFor={ids.opponent} className="mb-1.5 block text-sm font-medium">
                Gegner <span className="font-normal text-muted-foreground">(optional)</span>
              </label>
              <div className="relative">
                <input
                  id={ids.opponent}
                  type="text"
                  autoComplete="off"
                  value={awayName}
                  onChange={(e) => { setAwayName(e.target.value); setSelectedOpp(null); }}
                  onBlur={() => awayName.length >= 3 && !selectedOpp && searchOpponent()}
                  placeholder="z. B. FC Musterstadt"
                  className={`${inputClass} pr-12`}
                />
                <button
                  type="button"
                  onClick={searchOpponent}
                  disabled={oppSuggesting || awayName.length < 3}
                  className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:text-foreground disabled:opacity-40"
                  aria-label="Gegner in der Vereinsliste suchen"
                >
                  {oppSuggesting ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <Search className="h-5 w-5" aria-hidden="true" />}
                </button>
              </div>
              {selectedOpp && (
                <p className="mt-2 flex items-center gap-2 text-sm">
                  {selectedOpp.logo && <img src={selectedOpp.logo} alt="" className="h-6 w-6 object-contain" />}
                  <span className="font-medium">{selectedOpp.name}</span>
                  <Check className="h-4 w-4 text-win" aria-hidden="true" />
                </p>
              )}
              {oppSuggestions.length > 0 && !selectedOpp && (
                <ul className="mt-2 max-h-56 divide-y divide-border overflow-auto rounded-md border border-border bg-card" aria-label="Vorschläge">
                  {oppSuggestions.map((t: any) => (
                    <li key={t.team?.id}>
                      <button type="button" onClick={() => pickOpponent(t)} className="flex min-h-12 w-full items-center gap-3 px-3 text-left text-[15px] hover:bg-raised">
                        {t.team?.logo && <img src={t.team.logo} alt="" className="h-6 w-6 object-contain" />}
                        <span className="font-medium">{t.team?.name}</span>
                        <span className="ml-auto text-sm text-muted-foreground">{t.team?.country}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor={ids.date} className="mb-1.5 block text-sm font-medium">Datum</label>
                <input id={ids.date} type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor={`${ids.date}-time`} className="mb-1.5 block text-sm font-medium">
                  Anstoß <span className="font-normal text-muted-foreground">(optional)</span>
                </label>
                <input id={`${ids.date}-time`} type="time" value={kickoff} onChange={(e) => setKickoff(e.target.value)} className={inputClass} />
              </div>
              <div className="col-span-2">
                <label htmlFor={ids.field} className="mb-1.5 block text-sm font-medium">Platz</label>
                <select id={ids.field} required value={fieldId} onChange={(e) => setFieldId(e.target.value)} className={inputClass}>
                  {!fields?.length && <option value="">Noch kein Platz</option>}
                  {(fields ?? []).map((f) => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
              </div>
            </div>
            {fields && fields.length === 0 && (
              <p className="-mt-3 text-sm text-muted-foreground">
                Ohne Platz geht es nicht weiter.{" "}
                <Link to="/fields" className="font-medium text-foreground underline underline-offset-4">Platz anlegen</Link>
              </p>
            )}

            <details className="group rounded-lg border border-border bg-card">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 font-medium">
                <span>Trikotfarben und Spielidee <span className="font-normal text-muted-foreground">(optional)</span></span>
                <span aria-hidden="true" className="flex gap-1">
                  <span className="h-4 w-4 rounded-full" style={{ backgroundColor: homeJerseyColor }} />
                  <span className="h-4 w-4 rounded-full" style={{ backgroundColor: awayJerseyColor }} />
                </span>
              </summary>
              <div className="space-y-5 border-t border-border p-4">
            <fieldset>
              <legend className="mb-1.5 text-sm font-medium">Trikotfarben</legend>
              <p className="mb-2 text-sm text-muted-foreground">Damit die KI beide Teams auf den Fotos auseinanderhält.</p>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: "Wir", value: homeJerseyColor, set: setHomeJerseyColor },
                  { label: "Gegner", value: awayJerseyColor, set: setAwayJerseyColor },
                ].map((jersey) => (
                  <label key={jersey.label} className="flex h-12 cursor-pointer items-center gap-3 rounded-md border border-input bg-card px-3 focus-within:ring-2 focus-within:ring-ring">
                    <span aria-hidden="true" className="h-7 w-7 shrink-0 rounded-full ring-1 ring-inset ring-foreground/20" style={{ backgroundColor: jersey.value }} />
                    <span className="text-base">{jersey.label}</span>
                    <input type="color" value={jersey.value} onChange={(e) => jersey.set(e.target.value)} className="sr-only" aria-label={`Trikotfarbe ${jersey.label}`} />
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className="mb-1.5 text-sm font-medium">
                Wie wollt ihr spielen? <span className="font-normal text-muted-foreground">(optional)</span>
              </legend>
              <div className="flex flex-wrap gap-2">
                {[
                  { key: "pressing", label: "Pressing" },
                  { key: "ballbesitz", label: "Ballbesitz" },
                  { key: "umschalt", label: "Umschalten" },
                  { key: "defensiv", label: "Kompakt verteidigen" },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    aria-pressed={teamIdentity === opt.key}
                    onClick={() => setTeamIdentity(teamIdentity === opt.key ? "" : opt.key)}
                    className={`h-11 rounded-full border px-4 text-sm font-medium transition-colors ${
                      teamIdentity === opt.key ? "border-foreground bg-foreground text-background" : "border-border bg-card text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-sm text-muted-foreground">Das Entscheidungs-Cockpit im Bericht misst das Spiel dann an eurem Plan.</p>
            </fieldset>

              </div>
            </details>

            <p className="border-t border-border pt-4 text-sm text-muted-foreground">
              Einzelwerte aus den Fotos gibt es nur für Spieler mit Einwilligung im{" "}
              <Link to="/players" className="font-medium text-foreground underline underline-offset-4">Kader</Link>.
            </p>

            <Button type="submit" disabled={!canProceed || creating} className="h-12 w-full text-base">
              {creating && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              {creating ? "Wird angelegt …" : "Weiter"}
            </Button>
          </form>
        )}

        {step === "squad" && matchId && <LineupEditor matchId={matchId} onDone={() => setStep("choice")} doneLabel="Speichern und weiter" />}
        {step === "squad" && (
          <button type="button" onClick={() => setStep("choice")} className="inline-flex min-h-11 w-full items-center justify-center text-sm font-medium text-muted-foreground hover:text-foreground">
            Ohne Aufstellung weiter
          </button>
        )}

        {step === "choice" && <MatchRecordingChoice onSelect={handleRecordingChoice} />}

        {step === "code" && matchId && <CameraCodeShare matchId={matchId} onDone={() => navigate(`/matches/${matchId}`)} />}

        {step === "upload" && !uploading && (
          <section aria-labelledby="upload-title" className="space-y-4 rounded-md border border-border bg-card p-5">
            <h2 id="upload-title" className="font-display text-2xl font-bold">Video hochladen</h2>
            <p className="text-[15px] text-muted-foreground">
              MP4, MOV oder WebM. Die App nimmt daraus alle 30 Sekunden ein Bild. Das Video selbst wird nicht hochgeladen.
            </p>
            <input ref={fileInputRef} type="file" accept="video/*" onChange={handleFileUpload} className="hidden" />
            <Button onClick={() => fileInputRef.current?.click()} className="h-12 w-full text-base">
              <Upload className="mr-2 h-5 w-5" aria-hidden="true" /> Video auswählen
            </Button>
            <button type="button" onClick={() => setStep("choice")} className="inline-flex min-h-11 items-center text-sm font-medium text-muted-foreground hover:text-foreground">
              Andere Aufnahme wählen
            </button>
          </section>
        )}

        {uploading && (
          <section aria-live="polite" className="space-y-4 rounded-md border border-border bg-card p-5">
            <p className="font-display text-2xl font-bold">{statusText || "Wird verarbeitet …"}</p>
            <Progress value={uploadProgress} aria-label="Fortschritt" />
            <p className="text-sm text-muted-foreground">Bitte die Seite offen lassen, bis die Auswertung gestartet ist.</p>
          </section>
        )}

        {step === "processing" && (
          <section aria-live="polite" className="space-y-2 rounded-md border border-border bg-card p-5">
            <p className="font-display text-2xl font-bold">Auswertung gestartet</p>
            <p className="text-[15px] text-muted-foreground">Du wirst gleich zum Fortschritt weitergeleitet.</p>
          </section>
        )}
      </div>
    </AppLayout>
  );
}
