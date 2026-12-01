# Tasks

## 1. Bundle entry and shell

- [x] 1.1 Import D3, PixiJS, Quill, DOMPurify, PapaParse, mammoth and html-to-image in `build/vendor-globals.js` and publish the classic globals the prototype expects.
- [x] 1.2 Remove every `../node_modules/` script and stylesheet tag from `src/index.html`; link the generated `vendor.css` and `vendor.bundle.js` instead.
- [x] 1.3 Concatenate the classic application scripts in shell order into `app.js` and generate `vendor.css` from the MapLibre and Quill packages.

## 2. Runtime assets

- [x] 2.1 Copy the PDF.js and MapLibre ES modules with their workers, and the ELK bundle, to `bin/vendor/<package>/` with their license files.
- [x] 2.2 Rewrite the single `VENDOR_BASE` declaration and the ELK wrapper references so the copied files resolve inside the artifact.

## 3. Guard rails and deployment

- [x] 3.1 Fail the build when `src/index.html` reintroduces a `../node_modules/` tag.
- [x] 3.2 Fail the build when the generated shell or application bundle still references `node_modules`, or when a local reference is missing.
- [x] 3.3 Run `npm ci`, `npm run build`, the build-info generator, token injection and Pages publication from the same workflow.

## 4. Verification

- [x] 4.1 Run the maintained regression suite, the project-data and GEDCOM contract checks, and the localization catalog check.
- [x] 4.2 Render the built page in headless Chrome from `file://` and confirm the modules render with no unhandled script errors.
- [x] 4.3 Founder visual parity and interaction QA in the browser; the founder reported the built artifact verified.
