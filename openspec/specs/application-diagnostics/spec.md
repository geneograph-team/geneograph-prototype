# Application diagnostics

## Recording lifecycle and privacy

The application SHALL provide a single opt-in, in-memory performance recorder independent of project and module selection, including when no project is open. Recording scope SHALL support the entire application or selected modules. Configuration defaults to entire application and Detailed mode and is editable only while stopped. Selected scope requires at least one module before recording can start.

The rolling buffer SHALL retain at most 4,096 operations and count evictions. Overwriting a full buffer SHALL use constant-time circular retention; exports SHALL preserve ascending sequence order. Start after Stop SHALL append retained samples under a new recording epoch. Stop SHALL retain samples and mark retained pending traces stopped. Clear SHALL stop and discard retained samples. Evicted traces SHALL NOT reenter the sample buffer. A completion observed before Stop may contribute to its epoch aggregate after eviction. Earlier-epoch completions SHALL NOT modify the recording. Navigation SHALL NOT stop or clear it.

Export SHALL be an explicit local JSON download, schema version 3, containing allowlisted module and operation names, recording epoch, mode, sequence, relative timing, outcome and available diagnostic fields. No authored genealogy records, person/project IDs, search text, filenames, URLs, exception messages or automatic telemetry SHALL be included. The disabled path SHALL avoid trace allocation.

## Instrumentation

Basic mode SHALL retain operation durations and outcomes. Detailed mode SHALL additionally retain available Tree settings, cache indicators, stage timings, counters, ELK pass timings and milestones. Detailed non-Tree operations can also retain shared provider, query, preparation, markup, DOM and analysis evidence where instrumented.

The initial instrumented boundaries are project activation, destination-module navigation through activation, application shell render, Projects startup/open render, People, Albums, Archive, Notes, Places and Publish main render, synchronous GEDCOM parse/map/commit, Geneograph home, board opening and editor render, existing Tree operations, and hosted Places map initialization through ready, failure or disposal. Offline unsupported-map fallback and later style changes are not map initialization samples. Nested timings overlap and SHALL NOT be summed as independent elapsed time. The source map lists current module-specific stages and partial-update boundaries.

## Global settings and recording shortcut

Global Settings SHALL present Diagnostics immediately before About, in place of the recording controls formerly in Tree Settings. Diagnostics SHALL provide scope and mode selectors with aligned shared chevron controls and narrow-screen stacking. Entire application remains the default; Selected modules initially contains no checked modules and exposes the eight available modules, excluding unreleased Publish while preserving internal instrumentation and entire-application semantics. Select all and Unselect all update the configuration once. Empty selected scope disables Start/New recording and shows only a localized explanatory hint; no selection count is displayed. Preserve explicit module selection during scope changes and modal reopening. Active recording locks configuration.

The configuration SHALL be compact, with a borderless, subtly differentiated module surface, shared checkbox styling, approximately 32px row hit areas, compact bulk actions, and no repeated fieldset legend. Use readable typography hierarchy, responsive grid and only the selected mode's localized description adjacent to its selector. A single divider separates configuration from recording actions. Disabled primary actions SHALL have visibly disabled token-backed styling. Preserve keyboard focus and accessible fieldset/description associations.

Diagnostics SHALL show Ready, Recording in progress and Recording ready to export states, with exported and empty-stop feedback. Ready hides empty counters and export/discard. Active displays label above operation count, a filled red Stop button with stop-square icon, dropped warning when needed and locked settings. Start is green with a play icon. Stopped results show label-above-value retained/dropped metrics and prioritize green Export with download icon, secondary New recording and quiet Discard. Successful local download initiation marks the retained epoch exported, not durable disk success; retain results for re-export. New recording validates scope before replacing data, confirms if unexported, and starts fresh; Discard always confirms. Cancellation preserves retained data. Generic recorder Start SHALL retain append semantics. Update live counters without repeatedly replacing controls or announcing every count change. Empty Stop returns to Ready with explanatory feedback.

While recording is active, an accessible recording button SHALL appear immediately left of Help. It SHALL be hidden while stopped. Activating it SHALL stop the recorder using the same stop action, retain samples, hide the button and open Diagnostics directly. It SHALL NOT clear, export or restart automatically.

## Scenarios

