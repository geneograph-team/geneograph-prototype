## ADDED Requirements

### Requirement: ELK layout transport and queue telemetry
Detailed Diagnostics `passTimings` entries SHALL permanently record the allowlisted execution `transport` (`worker` or `frame`) and bounded FIFO `queueMs` duration alongside existing startup, solve, and round-trip fields, without exporting raw graph payloads, URLs, error messages, or non-allowlisted transport values.

#### Scenario: Detailed pass timing records transport and queue wait
- **WHEN** an ELK layout pass completes under an active Detailed Diagnostics trace
- **THEN** the exported `passTimings` entry includes numeric `queueMs` and allowlisted `transport` (`worker` or `frame`)
- **AND** invalid or non-allowlisted transport values are excluded while keeping schema-3 compatibility
