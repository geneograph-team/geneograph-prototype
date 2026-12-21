# Product tour

## Purpose

Define how people are introduced to GeneoGraph: the Welcome card, the Quick overview and the detailed tour.

## Requirements

### Requirement: Welcome card

The app SHALL introduce itself with a Welcome card that offers the Quick overview, the detailed tour and exploring alone. No tour SHALL start by itself.

#### Scenario: First load of a browser tab

- **WHEN** the app opens on the Projects library with no project or dialog open
- **THEN** the card appears once in that browser tab, and reloading the tab does not repeat it
- **AND** it appears again in a new tab until Don't show again is ticked
- **AND** focus starts on the card itself, so no button shows a focus ring until the person reaches it with the keyboard, and Tab and Shift+Tab stay inside the card

#### Scenario: Don't show again

- **WHEN** the person ticks Don't show again
- **THEN** the choice is kept in `localStorage` under `geneograph.welcome`, apart from the tour's own progress, and later tabs do not open the card by themselves
- **AND** unticking it brings the card back, and blocked browser storage causes no error

#### Scenario: Choose from the card

- **WHEN** the card is open
- **THEN** Quick overview starts the overview, and Detailed tour expands to the full tour and one button per module
- **AND** a tour started here skips the tour's own welcome card, and Back on its first step returns to the Welcome card
- **AND** Close, Escape and Explore on my own close the card without starting a tour
- **AND** the card links to the Getting started guides in the interface language where they exist and says that changes last only until reload or close

#### Scenario: Change the language on the card

- **WHEN** the card is open
- **THEN** its language picker shows only the code of the current language, such as EN, and opens the app's own menu with the full language names and a check beside the current one
- **AND** the menu opens with focus on the current language, arrow keys, Home and End move between languages, and Escape closes only the menu and returns focus to the picker
- **WHEN** the person picks another language on the card
- **THEN** the app and the card switch immediately, and the card keeps its expanded section, checkbox and focus

#### Scenario: Open the card later

- **WHEN** the person chooses the tour in Settings
- **THEN** the Welcome card opens, also after Don't show again was ticked

#### Scenario: Take the Geneograph tour

- **WHEN** the person chooses Take the Geneograph tour in the Geneograph library
- **THEN** the detailed tour starts at the Geneograph chapter without the Welcome card

#### Scenario: Sample project deleted

- **WHEN** the sample project is no longer available
- **THEN** the card offers no tour, and its guides link and Explore on my own remain

### Requirement: Detailed tour intro card

The detailed tour SHALL open from Help with its own intro card, which starts the tour from the beginning or at a chosen module.

#### Scenario: Take the tour from Help

- **WHEN** the person chooses Take the tour in Help
- **THEN** the intro card opens directly, without the Welcome card, with its artwork and the same language picker as the Welcome card
- **AND** focus starts on the card itself, as on the Welcome card
- **AND** Choose a module is a collapsed row that expands to one button per module, and stays expanded when the language changes
- **AND** the two buttons below it are as wide as the module buttons and line up with them

#### Scenario: Choose where to start

- **WHEN** the intro card is open
- **THEN** Start tour begins at the first step, and a module button begins at that module's chapter
- **AND** Back on that first step returns to the intro card
- **AND** Explore on my own closes the tour without starting it

### Requirement: End card

The full detailed tour SHALL end with one card that says how to take the tour again and offers every module.

#### Scenario: Reach the end of the full tour

- **WHEN** the person moves past the last step of Places
- **THEN** the card says the tour is complete and can be taken again from Help
- **AND** Help is open with Take the tour highlighted while the card leaves it visible
- **AND** Choose a module is the same collapsed row as on the intro card, and a module button begins at that module's chapter
- **AND** Back on that first step returns to the end card
- **AND** Start again opens the intro card, and Explore closes the tour as completed

### Requirement: Module tab steps on narrow screens

A detailed tour step about the module tabs SHALL open the navigation menu where the top bar has no tabs.

#### Scenario: Show the tabs in the menu

