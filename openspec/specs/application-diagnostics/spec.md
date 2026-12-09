# Application diagnostics

## Purpose

Define the opt-in recorder, bounded anonymous evidence, epoch ownership and measurement semantics.

## Requirements

### Requirement: Recording lifecycle and privacy

The recorder SHALL remain opt-in, bounded, in memory and independent of project or module selection.

#### Scenario: Configure, record and export

- **WHEN** a user configures, starts, stops or exports a recording
- **THEN** the following rules apply:

    The application SHALL provide a single opt-in, in-memory performance recorder independent of project and module selection, including when no project is open. Recording scope SHALL support the entire application or selected modules. Configuration defaults to entire application and Detailed mode and is editable only while stopped. Selected scope requires at least one module before recording can start.

    The rolling buffer SHALL retain at most 4,096 operations and count evictions. Overwriting a full buffer SHALL use constant-time circular retention; exports SHALL preserve ascending sequence order. Start after Stop SHALL append retained samples under a new recording epoch. Stop SHALL retain samples and mark retained pending traces stopped. Clear SHALL stop and discard retained samples. Evicted traces SHALL NOT reenter the sample buffer. A completion observed before Stop may contribute to its epoch aggregate after eviction. Earlier-epoch completions SHALL NOT modify the recording. Navigation SHALL NOT stop or clear it.

    Export SHALL be an explicit local JSON download, schema version 3, containing allowlisted module and operation names, recording epoch, mode, sequence, relative timing, outcome and available diagnostic fields. No authored genealogy records, person/project IDs, search text, filenames, URLs, exception messages or automatic telemetry SHALL be included. The disabled path SHALL avoid trace allocation.

#### Scenario: Stop and restart

- **WHEN** a recorder is stopped and started again
- **THEN** retained samples survive under distinct epochs within the bounded buffer; an explicit Clear discards them, and export contains only allowlisted local diagnostic fields

### Requirement: Instrumentation

Basic and Detailed recording SHALL retain their specified evidence at instrumented operation boundaries.

#### Scenario: Collect operation evidence

- **WHEN** an instrumented operation runs in Basic or Detailed mode
- **THEN** the following rules apply:

    Basic SHALL retain durations and outcomes. Detailed adds available settings, cache indicators, stages, counters, ELK passes, milestones and instrumented non-Tree provider/query/preparation/markup/DOM/analysis evidence.

    Instrumented boundaries include project activation, destination-module navigation through activation, application shell render, Projects startup/open render, People, Albums, Archive, Notes, Places and Publish main render, synchronous GEDCOM parse/map/commit, Geneograph home, board opening and editor render, existing Tree operations, and hosted Places map initialization through ready, failure or disposal. Offline unsupported-map fallback and later style changes are not map initialization samples. Nested timings overlap and SHALL NOT be summed as independent elapsed time. See [source map](../../../doc/source-map.md) for current stage definitions and [test protocol](../../../tests/README.md) for recording interpretation.

#### Scenario: Record a module action

- **WHEN** an instrumented action runs in Basic or Detailed mode
- **THEN** the selected scope and mode determine available timings and counters without summing nested timings as independent elapsed time

### Requirement: Global settings and recording shortcut

Global Settings SHALL own recording configuration and expose the existing recording shortcut.

#### Scenario: Configure Diagnostics

- **WHEN** a user opens Global Settings or the recording shortcut
- **THEN** the following rules apply:

    Global Settings SHALL present Diagnostics immediately before About, in place of the recording controls formerly in Tree Settings. Diagnostics SHALL provide scope and mode selectors with aligned shared chevron controls and narrow-screen stacking. Entire application remains the default; Selected modules initially contains no checked modules and exposes the eight available modules, excluding unreleased Publish while preserving internal instrumentation and entire-application semantics. Select all and Unselect all update the configuration once. Empty selected scope disables Start/New recording and shows only a localized explanatory hint; no selection count is displayed. Preserve explicit module selection during scope changes and modal reopening. Active recording locks configuration.

    Configuration SHALL use a compact borderless module surface, shared checkboxes, ~32px row targets, compact bulk actions, no repeated legend, readable hierarchy and a responsive grid. Show only the selected mode's localized description beside its selector. Use one divider above recording actions, semantic disabled styling and accessible focus/fieldset associations.

