# Build and release

How to run the prototype locally, how the published prototype is built and deployed, and how a build identifies itself. For what the build produces and how `src/` maps to `bin/`, see the [source map](source-map.md); for checks, see [build identity verification](../tests/README.md#build-identity-verification).

## Run locally

```sh
npm ci              # install the pinned libraries and build tools
npm run build       # produce the self-contained bin/
npm run serve:bin   # serve bin/ on port 8000
```

Then open `http://127.0.0.1:8000/`. Always serve `bin/` over HTTP(S): opening `bin/index.html` from disk is not supported, and `src/` is not a runnable page on its own. `npm run build:watch` rebuilds on source changes. `npm test` runs every maintained check; see the [test protocol](../tests/README.md).

## Pages deployment

The Pages workflow runs `npm ci` and `npm run build`, writes the Git-derived build identity and the public geocoder tokens into `bin/`, and publishes `bin/` on eligible pushes to `default`, including catalog and Fink configuration changes. Pull requests into `default` run read-only catalog, build and regression checks without deploying.

## Visit counting

The hosted demo at `https://demo.geneograph.com` counts page loads with Cloudflare Web Analytics, without cookies, browser storage or a consent step. `src/core/analytics.js` holds the public beacon token and loads `beacon.min.js` with `spa: false` only on that origin's entry page, so GitHub Pages default URLs, `npm run serve:bin` and other local or test builds send nothing. Cloudflare reports page views, referrers, countries, browsers and load performance; there are no custom events, and no workspace action, entered text, file contents, place search or name is sent.

The address can carry user data only in a query string or fragment. The demo's only address change is startup removing `?lang=`, so the loader waits for `DOMContentLoaded`, after that cleanup, and then skips any page whose address still has a query string or fragment (for example an unsupported `?lang=` value) or whose referrer carries one. The [privacy policy](https://geneograph.com/legal/#privacy) on the GeneoGraph website describes this counting.

After a deployment, open `https://demo.geneograph.com/?lang=en` with the browser's network tools: the address changes to `https://demo.geneograph.com/` and the page loads `static.cloudflareinsights.com/beacon.min.js` once and sends its page-view report to `cloudflareinsights.com/cdn-cgi/rum`, which carries no query string. No Cloudflare request appears at `http://127.0.0.1:8000/`. `node tests/diagnostics/test-visit-analytics.cjs` checks the loader's origin, address and referrer rules.

## Build identity

The Pages build generates `bin/build-info.js` from its checked-out Git commit.
Create milestone tags in the form `vMAJOR.MINOR.PATCH` (no leading zeroes in
components). The nearest reachable valid tag is chosen by the smallest
`git rev-list --count refs/tags/<tag>..HEAD` distance; ties choose the highest
numeric version. Annotated and lightweight tags both work. An exact tag
displays the release version; later commits display, for example,
`1.6.0-dev.141`. About displays and copies a single version/build string,
for example `1.6.0-dev.141-41e31c3` (or `1.6.1-96219dd` for a tagged
release); Diagnostics exports the full revision and channel.
Without a reachable tag the artifact is a development build with a known
revision but no release version. These labels identify builds, not release
ordering guarantees.

Unprepared source checkouts show Local development build and unknown revision.
A prepared static artifact retains its embedded identity on HTTP(S); subsequent local edits are not detected. About and Diagnostics
use the same immutable metadata without fetching GitHub. For a deliberately
prepared local artifact, a maintainer may run `npm run build` and then
`node scripts/generate-build-info.cjs bin/build-info.js` from a complete Git
checkout. Do not overwrite the tracked fallback.
The generator requires complete Git history; deployment fails rather than
publishing misleading metadata if Git identity cannot be determined.

Creating a tag alone does not trigger the current Pages workflow. It will be
reflected on the next eligible default-branch deployment of a revision that
can reach it; to publish that exact tagged commit as a release, the eligible
deployment must build that commit after its tag exists. No trigger or
automatic tag/release policy is changed.
