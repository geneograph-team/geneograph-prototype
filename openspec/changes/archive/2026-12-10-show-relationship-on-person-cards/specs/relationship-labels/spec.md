## ADDED Requirements

### Requirement: Relationship on the person card

The person card in the People and Family Tree sidebars and the People profile header SHALL show the person's relationship label to the default person on a line under the name, styled as the shared text link. The default person SHALL show a star with "Default person" («Основной человек»), and a person with no connection SHALL show no line. The line SHALL update when the default person or the family links change. Relatives lists in these views SHALL keep their structural roles.

#### Scenario: Relative opened in the tree
- **WHEN** the default person's paternal grandfather is selected in the Family Tree
- **THEN** the inspector shows "Paternal grandfather" under his name, matching the People list

#### Scenario: Default person changed
- **WHEN** another person is made the default person from People or the tree settings
- **THEN** the open card updates, and the new default person shows the star with "Default person"

#### Scenario: Unconnected person
- **WHEN** a person with no family connection to the default person is opened
- **THEN** no relationship line is shown
