## ADDED Requirements

### Requirement: Relatives of a person filter

People filters SHALL offer Relatives of (one person, or Default person following the tree settings), Relation pills (Ancestors, Descendants, Siblings, Partners, All blood relatives; Ancestors and Descendants when a person is picked, at least one on, disabled until a person is picked) and Generations (All or 1–5). Every recorded parent link counts. Relations combine as a union, Partners adds partners of everyone found, and the chosen person is always included. A missing person SHALL match nobody.

#### Scenario: A line with spouses

- **WHEN** a user filters Relatives of an ancestor with Descendants and Partners and 2 generations
- **THEN** the ancestor, their children and grandchildren and those people's partners are listed

#### Scenario: Default person in a saved filter

- **WHEN** a saved filter uses Default person and the default person changes in the tree settings
- **THEN** the saved filter lists the new default person's relatives
