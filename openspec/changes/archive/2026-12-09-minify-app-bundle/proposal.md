## Why

`bin/app.js` was published as a 10.2 MB unminified concatenation with no source map, while `vendor.bundle.js` was already minified (#713).

## What Changes

- `npm run build` minifies the concatenated classic scripts with `terser` and writes `bin/app.js.map`, which maps back to the `src/` files with their contents embedded.
- Top-level names are not mangled, because every classic script shares them. Function and class names are kept, so stack traces stay readable without the map.
- `npm run build:watch` keeps the readable concatenation and writes no map, so rebuilds on edit stay fast.
- `terser` 5.51.4, already installed through `@rollup/plugin-terser`, is pinned as a direct dev dependency because the build now imports it.
- The Whiskerfield board asset and the stress data stay in `app.js`. Loading them as separate scripts would change the shell's load order for a caching gain that has not been measured as a problem.

## Impact

- Build: `rollup.config.js`, `package.json`, `package-lock.json`. The Pages workflow is unchanged; it publishes `app.js.map` along with the rest of `bin/`.
- Docs: README build outputs and the source map.
