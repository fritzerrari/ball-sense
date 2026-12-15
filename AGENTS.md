# Architecture Rules

- Tracking alone opts into reduced camera frame rate; dark mode keeps the video mounted and decoding, and orphan recovery reuses the existing confirmed-upload path to avoid a second capture/upload engine.

- Camera canonical uploads merge retries by real timestamp and image identity while preserving duration; full uploads must read the canonical before writing it to prevent duplication.
- Parallel cameras use the maximum camera duration as match duration; only sequential halves within one camera add duration.
- Live previews use a bounded recent-chunk window with limited concurrency and persist raw observations only; complete final analyses retain all frames and own aggregate totals.
- Global frame documents serialize frames, timestamps and camera IDs from the same sorted entries; analysis samples synchronous cross-camera pairs over the full timeline with least-used-camera balancing and shared source indices, while single/legacy sampling stays unchanged.
- Second-half simulation must exclude H1 phases and intermediate H1 job kinds, including requests without a phase, to keep halftime results factual.
- Keep analysis storage loading and frame selection in side-effect-free modules inside the analyze-match function directory so regression tests exercise production logic without starting the HTTP server.
