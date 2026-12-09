## Why

Founder QA found that upload rejections disappear when more files are chosen (#645) and that Add photos, person photo upload and Archive Add files show errors in three different styles and places (#684).

## What Changes

- One shared error log and error box in `shared/upload-staging.js`, used by Albums Add photos, the shared resource-picker photo upload and Archive Add files; the Geneograph image picker uses the same box.
- Rejections persist for the dialog session and list each file once with its localized reason; the box sits between the dropzone and the staged tiles.
- Photo validation reasons no longer repeat the file name, and two English-only read errors are localized.

## Impact

Upload dialogs only; validation policy, staged drafts and commit behavior are unchanged.
