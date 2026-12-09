## Why

The People list named almost everyone "Relative": 91% of the 6,481-person stress tree and every in-law in Whiskerfield. Relationship labels came from a fixed list of path patterns (#742).

## What Changes

- `shared/relationships.js` computes who each person is to the project's default person from family links: shortest blood route with a biological route preferred over adoptive or foster, then partners, in-laws, step relations, and "Distant relative" for anyone else connected.
- Each result is a language-free descriptor; `formatKinshipLabel` words it from `people:relationships.kinship` in English and Russian, with gendered and neutral forms, Adoptive, Foster and Step qualifiers, paternal and maternal grandparents, half-siblings, cousins up to eighth with removal, and ancestors and descendants at any depth.
- Russian uses traditional in-law words for common relations (Тесть, Свекровь, Зять, Невестка, Сват) and descriptive phrases for rare ones.
- People adds a Relationship sort (closest first) and shows the chosen person's label on the Relatives chip and identity card.

## Impact

People list, search, sort and Relatives filter. Family records and Tree are unchanged.
