## Design Summary

### 1. Security Pins and Bundle Verification
- `dompurify@3.5.0` addresses `CVE-2026-0540` and all 21 `<=3.4.16` advisories.
- `pdfjs-dist@6.5.438` resolves `GHSA-hq66-cqwq-w95j` while preserving the existing `build/pdf.min.mjs`, `build/pdf.worker.min.mjs`, and `LICENSE` paths copied into `bin/vendor/pdfjs-dist/`. `archive-documents.js` keeps `isEvalSupported: false`.
- `build/vendor-globals.js` imports `'mammoth'` directly so `@rollup/plugin-node-resolve` (`browser: true`) + `@rollup/plugin-commonjs` resolve `./browser/unzip.js` and `./browser/docx/files.js` against the audited `node_modules/` versions (`@xmldom/xmldom@0.8.15`, `jszip@3.10.2`, `underscore@1.13.8`).
- Both DOCX preview consumers call `sanitizeImportedDocumentHtml(html)` in `src/modules/archive/archive-documents.js`, enforcing `USE_PROFILES: { html: true }`, `FORBID_TAGS: ['iframe', 'object', 'embed', 'form']`, and `FORBID_ATTR: ['href', 'target']`.

### 2. Complete Notices & GPL Byte Parity
- `rollup-plugin-license` captures bundled modules, but cannot inspect files copied via `RUNTIME_ASSETS` (`maplibre-gl`, `pdfjs-dist`, `elkjs`) or comment headers stripped from precompiled CSS/headers.
- `rollup.config.js` appends an idempotent supplemental notice section built from `node_modules/<pkg>` license files and `build/supplemental-notices/` after `rollup-plugin-license` emits `bin/THIRD-PARTY-NOTICES.txt`.
- `verifyOutput()` checks byte-for-byte equality across `LICENSE.txt`, `src/LICENSE.txt`, and `bin/LICENSE.txt`, and verifies every direct production package in `package.json` has a `Name: <pkg>` notice block in `bin/THIRD-PARTY-NOTICES.txt`.

### 3. Build Minification, Watch Mode & Hardened Shell Parsing
- `@rollup/plugin-terser` (`1.0.2`) runs ahead of `rollup-plugin-license` so third-party code is minified while `rollup-plugin-license` attaches the GPL banner and external `vendor.bundle.js.map` stays intact.
- `buildStart()` calls `watchTree()` over `src/`, `build/supplemental-notices/`, `LICENSE.txt`, `package.json`, and `VENDOR_CSS`; watch rebuilds prune stale `bin/` outputs via `pruneStaleOutput()` rather than deleting `bin/` mid-serve, whereas one-shot builds cleanly remove and rebuild `bin/`.
- `readShell()` strips single- and multi-line HTML comments line-by-line before rejecting multiline/multi-tag script/stylesheet declarations, duplicate script entries, missing `vendor.bundle.js`, or any `node_modules` path.
