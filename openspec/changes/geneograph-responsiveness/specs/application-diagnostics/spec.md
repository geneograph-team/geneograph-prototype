## ADDED Requirements

### Requirement: Geneograph detailed interaction evidence

Geneograph SHALL report allowlisted action categories, actual work counters and available phase timings for instrumented editor and Sync paths. Reports SHALL preserve schema-3 compatibility and independent resource limits, identify unclassified refreshes, and keep inclusive nested timings separate.

#### Scenario: Observe a Detailed pointer gesture or wheel burst

- **WHEN** Detailed recording observes a gesture or an idle-separated wheel burst
- **THEN** one bounded aggregate trace reports handler duration and animation-frame callback gaps without per-event samples, coordinates, identifiers or authored text
- **AND** callback gaps describe observations without claiming missed frames, paint or input latency

#### Scenario: Stop observing a gesture

- **WHEN** a gesture completes, is canceled, or its recording, owner or module becomes stale
- **THEN** observation ends, and Basic and inactive scopes do not install gesture observers

#### Scenario: Selection without a board render

- **WHEN** ordinary selection changes on a mounted editor
- **THEN** Diagnostics may record the selection action without recording a board render, connector build, or card-fitting work
