## ADDED Requirements

### Requirement: Shared local ELK layout execution service
Family Tree and other local consumers SHALL run anonymous ELK 0.12.1 graphs through one shared local execution service without reading canonical data, DOM trees, or renderers. On hosted origins, the service SHALL reuse one session Worker and terminate active Worker solves immediately on abort or supersession. Where Workers are unavailable, it SHALL fall back once per session to one reusable iframe and suppress stale replies without claiming main-thread interruption.

#### Scenario: Hosted Worker execution stays responsive and cancels immediately
- **WHEN** Family Tree requests an ELK layout on a hosted origin where dedicated Web Workers are permitted
- **THEN** the shared service runs the pinned ELK 0.12.1 bundle in a dedicated Worker off the main thread and reuses that warm Worker on subsequent passes and requests without repeating startup latency
- **AND** aborting or superseding an active Worker solve terminates the Worker immediately so superseded solves do not queue main-thread stalls, while preserving identical placement geometry

#### Scenario: Direct-file or Worker-restricted fallback preserves execution and isolates owners
- **WHEN** Workers are unavailable (`file:` protocol, `SecurityError`, load failure, or startup timeout)
- **THEN** the service falls back once per session to one reusable local iframe, runs queued solves serially across distinct owners, supersedes or cancels per owner without discarding other owners' queued work, and discards late/unknown/malformed replies
