## Why

Selecting a family branch for a Geneograph board or other research work meant picking people one by one (#741).

## What Changes

- People Filters and the saved-filter dialog gain Relatives of (a person, or Default person following the tree settings), Relation (Ancestors, Descendants, Siblings, Partners, All blood relatives, Everyone connected) and Generations (All, 1–5).
- The relative set is computed once per project revision and inputs by a project read provider.

## Impact

People filter state gains `relativesOf`, `relations` and `relativesGenerations`; older saved filters load with them unset.