### Switch project or module

- **WHEN** recording is active and a user changes projects or modules
- **THEN** the recording continues, retaining previous samples and excluding operations outside the selected scope.

### Stop from navigation

- **WHEN** the active recording button is activated
- **THEN** recording stops, the button disappears and Diagnostics opens with retained samples available for export.

See [Family Tree](../family-tree/spec.md) for Tree-specific rendering and layout behavior.

## Schema 3 and shared read-model evidence

The export retains the schema 2 operation identity, outcomes, Tree stage/count/milestone and pass timing fields. Schema 3 adds optional synchronous/asynchronous timing classification, anonymous parent sequence, allowlisted provider and lifecycle counters, and bounded browser metric summaries. A parent sample may roll out of the buffer before its children. Unclassified Tree records keep the existing Tree timing semantics. Readers should accept schema 2 without the new fields. The export reports its actual operation capacity (4,096 in current builds, 256 in earlier builds) and dropped samples. This operation capacity does not change the independent epoch or media-observer limits.

Detailed mode can show active-project provider cache reuse, builds and anonymous domain revision categories. Basic mode retains operation summaries. A frame opportunity is an optional animation-frame callback and is never presented as paint. Where supported, Detailed recordings observe page-wide long tasks even with selected modules. Basic and inactive contexts install no long-task observer. No raw browser entries, cache keys containing user data, project identities or authored values are exported.

### Recording summary coverage

Schema 3 optionally includes `summaryCoverage`. Its `recording` matches the epoch on the samples covered by the top-level browser and read-model lifecycle summaries. Its `configuration` is the mode, scope and module selection captured at Start. The top-level `configuration` describes current settings and can be changed after Stop. Start appends operation samples and initializes summaries for a new epoch. Historical read-model lifecycle and Archive summaries are unavailable and must not be interpreted as zero. The additive `epochSummaries` field retains the latest eight recording summaries and reports omitted epochs. Each epoch includes its captured configuration and artifact build, started/finished/incomplete counts, and bounded aggregates keyed by allowlisted module, operation, timing classification and outcome. Aggregates retain count, total/min/max milliseconds and a fixed latency histogram (upper bounds 1, 4, 8, 16, 33, 50, 100, 250, 500 and 1000 ms, plus overflow), including completions observed before Stop even if the operation sample was evicted. Work not observed to finish remains incomplete; omitted epochs are not reconstructed. Basic retains operation aggregates; Detailed adds available recording context, browser and media evidence. Clear sets `summaryCoverage` to null. In older schema-3 exports the field is absent and the current/last summary epoch has to be inferred before making a comparison.

Native long-task summaries only count entries that start inside the observed epoch and are delivered or queued before Stop drains the observer. The browser may only publish an entry after a task returns. A task that starts before Start, or finishes after a synchronous Stop, may be absent even if an operation in that task has its own duration. `observed` with count zero means no qualifying entries were collected. `unsupported`, `outOfScope`, `basic` and `inactive` leave the count unmeasured. No per-operation long-task attribution is inferred.

A Tree gesture trace is finished only by its native input owner. A superseding gesture or disposal cancels it. A normal end completes it. A native touch cancellation cancels it. Stop terminates genuinely active retained traces. A delayed callback from an earlier gesture, an evicted trace, or another epoch cannot complete a newer trace.

## Detailed workload and render attribution

Detailed epochs SHALL capture available normalized hosted/direct-file mode, coarse browser engine and major version, OS family, viewport, device pixel ratio, locale, theme and coarse logical CPU/device-memory hints. Unavailable values are null; hints are not exact hardware specifications. Raw user agents, URLs, paths and device identities SHALL NOT be exported.

Instrumented Albums operations SHALL record aggregate canonical project counts and known photo/Archive source sizes with coverage, available matched/displayed counts and operation viewport. Context SHALL refresh at relevant project/domain revision boundaries rather than scanning all canonical records on every interaction. Unknown sizes or counts SHALL NOT be interpreted as zero.

Detailed operations SHALL retain available allowlisted action and render-path categories, parent sequence, and instrumented synchronous phases. Synchronous coverage and remainder SHALL be based on the union of covered synchronous intervals, not the sum of overlapping inclusive stages. Asynchronous waits, layout reads/writes, frame opportunities and native image observations SHALL NOT be represented as exact paint, decode or input latency. Frame opportunities SHALL be bounded/coalesced with observed, coalesced, canceled and unsupported coverage where applicable.

