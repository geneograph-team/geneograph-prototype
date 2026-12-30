# Prototype legal notices

## Purpose

Define access to localized notices, distributed licenses and provider attribution, and cookieless analytics on the hosted demo.

## Requirements

### Requirement: Accessible prototype licensing and data-use information

The prototype SHALL provide accessible localized links to legal notices and retain applicable distributed license files and contextual credits.

#### Scenario: Review prototype legal information

- **WHEN** a user opens About or accesses distributed license notices
- **THEN** the following rules apply:

    The GeneoGraph website SHALL provide the shared user-facing privacy and licensing notices for the website and prototype. Settings → About SHALL link to the appropriate localized website privacy and license sections without duplicating the legal document in the prototype. Original distributed license files, upstream bundled-dependency notices, and the first-party proprietary license text SHALL remain available with the prototype, and documented advisory dispositions SHALL be recorded alongside dependency pins. Notices SHALL distinguish first-party software from third-party components and assets, retain applicable original license terms and explain browser-local research and external requests. Contextual provider and map credits SHALL remain in the prototype.

#### Scenario: Open notices from the prototype

- **WHEN** a user follows the Privacy policy or Open-source licenses link in Settings → About in either supported language
- **THEN** the corresponding website Legal section opens in a new tab in that language
- **AND** the prototype remains open with its state unchanged.

#### Scenario: Serve the built prototype over HTTP(S)

- **WHEN** the built `bin/` is served over HTTP(S), locally or hosted
- **THEN** original license files are included in the distribution; opening it through a local file URL is unsupported
- **AND** the website notice links are external and require network access.

#### Scenario: Build verifies license parity and notice coverage

- **WHEN** `npm run build` produces `bin/`
- **THEN** `bin/LICENSE.txt` matches repository and source-tree `LICENSE.txt` byte-for-byte
- **AND** `bin/THIRD-PARTY-NOTICES.txt` includes both bundled Rollup packages and supplemental runtime/header notices (`maplibre-gl` with bundled sub-notices, `pdfjs-dist`, `elkjs`, and `quill` header attribution).

### Requirement: Visible notice that changes are not kept

The top bar SHALL show the notice "Changes are not kept" at all times, on the start page and in every module of every project. Activating it SHALL explain that projects and changes last only until the browser tab is reloaded or closed. Where the module tabs or a phone leave little room, the notice SHALL fold to its icon and keep its accessible name.

#### Scenario: Read what happens to changes

- **WHEN** a user activates the notice in any module
- **THEN** a popover SHALL say that reloading or closing the tab deletes projects and changes

### Requirement: Cookieless visit counting on the hosted demo

The hosted demo SHALL count page loads with Cloudflare Web Analytics on `https://demo.geneograph.com` only, without cookies, browser storage or a consent step. It SHALL NOT send workspace actions, entered text, file contents, place searches or names, and SHALL NOT send an address or referrer that carries a query string or fragment.

#### Scenario: Open the hosted demo

- **WHEN** a user opens the demo entry page on `https://demo.geneograph.com`, with or without a supported `?lang=` value
- **THEN** after startup removes `?lang=` from the address, the page loads the Cloudflare beacon once with `spa: false`
- **AND** no workspace action or entered data is sent.

#### Scenario: Other hosts or addresses with parameters

- **WHEN** the demo runs on another origin, such as a GitHub Pages default URL or a local server, or its address or referrer still carries a query string or fragment
- **THEN** neither the Cloudflare beacon nor PostHog is loaded and no usage event is sent.

### Requirement: Cookieless usage events on the hosted demo

On the same origin and address rules as visit counting, the hosted demo SHALL send to PostHog EU Cloud, without cookies or browser storage, only these usage events: `demo_opened`, `sample_project_opened`, `view_switched` (`view`), `file_imported` (`format`), `board_exported` (`format`), `language_changed` (`language`) and `error_shown` (`code`), each property limited to a fixed list of values.

#### Scenario: Use the sample project on the hosted demo

- **WHEN** a user opens the sample project, switches views, imports or exports a board or GEDCOM file, changes the language or sees an import or export failure
- **THEN** the matching listed event is sent with its fixed property value only
- **AND** no cookie or PostHog storage entry is created.

### Requirement: Usage events carry no entered data

The hosted demo SHALL reject any usage event, property or value outside the listed ones, SHALL NOT send names, notes, places, file contents, search text, entered values, element text or attributes, and SHALL strip query strings and fragments from every URL it sends. Autocapture, heatmaps, page views, session recording, surveys, exception capture and feature flags SHALL be off.

#### Scenario: Unlisted data

- **WHEN** code passes an unlisted event, property or value, or PostHog produces any other event
- **THEN** it is not sent.

### Requirement: Bundled usage SDK

The SDK SHALL be the pinned, bundled `posthog-js` build that loads no external scripts, fetched from the demo only after the address checks pass, so the browser contacts no PostHog host other than the event endpoint.

#### Scenario: Load the usage SDK

- **WHEN** the demo's address passes the checks
- **THEN** the browser fetches the SDK from the demo and contacts only the PostHog event endpoint
- **AND** when the checks fail, the SDK is not fetched.
