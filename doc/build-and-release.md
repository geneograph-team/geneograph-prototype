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

## Demo analytics

The hosted demo at `https://demo.geneograph.com` measures use without cookies, browser storage or a consent step. `src/core/analytics.js` owns both services, their public tokens and the address rules, and loads them only on that origin's entry page, so GitHub Pages default URLs, `npm run serve:bin` and other local or test builds send nothing. No name, note, place, file content, search text or other entered value is sent.

- **Visit counting:** Cloudflare Web Analytics loads `beacon.min.js` with `spa: false` and reports page views, referrers, countries, browsers and load performance.
- **Usage events:** PostHog EU Cloud (project token `phc_…`, write-only and public by design) receives only the events in `USAGE_EVENTS`, each property limited to a fixed list of values; `trackUsageEvent()` rejects any other event, property or value.
- **Heatmaps:** PostHog heatmap batches (`$$heatmap`) carry pointer positions only: click, rage-click and pointer-rest coordinates, which include the page scroll offset, whether the target was fixed, and the point type. They carry no element text, attributes or input values. Scroll-depth maps are not collected, because page-leave events are off.

| Event | Sent when | Property |
| --- | --- | --- |
| `demo_opened` | PostHog has loaded on the demo | — |
| `sample_project_opened` | The Whiskerfield sample project is opened | — |
| `view_switched` | An open project shows another workspace module | `view`: `projects`, `family_tree`, `people`, `albums`, `archive`, `notes`, `places`, `geneograph`, `publish` |
| `file_imported` | A GEDCOM import or `.ggboard` board import completes | `format`: `gedcom`, `ggboard` |
| `board_exported` | A board is exported as an editable file, image or PDF | `format`: `ggboard`, `png`, `pdf`, `svg` |
| `language_changed` | The interface language changes | `language`: `en`, `ru`, `uk` |
| `error_shown` | An import or export failure is shown | `code`: `gedcom_import_failed`, `board_import_failed`, `board_export_failed`, `image_export_failed` |

PostHog comes from the pinned `posthog-js` package. `build/vendor-globals.js` exposes its no-external build (`posthog-js/no-external`, which never fetches further PostHog scripts) as `loadPostHog()`, so Rollup emits it as its own vendor chunk (about 467 KB, 140 KB gzipped) that is downloaded from the demo itself only after the address checks pass. The browser contacts no PostHog host except `https://eu.i.posthog.com`, where events are sent. Its licence is listed in `bin/THIRD-PARTY-NOTICES.txt` with the other bundled packages. The client runs with `cookieless_mode: 'always'`, `persistence: 'memory'` and `person_profiles: 'never'`; autocapture, page views and page leaves, dead clicks, exceptions, performance, session recording, surveys, product tours, conversations, web experiments, feature flags, remote configuration and further PostHog scripts are off, and `mask_all_text` and `mask_all_element_attributes` are on. Its `before_send` hook drops every PostHog event other than the listed ones and `$$heatmap`, removes person properties, strips the query string and fragment from every URL value (`$current_url`, `$referrer`, initial and session-entry URLs) and from heatmap URLs, and keeps only coordinates, the fixed flag and the type in heatmap points. The PostHog project itself has cookieless mode, IP discarding and heatmaps on and autocapture, session replay, surveys and exception autocapture off; cookieless events are dropped if the project setting is off.

The address can carry user data only in a query string or fragment. The demo's only address change is startup removing `?lang=`, so the loader waits for `DOMContentLoaded`, after that cleanup, and then skips any page whose address still has a query string or fragment (for example an unsupported `?lang=` value) or whose referrer carries one. Events raised before that decision wait in a short in-memory queue and are discarded when analytics does not load. The [privacy policy](https://geneograph.com/legal/#privacy) on the GeneoGraph website describes the counting, the usage events and the heatmaps.

After a deployment, open `https://demo.geneograph.com/?lang=en` in a private window with the browser's network tools:

1. The address changes to `https://demo.geneograph.com/`. The page loads `static.cloudflareinsights.com/beacon.min.js` once and sends its page-view report to `cloudflareinsights.com/cdn-cgi/rum`, which carries no query string.
2. It loads the `vendor/chunks/module.no-external-….js` chunk from the demo and sends batches to `eu.i.posthog.com/e/`, with no request to `eu-assets.i.posthog.com`, no `/flags` or `/array/…/config` request and no PostHog script. Open the sample project, switch views, change the language and click around the board for a few seconds; the batches contain `demo_opened`, `sample_project_opened`, `view_switched`, `language_changed` and `$$heatmap`, with `distinct_id` `$posthog_cookieless`, `$cookieless_mode` true and URLs without parameters.
3. Application storage shows no cookie for the demo, PostHog or Cloudflare and no `ph_` or PostHog key in local or session storage; the demo's own `geneograph.` keys are unrelated to analytics.
4. In PostHog (project 395356, EU), the events appear in Activity within a few minutes and click and pointer data appears under Heatmaps for `https://demo.geneograph.com/`.

No Cloudflare or PostHog request appears at `http://127.0.0.1:8000/`. `node tests/diagnostics/test-demo-analytics.cjs` checks the origin, address and referrer rules, the PostHog settings, the event and property list, its call sites and the sanitised payloads.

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
