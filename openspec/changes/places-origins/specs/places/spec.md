## ADDED Requirements

### Requirement: Origins map

The Places map SHALL offer an Origins mode that shows where one person's recorded ancestors were born, using each ancestor's birth place, else baptism place, and joining each parent's birthplace to their child's. Parentage SHALL NOT be inferred.

#### Scenario: Open Origins
- **WHEN** a user chooses Origins in the Places toolbar
- **THEN** the map shows the birthplaces of the Family Tree focus person's ancestors up to four generations, one pin per place with a count, and fits them
- **AND** the side panel shows the starting person, generations, highlights, family lines, countries per generation and the number of ancestors without a mapped birthplace

#### Scenario: Ancestor without a birthplace
- **WHEN** an ancestor has no mapped birth or baptism place
- **THEN** lines from their parents continue to the nearest descendant with a mapped birthplace and are drawn dashed
- **AND** the ancestor is counted as missing

#### Scenario: Show one family line
- **WHEN** a user selects a grandparent's family line
- **THEN** that line's pins and lines stay and the others dim, until the user selects it again

#### Scenario: Change the starting person
- **WHEN** a user chooses Change and picks a person
- **THEN** Origins shows that person's ancestors until the user chooses to use the tree's person again
