## ADDED Requirements

### Requirement: Shared scene presentation with independent consumers

Family Tree and Geneograph SHALL use common scene presentation primitives while keeping independent runtimes, camera input, domain interactions and layout ownership. Scene rendering SHALL consume published geometry independently of ELK calculation.

#### Scenario: Tree presents a retained viewport

- **WHEN** a Tree scene is built or its camera changes
- **THEN** visibility SHALL include intersecting connector segments and any pinned occurrence
- **AND** indexed and scanned queries SHALL return the same stable layer order without duplicate presentation keys
- **AND** keyed rendering SHALL preserve retained elements while keeping Tree's existing camera, semantic tiers and interactions

#### Scenario: An older Geneograph zoom callback arrives

- **WHEN** a board zoom is superseded, the editor exits, or a runtime is replaced
- **THEN** obsolete work SHALL be canceled
- **AND** a stale callback SHALL leave successor zoom and edge-expansion state untouched
- **AND** Geneograph SHALL retain native scroll and cursor-anchored zoom

### Requirement: Safe representation handoff in the production board

The #529 board integration SHALL use current visible demand before overscan and SHALL keep exactly one base representation visible during a mode change. This scenario remains pending until production integration.

#### Scenario: A board scene changes representation while zooming or editing

- **WHEN** retained visible content is incomplete or the board returns to retained rendering
- **THEN** Canvas SHALL be ready with compatible current visible geometry before takeover, and retained visible content SHALL be ready before return
- **AND** the visibility change SHALL occur atomically in a single frame, preserving scene stacking and pinned editing, focus and drag overlays

### Requirement: Measured Tree visibility tradeoffs

The #530 verification SHALL report index construction overhead, retained memory cost and rendering benefit against a matched scan baseline, using the same scenes and viewport interactions. Production measurements and founder verification remain pending.

#### Scenario: Tree compares indexed visibility with scanning

- **WHEN** the same Tree scenes and viewport interactions are replayed with indexing and scanning
- **THEN** the report SHALL compare index construction time, retained memory and rendering costs for the matched workload
- **AND** both runs SHALL preserve the same visible content and layer order

