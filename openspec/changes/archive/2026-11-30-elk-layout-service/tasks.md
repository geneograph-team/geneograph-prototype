## Tasks
- [x] Add `src/vendor/elkjs-0.12.1/layout-worker.js` and always-measured `src/vendor/elkjs-0.12.1/layout.html`.
- [x] Implement `src/shared/elk-layout-service.js` (`ElkLayoutError`, `createElkLayoutService`, `requestElkLayout`, `disposeElkLayoutService`) with Worker-first auto selection, reusable iframe fallback, serialized lane, per-owner supersession, `AbortSignal` cancellation, timeouts, and disposal.
- [x] Wire `shared/elk-layout-service.js` into `src/index.html` and `src/modules/family-tree/tree-elk-layout.js` (`AbortController` + `requestElkLayout`), removing `calculateLocalElkGraph`.
- [x] Extend `src/core/application-performance.js` `passTimings` with allowlisted `transport` (`worker`|`frame`) and `queueMs`.
- [x] Add deterministic service tests (`tests/shared/test-elk-layout-service.cjs`), real-bundle placement parity & multi-consumer tests (`tests/shared/test-elk-layout-parity.cjs`), and update `test-tree-recent-layouts.cjs` & `test-application-performance.cjs`.
- [x] Reconcile `doc/source-map.md` and `doc/design-document.md`.
- [x] Complete Founder Browser QA (hosted Worker responsiveness/cancel/telemetry + direct `file://` frame fallback + parity) and archive change after acceptance (#534).
