# Architecture Rules

- Tracking alone opts into reduced camera frame rate; dark mode keeps the video mounted and decoding, and orphan recovery reuses the existing confirmed-upload path to avoid a second capture/upload engine.

- Camera canonical uploads merge retries by real timestamp and image identity while preserving duration; full uploads must read the canonical before writing it to prevent duplication.
- Parallel cameras use the maximum camera duration as match duration; only sequential halves within one camera add duration.
- Live previews use a bounded recent-chunk window with limited concurrency and persist raw observations only; complete final analyses retain all frames and own aggregate totals.
- Global frame documents serialize frames, timestamps and camera IDs from the same sorted entries; analysis samples synchronous cross-camera pairs over the full timeline with least-used-camera balancing and shared source indices, while single/legacy sampling stays unchanged.
- A missing second half is reported as not recorded (result type h2_missing, coverage gap), never simulated; the detection excludes H1 phases and intermediate H1 job kinds, including requests without a phase.
- Photo-based per-player values are stored only for lineup players with tracking consent granted and not excluded_from_tracking (analyze-match/consent.ts); team-level values are unaffected.
- Keep analysis storage loading and frame selection in side-effect-free modules inside the analyze-match function directory so regression tests exercise production logic without starting the HTTP server.
- Helper phones never start an analysis job of their own during a match: halftime, remote stop and "Ich muss los" flush through append-frames, and helper upload-frames before the trainer's recording_ended_at create only h1_intermediate jobs, because final cleanup deletes every camera's frames and sessions.
- Helpers may only fill empty start times; end times are written by the trainer. Helper camera indexes are 1–3, camera 0 is the trainer.
- Camera restarts reuse the same video element and live capture; helper commands are a timestamped queue so later commands never overwrite pending ones.
- Marketing and UI copy only promise what still photos (15–60 s apart) support: no running distance, top speed, sprints or video clips; no invented testimonials or prices without checkout. Photo-based running values appear only as collapsed, labelled estimates.
- Keep Supabase and framer-motion out of the start bundle: ProtectedRoute lives in the AuthAppShell module, LandingPage stays dependency-light, and manualChunks only groups react (with tslib) and supabase.
- The AI co-trainer and match preparation never receive photo-based running values (distance, sprints, speed); their context is results, lineups and logged events (ai-assistant/context.ts). No mock or sample values in the UI.
- Season review is computed client-side from results, goal events and lineups (src/lib/season-review.ts); multi-row reads that can exceed 1000 rows page with fetchAllRows (src/lib/fetch-all.ts).
- parent-notify accepts only calls carrying the x-internal-secret header that the database trigger reads from public.internal_secrets (service-role only, no policies); database-to-function calls use net.http_post, never a public key as proof of origin.
- The dashboard never opens a dialog on its own: first-use guidance is the FirstSteps list computed from real state (src/lib/first-steps.ts), and the fussball.de linking dialog opens only on a click.
- Player development cards (player-development/cards.ts) exist only for players with tracking consent granted, not excluded_from_tracking, and with data from that match; the AI receives short keys (S1, S2) instead of names and no running values, and evidence minutes survive only when the player has a logged event at that minute.
- Press texts (generate-press-release/context.ts) use logged events without notes and no photo-based values; AI quote suggestions are stored with suggested: true, shown apart from the text and never exported. Post-match texts require a finished match (status done, completed or complete).
- Match report sections share ReportBlock/HairlineList (src/components/report/ReportBlock.tsx); AI data shapes are validated in the component (lists may arrive as arrays or objects), never assumed.
- Match events have one write path: phones queue taps in EventOutbox (src/lib/event-outbox.ts, client-generated id and tap time) and both transports, trainer RLS client and camera-ops, save through saveMatchEvent in supabase/functions/_shared/match-event-rules.ts. That module stays import-free because Vite and Deno both load it. created_at of a match event is the moment of the tap.
- Who is on the pitch and substitution minutes are derived from substitution events (src/lib/substitutions.ts), never written back to match_lineups.
- Helper phones have no login, so RLS hides Realtime events from them; they poll camera-ops event-board. The home lineup reaches a helper only after the trainer's transfer authorization.
- The home lineup is written only through useSaveLineup (src/hooks/use-lineup.ts) with the diff from lineupChanges (src/lib/lineup.ts); rows without player_id stay untouched.
- The result share image (src/lib/share-card.ts) is drawn on the device; scorer names are off by default and first names only.
- `.stadium-board` is used together with `dark` and marks scoreboards only; match-ball orange is the single action colour.
- Camera code lookups are rate limited per caller address by the pure rule in camera-access/attempts.ts (failed attempts stored hashed in camera_code_attempts, service-role only); parent subscriptions are created only through the create_parent_subscription RPC, which derives the club server-side.
