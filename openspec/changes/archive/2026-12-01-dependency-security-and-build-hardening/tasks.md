## Tasks

- [x] Measure pre-edit baseline bundle/map/notices sizes and VM parse time
- [x] Update `package.json` / `package-lock.json` pins (`dompurify@3.5.0`, `pdfjs-dist@6.5.438`, `@rollup/plugin-terser@1.0.2`, `private: true`, keep `test`), switch `build/vendor-globals.js` to normal `mammoth` entry, and verify `npm audit` + browser-VM DOCX conversion
- [x] Unify strict DOCX HTML sanitization (`sanitizeImportedDocumentHtml`) across `src/modules/archive/archive-documents.js` and `src/shared/resource-picker-media.js`
- [x] Restore upstream `build/supplemental-notices/`, append runtime/header notices cleanly to `bin/THIRD-PARTY-NOTICES.txt`, copy `maplibre-gl/BUNDLED-NOTICES.txt`, and enforce GPL parity + dependency notice completeness in `verifyOutput()`
- [x] Harden `rollup.config.js` watch mode, `@rollup/plugin-terser` minification, and `readShell()`/`planShell()` validation; update `.github/workflows/deploy-prototype.yml` push path filters
- [x] Update `README.md`, `doc/source-map.md`, OpenSpec, add `tests/archive/test-docx-sanitization.cjs`, and verify clean/repeated builds, `build:watch`, `npm audit`, and automated regression suites
- [x] Founder browser QA across Archive (PDF/DOCX/CSV), Notes (Quill), Family Tree (ELK worker/`file://`), Geneograph (Pixi/fallback/PNG), Places (MapLibre/`file://`), and Settings → About / local notices

- [x] Targeted real-browser DOCX security verification against production sanitizer and generated bundle
- [x] Founder accepts pins, residual Quill risk, deployment path filters and closure; external website reconciliation excluded from #553

## Acceptance — 1 Dec 2026

Implementation reviewed at [0ce80ff](https://github.com/geneograph-team/geneograph-prototype/commit/0ce80ff88fbaa55ea12c23c669b7d8340e83af74). [Developer report](https://github.com/geneograph-team/geneograph-prototype/issues/553#issuecomment-7317336791) records clean install, repeated builds, watch harness, targeted regressions, localization and OpenSpec change validation. Independent review verified source and lockfile, both DOCX call sites, and successful [Pages deployment](https://github.com/geneograph-team/geneograph-prototype/actions/runs/46690473272); npm ci reported one low advisory and no high/moderate findings. The low Quill HTML-export advisory is documented as not reached by current Delta-based workflows; this is not a comprehensive security audit.

[Local security verification](https://github.com/geneograph-team/geneograph-prototype/issues/553#issuecomment-7317913973): Chromium 158 on Windows, bundled DOMPurify 3.5.0, all ten real-browser assertions passed; ordinary HTML and supported embedded image fixture preserved, actual Mammoth sample conversion retained 676 text characters and three headings. Both preview paths use the production sanitizer and disable Mammoth external file access. Path equivalence checked by inspection and regression, not automated malicious DOCX UI clicks. Founder separately confirmed all-module browser QA and direct-file compatibility, approved the deployment filters and accepted closure. External website reconciliation is outside this issue; the localized website-link contract remains unchanged. VM compile timing (34.73 to 23.09 ms) is not measured browser startup. No additional runtime change required.

Canonical specs retain verified current behavior; dependency pins and advisory dispositions remain in package manifests and README. The historical proposal and deltas are preserved; their claim that commented node_modules references fail is not promoted (shell parsing ignores comments, final artifact check rejects remaining literal references).
