## Tasks

- [x] Measure pre-edit baseline bundle/map/notices sizes and VM parse time
- [x] Update `package.json` / `package-lock.json` pins (`dompurify@3.5.0`, `pdfjs-dist@6.5.438`, `@rollup/plugin-terser@1.0.2`, `private: true`, keep `test`), switch `build/vendor-globals.js` to normal `mammoth` entry, and verify `npm audit` + browser-VM DOCX conversion
- [x] Unify strict DOCX HTML sanitization (`sanitizeImportedDocumentHtml`) across `src/modules/archive/archive-documents.js` and `src/shared/resource-picker-media.js`
- [x] Restore upstream `build/supplemental-notices/`, append runtime/header notices cleanly to `bin/THIRD-PARTY-NOTICES.txt`, copy `maplibre-gl/BUNDLED-NOTICES.txt`, and enforce GPL parity + dependency notice completeness in `verifyOutput()`
- [x] Harden `rollup.config.js` watch mode, `@rollup/plugin-terser` minification, and `readShell()`/`planShell()` validation; update `.github/workflows/deploy-prototype.yml` push path filters
- [x] Update `README.md`, `doc/source-map.md`, OpenSpec, add `tests/archive/test-docx-sanitization.cjs`, and verify clean/repeated builds, `build:watch`, `npm audit`, and automated regression suites
- [ ] Founder browser QA across Archive (PDF/DOCX/CSV), Notes (Quill), Family Tree (ELK worker/`file://`), Geneograph (Pixi/fallback/PNG), Places (MapLibre/`file://`), and Settings → About / local notices