## Albums Detailed media evidence

The existing recorder SHALL observe already-mounted Albums images without initiating additional image work. Epoch summaries SHALL retain available load/error/cancel/skip outcomes, source category, observed dimensions/pixels and known source-byte coverage. Explicit decode, queue and generation timing SHALL come only from actual work; shared preview cache hits/misses/evictions, mounted previews, pending/running jobs and last/peak entry/encoded-byte gauges SHALL describe real resources when instrumented. Unavailable measurements remain null or omitted, not zero. Basic, inactive and excluded module paths SHALL NOT collect Detailed Albums image observations. Stop, Clear and epoch changes SHALL reject obsolete observations. Aggregate source bytes across observations are not unique transfer size; encoded and estimated decoded sizes are not resident memory. See the shared media previews specification and recording protocol for the resource and field contracts.

## Artifact build identity

The export SHALL carry an additive schema-3 `buildInfo` object when the shared
artifact identity is available to the runtime. It describes the loaded
artifact, not a remote branch head: version, full revision, short revision,
tag, commit distance and channel. Unavailable values are null; an unprepared
checkout has channel local. The immutable artifact identity applies to all
epochs in the export. Older exports without this object remain valid.

The Pages artifact build SHALL derive metadata from the actual checked-out
commit using complete Git history. Among reachable strict numeric
`vMAJOR.MINOR.PATCH` tags (no leading zeroes), choose the smallest
`git rev-list --count refs/tags/<tag>..HEAD` distance, breaking ties by the
highest numeric version. Exact tags identify releases; later commits use
`<version>-dev.<distance>`. Without a valid reachable tag, report a
development build with known revision and no release version. An unprepared
checkout has unknown version and revision. Prepared static artifacts retain
their embedded identity on HTTP(S) or direct file opening; subsequent local
edits are not detected. Runtime display/export SHALL NOT fetch Git or remote
state. Metadata generation SHALL modify only the copied artifact, preserve
geocoder configuration and existing publishing triggers, and never create
tags or releases. Tag-only pushes do not trigger deployment. See the
[Global settings specification](../global-settings/spec.md) for About display
and copy behavior.

## Archive Detailed evidence
Detailed Archive operations SHALL expose available allowlisted layout, presentation, full/partial/observation path, result and mounted structure counts and separated render stages. The existing epoch-scoped recorder SHALL aggregate bounded asynchronous image observation, explicit decode and thumbnail generation outcomes, timings and available dimensions, cache counters and gauges without retaining image identity or initiating additional image work. Unsupported/unavailable measurements remain absent. Stop/clear/replacement SHALL exclude obsolete completions. Basic/inactive/excluded scopes SHALL not collect Archive details. Native load elapsed and frame opportunities SHALL NOT be represented as pure decode or paint; long tasks remain page-wide in both selected-module and Entire application Detailed recordings where supported. Schema 3 remains backward compatible.

Archive evidence SHALL retain the existing bounded current-epoch summary and allowlisted source categories, with missing observations omitted rather than fabricated. Mounted counts do not imply viewport visibility. Observed dimensions and estimated decoded bytes are not resident browser memory. No extra image fetch/decode is initiated for diagnostics; future optimization hooks are not evidence of an implemented cache. See the [source map](../../../doc/source-map.md) for measurement semantics.

## Requirements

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

### Requirement: ELK layout transport and queue telemetry
Detailed Diagnostics `passTimings` entries SHALL permanently record the allowlisted execution `transport` (`worker` or `frame`) and bounded FIFO `queueMs` duration alongside existing startup, solve, and round-trip fields, without exporting raw graph payloads, URLs, error messages, or non-allowlisted transport values.

#### Scenario: Detailed pass timing records transport and queue wait
- **WHEN** an ELK layout pass completes under an active Detailed Diagnostics trace
- **THEN** the exported `passTimings` entry includes numeric `queueMs` and allowlisted `transport` (`worker` or `frame`)
- **AND** invalid or non-allowlisted transport values are excluded while keeping schema-3 compatibility