#### Scenario: Configure a selected-module recording

- **WHEN** Selected modules has no checked modules, or a recording is active
- **THEN** Start/New recording is disabled for an empty selection and active recording locks configuration without losing the saved selection

### Requirement: Recording controls and navigation shortcut

Recording controls SHALL reflect the actual recording lifecycle and remain available across navigation.

#### Scenario: Use recording controls

- **WHEN** a user starts, stops, exports or discards a recording, or navigates during it
- **THEN** the following rules apply:

    Diagnostics SHALL show Ready (no empty counters or export/discard), Recording in progress (label above count, dropped warning, locked settings, red Stop/stop-square), and Recording ready to export (label-above-value retained/dropped metrics, green Export/download, secondary New recording, quiet Discard). Start is green/play. Download initiation marks exported, not durable disk success; retain results for re-export. New recording validates scope before replacing data, confirms unexported data and starts fresh. Discard always confirms. Cancel preserves data; generic Start retains append semantics. Update counters without replacing controls or announcing every count. Empty Stop returns to Ready with explanatory feedback.

    While recording is active, an accessible recording button SHALL appear immediately left of Help. It SHALL be hidden while stopped. Activating it SHALL stop the recorder using the same stop action, retain samples, hide the button and open Diagnostics directly. It SHALL NOT clear, export or restart automatically.

#### Scenario: Switch project or module

- **WHEN** recording is active and a user changes projects or modules
- **THEN** the recording continues, retaining previous samples and excluding operations outside the selected scope.

#### Scenario: Stop from navigation

- **WHEN** the active recording button is activated
- **THEN** recording stops, the button disappears and Diagnostics opens with retained samples available for export.

See [Family Tree](../family-tree/spec.md) for Tree-specific rendering and layout behavior.

### Requirement: Schema 3 and shared read-model evidence

Schema 3 SHALL preserve existing operation evidence and identify available shared read-model activity.

#### Scenario: Export operation and read-model evidence

- **WHEN** a schema 3 recording is exported
- **THEN** the following rules apply:

    The export SHALL retain the schema 2 operation identity, outcomes, Tree stage/count/milestone and pass timing fields. Schema 3 adds optional synchronous/asynchronous timing classification, anonymous parent sequence, allowlisted provider and lifecycle counters, and bounded browser metric summaries. A parent sample may roll out of the buffer before its children. Unclassified Tree records keep the existing Tree timing semantics. Readers should accept schema 2 without the new fields. The export reports its actual operation capacity (4,096 in current builds; historical exports may have smaller capacity) and dropped samples. This operation capacity does not change the independent epoch or media-observer limits.

    Detailed mode can show active-project provider cache reuse, builds and anonymous domain revision categories. Basic mode retains operation summaries. A frame opportunity is an optional animation-frame callback and is never presented as paint. Where supported, Detailed recordings observe page-wide long tasks even with selected modules. Basic and inactive contexts install no long-task observer. No raw browser entries, cache keys containing user data, project identities or authored values are exported.

#### Scenario: Read a schema 3 export

- **WHEN** a Detailed operation reuses a provider or a qualifying page-wide long task is observed
- **THEN** available allowlisted metrics are recorded without identifying the project or attributing page-wide tasks to individual actions

### Requirement: Recording summary coverage

Recording summaries SHALL identify which epoch and configuration their samples cover.

#### Scenario: Interpret summary provenance

- **WHEN** a recording includes browser or read-model summaries across epochs
- **THEN** the following rules apply:

    Schema 3 optionally includes `summaryCoverage`. Its `recording` SHALL match the epoch on the samples covered by the top-level browser and read-model lifecycle summaries. Its `configuration` is the mode, scope and module selection captured at Start. The top-level `configuration` describes current settings and can be changed after Stop. Start appends operation samples and initializes summaries for a new epoch. Historical read-model lifecycle and Archive summaries are unavailable and must not be interpreted as zero. The additive `epochSummaries` field retains the latest eight recording summaries and reports omitted epochs. Each epoch includes its captured configuration and artifact build, started/finished/incomplete counts, and bounded aggregates keyed by allowlisted module, operation, timing classification and outcome. Aggregates retain count, total/min/max milliseconds and a fixed latency histogram (upper bounds 1, 4, 8, 16, 33, 50, 100, 250, 500 and 1000 ms, plus overflow), including completions observed before Stop even if the operation sample was evicted. Work not observed to finish remains incomplete; omitted epochs are not reconstructed. Basic retains operation aggregates; Detailed adds available recording context, browser and media evidence. Clear sets `summaryCoverage` to null. Older exports may omit summaryCoverage; establish the summary epoch before comparing.

