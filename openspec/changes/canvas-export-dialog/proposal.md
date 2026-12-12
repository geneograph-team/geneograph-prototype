## Why

Issue #866: canvas export was split between a small menu and a separate image dialog, and neither showed the result. The founder asked for one clear, visual dialog, and for PDF.

## What Changes

- One Export canvas dialog replaces the export menu and the image dialog. It has a preview on the left and a format list on the right, each format with a coloured icon, plain name, file type and purpose.
- The chosen format is prepared once. The preview shows that file, and Export downloads the same file. The editable file shows a summary of its contents.
- The dialog opens on the last exported format, and on PNG the first time.
- PDF follows in later steps: Canvas size and Fit to paper, then Split into pages.

## Decisions

Founder, 12 Dec 2026: live preview with a list (mockup B); last used format, PNG at first; PDF with Canvas size, Fit to paper and Split into pages; trial jsPDF with svg2pdf.js. The dependency is added only after the founder approves the trial PDFs and their cost.

## Impact

`geneograph-export-dialog.js` (new), `geneograph-export.js`, `geneograph-board-files.js`, the toolbar, the product tour's export step, `geneograph` catalogs. The `.ggboard` format and the PNG and SVG output do not change.
