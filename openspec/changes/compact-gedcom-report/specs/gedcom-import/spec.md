## ADDED Requirements

### Requirement: Compact import feedback
Preview and result SHALL group nonblocking import warnings under one initially collapsed disclosure with an explanation for each category.

#### Scenario: Mixed warnings
- **WHEN** a file contains date and attachment warnings
- **THEN** the user can inspect both categories in one section while file actions stay visible

#### Scenario: Named examples
- **WHEN** examples include individual and family lines
- **THEN** each example occupies one line with its source reference and only direct individual records receive person names
