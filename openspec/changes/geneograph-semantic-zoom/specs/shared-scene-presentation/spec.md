## ADDED Requirements

### Requirement: Geneograph semantic zoom follows projected object size

The editable Geneograph canvas SHALL change object detail at size thresholds with hysteresis. Person card stages SHALL progress from Full to Short, Compact, Identity, Thumbnail, Label and Marker. Preserve available portraits through Thumbnail and keep authored card geometry and editing controls.

#### Scenario: Zoom within the same detail stage

- **WHEN** a gesture, renderer handoff, or idle settlement leaves an object in the same detail stage
- **THEN** its semantic content and ready portrait SHALL remain visible while the camera updates.

#### Scenario: Disable adaptive detail

- **WHEN** the user disables Semantic zoom in Canvas appearance
- **THEN** preserve full authored detail at every scale and persist the preference with the board. Existing boards default to enabled. Export and print always use full authored detail.
