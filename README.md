# GeneoGraph prototype

**The interactive demo of GeneoGraph, the genealogy research workspace.**

GeneoGraph brings a family tree, people, photographs, documents, sources,
notes and places together in one connected research project. Its visual
board, Geneograph, lets you arrange that material freely and explore how
people and evidence connect, including the relationships you are not yet
sure about.

This repository holds the interactive prototype.

- **Try it:** the [interactive demo](https://geneograph-team.github.io/geneograph-prototype/)
  runs in your browser, with no account required.
- **Website:** [geneograph.com](https://geneograph.com/)
- **Stay in touch:** join the
  [Research Group](https://geneograph.com/#research-group) or
  [contact us](https://geneograph.com/contact/).

## Status

GeneoGraph is in early development. The demo is a static browser prototype
built around a fictional sample family; it shows where the product is
heading, not a finished release. There is no account or backend: you can
create and edit projects, but your changes stay in the browser and are not
saved to a durable database. The interface is available in English and
Russian.

## Run locally

```sh
npm ci              # install the pinned libraries and build tools
npm run build       # produce the self-contained bin/
npm run serve:bin   # serve bin/ on port 8000
```

Then open `http://127.0.0.1:8000/`. Always serve `bin/` over HTTP(S):
opening `bin/index.html` from disk is not supported, and `src/` is not a
runnable page on its own. `npm run build:watch` rebuilds on source changes.

## Development

- `src/` is the source tree: `core/` for the shell, state and configuration,
  `modules/` for features, `shared/` for reusable controls, `seed/` for the
  sample records. `src/index.html` sets the script and stylesheet order.
- `locales/` holds the translation catalogs; `build/` and `rollup.config.js`
  bundle everything, with third-party libraries from npm, into `bin/`, which
  is generated and ignored by Git.
- `npm test` runs every maintained check; `npm test -- <filter>` runs only
  the matching ones. See the [test protocol](tests/README.md).
- Pushes to `default` publish `bin/` to GitHub Pages. See
  [build and release](doc/build-and-release.md).
- The Places map uses MapLibre GL JS with OpenFreeMap styles, and place search
  uses Geoapify with LocationIQ as fallback. See the
  [geocoder setup](doc/browser-geocoder-setup.md).

## Documentation

[Documentation architecture](doc/documentation-architecture.md) defines which
document owns each topic.

- [Product vision](doc/product-vision.md) and
  [design guide](doc/design-document.md): where the product is going and how
  the prototype works.
- [Source map](doc/source-map.md) and [code style](doc/code-style.md): code
  ownership, load order and engineering conventions.
- [Project data contract](doc/project-data-contract.md): the record model.
- [OpenSpec](openspec/README.md): verified feature requirements and active
  changes.
- [Dependency review](doc/dependency-review.md): third-party libraries,
  advisories and notices.
- [Code review](doc/code-review/README.md),
  [Git branching](doc/git-branching-model.md) and
  [commit style](doc/git-commit-style.md): review and contribution workflow.
- [AGENTS.md](AGENTS.md): instructions for AI coding agents.

## License

Copyright © 2026 The GeneoGraph authors. All rights reserved. The source is
public so it can be read, but it is not open source: copying, modifying,
redistributing or hosting it needs written permission; see
[LICENSE.txt](LICENSE.txt). Versions published before this change were
released under the GNU General Public License v3, which still applies to
those versions only. Third-party libraries, map styles, data and media keep
their own terms, listed in the generated `bin/THIRD-PARTY-NOTICES.txt`.
The [privacy policy](https://geneograph.com/legal/#privacy)
and [licenses and credits](https://geneograph.com/legal/#licenses) live on
the GeneoGraph website, which Settings → About also opens.