- **WHEN** the tour reaches a step about the module tabs at a width where the top bar hides them
- **THEN** the navigation menu opens and the step highlights the next module in it, the menu's module list on Move between modules, or All projects on the step about returning to the project library
- **AND** the menu closes when the person moves to another step or leaves the tour
- **AND** the menu and the tabs replace each other when the window is resized across that width
- **AND** the Quick overview, which highlights nothing, does not open the menu

### Requirement: Highlights match the step text

A detailed tour step SHALL highlight the control or area its text describes at every supported width, and its card SHALL leave that area usable to look at.

#### Scenario: Filter people window

- **WHEN** the tour reaches Filter the directory
- **THEN** the whole Filter people window is highlighted, with the card beside it, over the end of its header where there is no room beside it, or as the bottom sheet on a phone

#### Scenario: Connection types

- **WHEN** the tour reaches Connect research context
- **THEN** the image, the note, and the Connect tool with its connection type arrow are highlighted, and the card covers none of them

#### Scenario: Focus on a phone

- **WHEN** the tour reaches Explore another branch at a phone width, where cards have no Focus button
- **THEN** a person card is highlighted and the text explains choosing Focus person from the card's menu

### Requirement: Return to the starting screen

Every tour SHALL end where it was started, whichever tour it was, wherever it was started from and however it is closed.

#### Scenario: Leave a tour

- **WHEN** the person finishes, skips or closes the full tour, a module's tour or the Quick overview, or chooses Explore on its last card
- **THEN** the app shows the project, module, view, selection, filters and scroll position the tour was started from
- **AND** Undo steps on a canvas, the Back and Forward history and Continue where you left off are as they were before the tour
- **AND** a language picked during the tour stays

#### Scenario: Resume or start again

- **WHEN** the person closes a tour early
- **THEN** a message offers Resume tour, which passes the same unsaved changes checks as starting a tour and later returns to the screen it was resumed from
- **WHEN** the person chooses Start again on the last card
- **THEN** the new run still returns to the screen the first one was started from

### Requirement: Chapter-only tour

A tour started from a module's Tip of the day SHALL play that module's chapter and offer to finish at its end.

#### Scenario: End of the chapter

- **WHEN** a chapter-only tour reaches a step whose next step belongs to another module
- **THEN** the card offers Back, Finish tour as the primary action and Continue to the next module
- **AND** Finish tour closes the tour as completed, and Continue goes on as the normal tour
- **AND** Places, the last chapter, offers Back and Finish tour only

#### Scenario: First step and resuming

- **WHEN** a chapter-only tour is on the step it started from
- **THEN** Back is disabled, since no card came before it
- **WHEN** the person closes it early and chooses Resume tour
- **THEN** it continues at the same step and still ends with its chapter

### Requirement: Tip of the day

The sidebars of the Projects library, an open project's overview, People, the Geneograph library, Albums, Archive, Notes and Places SHALL end with one shared Tip of the day card. Family Tree, the canvas editor and Publish SHALL NOT show it.

#### Scenario: Take the module's tour

- **WHEN** the person chooses Take the tour on a tip, which names the module
- **THEN** the chapter-only tour starts at that module's first step without the Welcome card
- **AND** the tip of an open project starts at the Projects chapter's first step in the project overview

#### Scenario: Sample project deleted

- **WHEN** the sample project is no longer available
- **THEN** the tip keeps its text and shows no tour button

### Requirement: Quick overview

The Quick overview SHALL present eight stops, one per module in top-bar order, over the modules' real screens. It SHALL reuse existing tour steps and SHALL NOT define its own.

#### Scenario: Move through the overview

- **WHEN** the overview is running
- **THEN** each card is centred with nothing highlighted, names its module and shows its own progress, such as 2 of 8
- **AND** Back and Next move across these stops only, and Browse modules is not offered

#### Scenario: Finish the overview

- **WHEN** the person reaches the last stop
- **THEN** Start exploring closes the overview and returns to the starting screen, and Continue with the detailed tour starts the full tour at its first step after the tour's welcome card

#### Scenario: Close the overview early

- **WHEN** the person closes the overview before the end and chooses Resume tour
- **THEN** the overview continues at the same stop
