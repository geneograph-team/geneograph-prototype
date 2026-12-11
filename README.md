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
saved to a durable database.

The prototype is developed by its founder with AI coding agents. Outside code
contributions are not accepted; for feedback, use the contact links above.

## Documentation

[Documentation architecture](doc/documentation-architecture.md) defines which
document owns each topic.

- [Product vision](doc/product-vision.md) and
  [design guide](doc/design-document.md): where the product is going and how
  the prototype works.
- [Source map](doc/source-map.md) and [code style](doc/code-style.md): code
  ownership, load order and engineering conventions.
- [Project data contract](doc/project-data-contract.md): the record model.
- [Test protocol](tests/README.md): regression checks and browser QA.
- [OpenSpec](openspec/README.md): verified feature requirements and active
  changes.
- [Build and release](doc/build-and-release.md): running locally, Pages
  deployment and build identity.
- [Dependency review](doc/dependency-review.md): third-party libraries,
  advisories and notices.
- [Geocoder setup](doc/browser-geocoder-setup.md): Places map and
  place-search providers.
- [Code review](doc/code-review/README.md),
  [Git branching](doc/git-branching-model.md) and
  [commit style](doc/git-commit-style.md): how the founder and AI coding
  agents review, branch and commit changes.
- [AGENTS.md](AGENTS.md): rules for the AI coding agents that work on the
  prototype.

## License

Copyright © 2026 The GeneoGraph authors. All rights reserved. The source is
public so it can be read, but it is not open source: copying, modifying,
redistributing or hosting it needs written permission; see
[LICENSE.txt](LICENSE.txt). Third-party libraries, map styles, data and
media keep their own terms, listed in the generated
`bin/THIRD-PARTY-NOTICES.txt`.
The [privacy policy](https://geneograph.com/legal/#privacy)
and [licenses and credits](https://geneograph.com/legal/#licenses) live on
the GeneoGraph website, which Settings → About also opens.
