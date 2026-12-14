# Architecture Rules

- Camera canonical uploads merge retries by real timestamp and image identity while preserving duration; full uploads must read the canonical before writing it to prevent duplication.
- Parallel cameras use the maximum camera duration as match duration; only sequential halves within one camera add duration.
- Live previews use a bounded recent-chunk window with limited concurrency and persist raw observations only; complete final analyses retain all frames and own aggregate totals.
- Global frame documents serialize frames, timestamps and camera IDs from the same sorted entries, and analysis selects them by shared indices with camera-balanced quotas to preserve simultaneous viewpoints.
- Second-half simulation must exclude H1 phases and intermediate H1 job kinds, including requests without a phase, to keep halftime results factual.
- Keep analysis storage loading and frame selection in side-effect-free modules inside the analyze-match function directory so regression tests exercise production logic without starting the HTTP server.
