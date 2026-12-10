## Why

Relationship labels stopped at eighth cousin and named everyone outside a fixed set of in-laws "Distant relative": 2,300 of the 6,481 people in the stress tree. The founder asked for labels without limits, with simple wording in both languages.

## What Changes

- `shared/relationships.js` searches every family link from the default person, counting partner, step and guardian links first, then generations. Blood labels have no cousin limit.
- Anyone without a blood, partner, named in-law or step label is a relative by marriage with a link count: "Relative by marriage, 2 links away", «Родственник через 2 брака». "Distant relative" is removed.
- `formatKinshipChain` words the route as plain steps ("First cousin › wife › mother"), shown on hover in People and on the chosen person's identity in the Relatives filter. Russian uses nominative steps, with no genitive forms.
- English numbered cousins use ordinal suffixes (21st, 22nd, 23rd).

## Impact

People list, search, sort and Relatives filter. Family records and Tree are unchanged.
