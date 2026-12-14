# Architecture Rules

- Camera canonical uploads merge retries by real timestamp and image identity while preserving duration; full uploads must read the canonical before writing it to prevent duplication.
- Parallel cameras use the maximum camera duration as match duration; only sequential halves within one camera add duration.
- Live previews use a bounded recent-chunk window with limited concurrency and persist raw observations only; complete final analyses retain all frames and own aggregate totals.
