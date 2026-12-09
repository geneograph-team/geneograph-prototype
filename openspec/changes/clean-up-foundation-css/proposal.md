## Why

`src/core/foundation.css` loads before every module stylesheet, so it needs `!important` to win over them. Many of its `!important` declarations and selectors no longer had a consumer or a competing rule (CR-008, #698).

## What Changes

- Remove `!important` where the cascade already decides:
  - The mobile trigger `[hidden]` rule. The tablet trigger rules gain `:not([hidden])`.
  - The mobile-open inspector toggle rule.
- Delete 21 selector groups that a consumer scan of the JS, HTML and other stylesheets found unused.
- Move the Notes collection form field rules to `modules/notes/browser-editor.css`.
- Document the four remaining `!important` guards outside the accepted mobile and tablet drawer blocks.

## Non-goals

No visual redesign, no reformatting, and no changes to the accepted drawer exception, tokens or the Projects layout.
