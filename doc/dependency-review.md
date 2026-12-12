# Dependency review

This page owns how third-party browser libraries are reviewed, the current advisory dispositions and how third-party notices are produced. Library pins live in `package.json`; bundling is described in the [source map](source-map.md).

## Review policy

Review third-party changes cleanly without blind upgrades or `npm audit fix --force`:

1. Run `npm audit --json` and `npm audit --omit=dev --json`; map each advisory to installed lockfile versions, actual shipped bundle/asset paths in `bin/`, browser reachability, and targeted remediation.
2. Bundle `mammoth` through its normal package entry (not precompiled `mammoth.browser.js`) so `@xmldom/xmldom`, `jszip`, and `underscore` resolve to the audited lockfile pins, and sanitize imported DOCX HTML in both Archive and Resource Picker through `DOMPurify.sanitize`.
3. Keep exact `package.json` pins and verify `npm ci`, `npm run build`, `bin/THIRD-PARTY-NOTICES.txt`, and `DOMPurify`/PDF/DOCX checks before accepting updates.

## Advisory dispositions

- `dompurify` at `3.5.1` (`3.5.0` resolved `CVE-2026-0540` and published bypass advisories `<=3.4.16`; `3.5.1` is the current patch release).
- `mammoth` `1.13.1` and `papaparse` `5.7.1` are current releases with no published advisories (checked 11 December 2026). `read-excel-file` `9.3.26` (MIT, with its `fflate` dependency) is the current release with no published advisories (checked 11 December 2026); the browser build uses its single-threaded entry, so no worker code ships. Mammoth `1.13.1` moves its command-line `argparse` dependency to `3.0.4`, which is not part of the browser bundle.
- `pdfjs-dist` upgraded to `6.5.438` (resolves `GHSA-hq66-cqwq-w95j`; Archive viewer continues passing `isEvalSupported: false`).
- `quill` remains pinned at `2.0.3`: `GHSA-v3m3-f69x-jf25` (Low, XSS via HTML export / `getSemanticHTML()`) is unreachable in GeneoGraph because Notes store and render `quill-delta-v1` exclusively and never invoke HTML export; accepted as residual risk.
- `jspdf` `4.2.1` and `svg2pdf.js` `2.9.0` (both MIT) write canvas PDFs (#866) and have no published advisories (checked 12 December 2026). They load through `loadPdfWriter()` when a PDF is exported. jsPDF's optional HTML and SVG helpers (`html2canvas`, `canvg`) are built as separate chunks that the app never requests.

## Third-party notices

Third-party libraries install from npm at the `package.json` pins. `npm run build` generates `bin/THIRD-PARTY-NOTICES.txt` from the bundled graph plus `build/supplemental-notices/` for copied runtime assets (`maplibre-gl` including its 16 bundled dependencies, `pdfjs-dist`, `elkjs`) and upstream precompiled headers (`quill`), and copies per-package license/notice files into `bin/vendor/`. The Inter TTF files for PDF export ship unmodified with their SIL Open Font License in `assets/export-fonts/`. The public repository and its deployment history provide source access; an exact deployed-revision check remains required before distribution acceptance.