#### Scenario: Read a multi-epoch export

- **WHEN** Start appends samples after Stop
- **THEN** top-level summary coverage identifies the matching recording and captured configuration, while omitted historical summaries are not reconstructed or treated as zero

### Requirement: Native observer and gesture ownership

Native observer samples and gesture terminal outcomes SHALL belong to the correct recording epoch.

#### Scenario: Observe tasks and gestures

- **WHEN** a recording starts or stops while observer entries or gestures are pending
- **THEN** the following rules apply:

    Native long-task summaries SHALL only count entries that start inside the observed epoch and are delivered or queued before Stop drains the observer. The browser may only publish an entry after a task returns. A task that starts before Start, or finishes after a synchronous Stop, may be absent even if an operation in that task has its own duration. `observed` with count zero means no qualifying entries were collected. `unsupported`, `outOfScope`, `basic` and `inactive` leave the count unmeasured. No per-operation long-task attribution is inferred.

    Only the native input owner finishes a Tree gesture trace: normal end completes it; supersession, disposal or native touch cancellation cancels it; Stop terminates genuinely active retained traces. A delayed callback from an earlier gesture, an evicted trace, or another epoch cannot complete a newer trace.

#### Scenario: Export multiple epochs

- **WHEN** the user restarts after Stop and an earlier gesture callback arrives late
- **THEN** the summary coverage identifies the correct epoch and configuration, and obsolete callbacks cannot finish a newer gesture or alter its aggregates

### Requirement: Detailed workload and render attribution

Detailed recording SHALL attribute available workload and render evidence without exposing authored data.

#### Scenario: Capture workload and render stages

- **WHEN** a Detailed operation or nested render runs
- **THEN** the following rules apply:

    Detailed epochs SHALL capture available normalized hosted/direct-file mode, coarse browser engine and major version, OS family, viewport, device pixel ratio, locale, theme and coarse logical CPU/device-memory hints. Unavailable values are null; hints are not exact hardware specifications. Raw user agents, URLs, paths and device identities SHALL NOT be exported.

    Instrumented Albums operations SHALL record aggregate canonical project counts and known photo/Archive source sizes with coverage, available matched/displayed counts and operation viewport. Context SHALL refresh at relevant project/domain revision boundaries rather than scanning all canonical records on every interaction. Unknown sizes or counts SHALL NOT be interpreted as zero.

    Detailed operations SHALL retain available allowlisted action and render-path categories, parent sequence, and instrumented synchronous phases. Synchronous coverage and remainder SHALL be based on the union of covered synchronous intervals, not the sum of overlapping inclusive stages. Asynchronous waits, layout reads/writes, frame opportunities and native image observations SHALL NOT be represented as exact paint, decode or input latency. Frame opportunities SHALL be bounded/coalesced with observed, coalesced, canceled and unsupported coverage where applicable.

#### Scenario: Observe a nested render

- **WHEN** an instrumented Detailed operation includes overlapping phases
- **THEN** the export records available workload and phase evidence with union-based synchronous coverage and does not infer unavailable fields or paint

### Requirement: Albums Detailed media evidence

Albums SHALL observe existing preview activity without initiating additional image work.

#### Scenario: Collect preview lifecycle evidence

