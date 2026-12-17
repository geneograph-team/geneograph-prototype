## Why

Founder QA on 17 Dec 2026 asked the relationship diagram to show how the people on the two sides of an arch are related at each generation, such as first, second and third cousins (#1008).

## What Changes

- **Cousin labels.** Below a sibling bar, the two cards one generation down are named "First cousins" («Двоюродные»), two down "Second cousins" («Троюродные»), and so on, including the arch's two ends when they are at the same depth. The label sits in the gap between the two cards, in the caption style, with no connector.
- **Only biological links.** Pairs below an adoptive or foster link on either side, or under an adoptive or foster sibling bar, get no label. Pairs below half-siblings are named like full cousins, as the person labels do.
- **Arch captions.** When the arch's two ends are a labeled pair, the caption is left out because the pair label says the same. Otherwise the caption moves to the row below the last pair.
- The narrow chain view shows no pair labels.

## Decisions

Founder decisions (17 Dec 2026): plain plural wording, also below half-siblings; no labels below an adoptive or foster link; muted text centered between the cards with no connector; the narrow chain leaves them out; the arch's ends get a label too.

## Impact

`relationship-diagram.js`, a `formatKinshipCousinPair` formatter in `shared/relationships.js`, and English and Russian `cousinPair` strings.
