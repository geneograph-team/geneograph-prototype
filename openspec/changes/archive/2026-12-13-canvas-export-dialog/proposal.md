## Why

Issue #866: canvas export was split between a small menu and a separate image dialog, and neither showed the result. The founder asked for one clear, visual dialog, and for PDF.

## What Changes

- One Export canvas dialog replaces the export menu and the image dialog. It has a preview on the left and a format list on the right, each format with a coloured icon, plain name, file type and purpose.
- The chosen format is prepared once. The preview shows that file, and Export downloads the same file. The editable file shows a summary of its contents.
- The dialog opens on the last exported format, and on PNG the first time.
- PDF exports the canvas as vector pages: Canvas size, Fit to one page, or Split into pages, on A4, A3 or Letter.

## Decisions

Founder, 12 Dec 2026: live preview with a list (mockup B); last used format, PNG at first; PDF with Canvas size, Fit to paper and Split into pages; trial jsPDF with svg2pdf.js. The founder approved jsPDF, svg2pdf.js and the Inter font files after the trial, loaded only when a PDF is exported.

Founder, 13 Dec 2026, after the format review: exports include item shadows at canvas strength, use Inter in PNG and SVG, keep note links clickable in PDF, leave out the hint in empty notes, and offer the background pattern as an option that is off by default.

## Impact

`geneograph-export-dialog.js` and `geneograph-export-pdf.js` (new), `jspdf`, `svg2pdf.js` and `assets/export-fonts/`, `geneograph-export.js`, `geneograph-board-files.js`, the toolbar, the product tour's export step, `geneograph` catalogs. The `.ggboard` format does not change. A later review of the exported files against the canvas restored note text sizes, photo crops, photo borders and name spacing, and gave notes on large canvases their full layout.
