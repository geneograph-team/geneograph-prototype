## Why

`gedcom-import.js` was one 5,070-line classic script, and its mapper was a single 1,396-line function. Every stage change re-entered the whole file (CR-013), and the 453-line dialog binder mixed staging, downloads and submission (CR-015).

## What Changes

Split the importer along its existing responsibilities without changing import results, strings or dialog behavior. Mapping becomes an orchestrator over stages that share one context object, and the dialog becomes small units over one dialog state object. The `gedcom-import` capability requirements are unchanged, so this change has no delta specs.

## Non-goals

No format, record, warning, report, localization or UI changes. No shared upload-staging rewrite: the dialog already reuses `createUploadProgress`.
