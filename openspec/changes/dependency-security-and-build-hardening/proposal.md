## Why

Follow up on the post-#544 dependency, licensing, and Rollup build review (#553) before broader user testing: remediate published security advisories (`dompurify`, `pdfjs-dist`), eliminate Mammoth's stale precompiled embedded dependencies (`@xmldom/xmldom@0.8.6`, `jszip@3.7.1`, `underscore@1.13.1`), enforce strict DOCX preview sanitization across both consumers, restore complete shipped third-party notices and GPL parity verification, and harden Rollup watch mode, bundle size minification, shell parsing, and deploy path filters.

## What Changes

- **Security pins, Mammoth lockfile bundling, and DOCX sanitization:**
  - Pin `dompurify@3.5.0`, `pdfjs-dist@6.5.438`, and devDependency `@rollup/plugin-terser@1.0.2` in `package.json` / `package-lock.json` (`private: true`, unused `main` removed, default `test` placeholder preserved). Document `quill@2.0.3` `GHSA-v3m3-f69x-jf25` as unreachable/accepted residual risk.
  - Switch `build/vendor-globals.js` from `mammoth/mammoth.browser.js` to normal package entry `mammoth` so Rollup resolves `@xmldom/xmldom`, `jszip`, and `underscore` from the audited lockfile.
  - Extract shared `sanitizeImportedDocumentHtml(html)` in `src/modules/archive/archive-documents.js` so both Archive and `src/shared/resource-picker-media.js` sanitize DOCX HTML with identical `FORBID_TAGS` and `FORBID_ATTR: ['href', 'target']`.
- **Reconciled distributed notices & GPL parity:**
  - Add upstream `build/supplemental-notices/` (MapLibre 16-dependency `BUNDLED-NOTICES.txt` and Quill upstream header copyright) without restoring vendored JS.
  - Append `maplibre-gl`, `pdfjs-dist`, `elkjs`, and `quill-upstream-header` notices cleanly to `bin/THIRD-PARTY-NOTICES.txt`, copy `maplibre-gl/BUNDLED-NOTICES.txt` to `bin/vendor/maplibre-gl/`, and assert `LICENSE.txt` / `src/LICENSE.txt` / `bin/LICENSE.txt` byte-parity and dependency notice coverage in `verifyOutput()`.
- **Build hardening, workflow & tests:**
  - Add `@rollup/plugin-terser` minification preserving the GPL banner and external sourcemap, `this.addWatchFile(...)` watch registration across `src/` and supplemental notices, and hardened comment/syntax checks in `readShell()` / `planShell()`.
  - Add `.node-version`, `.npmrc`, and `.nvmrc` to `.github/workflows/deploy-prototype.yml` push path filters.
  - Update `README.md`, `doc/source-map.md`, and add `tests/archive/test-docx-sanitization.cjs`.

## Impact

- Clears all high and moderate `npm audit` findings in production and dev dependencies.
- Shrinks `bin/vendor.bundle.js` raw (`4.10 MB → 1.60 MB`) and gzip (`884 KB → 475 KB`) payloads while keeping external sourcemaps and clean classic globals.
- Preserves direct `file://` opening and adds no runtime frameworks or backends.