- **WHEN** a Detailed Albums recording observes mounted media
- **THEN** the following rules apply:

    The existing recorder SHALL observe already-mounted Albums images without initiating additional image work. Epoch summaries SHALL retain available load/error/cancel/skip outcomes, source category, observed dimensions/pixels and known source-byte coverage. Explicit decode, queue and generation timing SHALL come only from actual work; shared preview cache hits/misses/evictions, mounted previews, pending/running jobs and last/peak entry/encoded-byte gauges SHALL describe real resources when instrumented. Unavailable measurements remain null or omitted, not zero. Basic, inactive and excluded module paths SHALL NOT collect Detailed Albums image observations. Stop, Clear and epoch changes SHALL reject obsolete observations. Aggregate observed source bytes are not unique transfer size. Encoded/estimated decoded bytes are not resident memory. See [shared media presentation](../media-previews/spec.md) and the [recording protocol](../../../tests/README.md#performance-verification).

#### Scenario: An already mounted preview loads

- **WHEN** Detailed Albums observation is active and a preview completes
- **THEN** the observation reports measured outcome and available dimensions without starting extra image work or estimating resident browser memory

### Requirement: Artifact build identity

Diagnostics SHALL identify the loaded artifact when build identity is available.

#### Scenario: Resolve and export artifact identity

- **WHEN** a prepared or unprepared artifact is opened and its identity is displayed or exported
- **THEN** the following rules apply:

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
    their embedded identity on supported HTTP(S) origins; subsequent local
    edits are not detected. Runtime display/export SHALL NOT fetch Git or remote
    state. Metadata generation SHALL modify only the copied artifact, preserve
    geocoder configuration and existing publishing triggers, and never create
    tags or releases. Tag-only pushes do not trigger deployment. See the
    [Global settings specification](../global-settings/spec.md) for About display
    and copy behavior.

#### Scenario: Open a prepared artifact offline

- **WHEN** a prepared artifact is served by a local HTTP server or hosted over HTTP(S)
- **THEN** the displayed and exported identity describes the loaded build and does not fetch remote Git state

### Requirement: Archive Detailed evidence

Detailed Archive evidence SHALL distinguish supported presentation, workload and preview stages.

#### Scenario: Record Archive workload

- **WHEN** an Archive operation runs during a Detailed epoch
- **THEN** the following rules apply:

    Detailed Archive operations SHALL expose available allowlisted layout, presentation, full/partial/observation path, result and mounted structure counts and separated render stages. The existing epoch-scoped recorder SHALL aggregate bounded asynchronous image observation, explicit decode and thumbnail generation outcomes, timings and available dimensions, cache counters and gauges without retaining image identity or initiating additional image work. Unsupported/unavailable measurements remain absent. Stop/clear/replacement SHALL exclude obsolete completions. Basic/inactive/excluded scopes SHALL not collect Archive details. Native load elapsed and frame opportunities SHALL NOT be represented as pure decode or paint; long tasks remain page-wide in both selected-module and Entire application Detailed recordings where supported. Schema 3 remains backward compatible.

    Archive evidence SHALL retain the bounded current-epoch summary and allowlisted source categories. Mounted counts do not imply viewport visibility. Unimplemented instrumentation hooks are not evidence of an implemented cache; the same missing-value and memory distinctions as Albums apply.

#### Scenario: Observe Archive preview activity

- **WHEN** a qualifying Archive task finishes during the current Detailed epoch
- **THEN** only measured, bounded and anonymous preview and render evidence contributes to the current epoch; stale completions do not

### Requirement: Geneograph detailed interaction evidence

Geneograph SHALL report allowlisted action categories, actual work counters and available phase timings for instrumented editor and Sync paths. Reports SHALL preserve schema-3 compatibility and independent resource limits, identify unclassified refreshes, and keep inclusive nested timings separate.

#### Scenario: Observe a Detailed pointer gesture or wheel burst

- **WHEN** Detailed recording observes a gesture or an idle-separated wheel burst
- **THEN** one bounded aggregate trace reports handler duration and animation-frame callback gaps without per-event samples, coordinates, identifiers or authored text
- **AND** callback gaps describe observations without claiming missed frames, paint or input latency

#### Scenario: Attribute zoom layout cost

- **WHEN** Detailed diagnostics observe a changed Geneograph zoom
- **THEN** the existing inclusive `zoomLayout` span SHALL expose nested `zoomGeometry`, `zoomScrollWrite` (when assigning scroll) and `zoomScrollRead` timings
- **AND** these are synchronous JavaScript call durations including any browser work triggered by those calls, not independent browser layout or GPU timings; nested timings SHALL NOT be summed with their parent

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
