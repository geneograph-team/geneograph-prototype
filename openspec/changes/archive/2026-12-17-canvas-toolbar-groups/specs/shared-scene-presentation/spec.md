## ADDED Requirements

### Requirement: Canvas toolbar groups and width fit

The canvas toolbar SHALL show history, modes (Select, Pan, Draw, Connect) as icons in a tray of fixed width, objects (Person, Place, Image, Note) and layout tools (Text, Panel, Shapes) as icons, with Sync and Export on the right. Every toolbar button SHALL have a tooltip naming its action. Tools SHALL never be truncated: labels drop by group, then groups move into More. Split tools SHALL behave the same at every width.

#### Scenario: A user switches tools
- **WHEN** a user changes between Select, Pan, Draw, Connect or a placement tool
- **THEN** no toolbar button SHALL move, and the active tool SHALL show as pressed

#### Scenario: The window narrows
- **WHEN** the tools no longer fit the toolbar at any width
- **THEN** object labels SHALL drop together first, then the Sync and Export labels, and a hidden Sync label SHALL leave its count as a badge
- **AND** if they still do not fit, layout, Export, objects, Sync and history SHALL move into More in that order, while the modes always stay

#### Scenario: A user opens More
- **WHEN** a user opens More while groups are hidden
- **THEN** it SHALL list the hidden tools under the toolbar's group headings, with Sync before Export and the Sync count in its name

#### Scenario: A user adds a note
- **WHEN** a user chooses Note
- **THEN** a sticky note placement SHALL start, and the Note menu SHALL offer Sticky note and Existing note…
