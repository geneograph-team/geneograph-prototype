# Global settings

## Purpose

Define current settings sections, identity presentation and responsive navigation.

## Requirements

### Requirement: Settings organization and navigation

Global Settings SHALL retain the approved sections, functional controls and localized destinations.

#### Scenario: Present Settings sections

- **WHEN** a user opens or navigates Global Settings
- **THEN** the following rules apply:

    Global settings SHALL expose General, Storage & backup, Diagnostics and About
    in that order. General SHALL group functional Interface theme and Language
    under Appearance and Regional preferences, and retain a dedicated Product
    tour group whose action opens the [Welcome card](../product-tour/spec.md#requirement-welcome-card).
    Help SHALL open the [detailed tour](../product-tour/spec.md#requirement-detailed-tour-intro-card). Preview-only startup and read-only timezone controls
    SHALL NOT appear. Storage & backup SHALL describe unavailable local backup
    and cloud sync features without suggesting they work. Diagnostics SHALL
    preserve its recording behavior and configuration hierarchy (see
    [Application diagnostics](../application-diagnostics/spec.md)).

    About SHALL group Application (Version and GeneoGraph website) and Legal &
    credits (Privacy policy, Open-source licenses and Data providers). Help
    center and contact support remain in Help, not duplicate About rows.
    First-party external destinations SHALL use shared text links; third-party
    provider attribution wording, destinations and existing inline link styling
    SHALL be preserved. New labels and accessible names SHALL support EN/RU.

#### Scenario: Open global settings

- **WHEN** the user opens Settings or About
- **THEN** the current ordered sections, available settings and localized legal/provider links remain accessible without presenting unavailable storage as working

### Requirement: About version identity

About SHALL display one normalized Version row with an accessible copy action.

#### Scenario: Display and copy version identity

- **WHEN** the user opens About or copies the displayed artifact identity
- **THEN** the following rules apply:

    About SHALL show one Version row with the normalized Git version and short
    build revision as a single string, for example `1.6.1-96219dd` or
    `1.6.1-dev.1-ac00659`. Untagged builds with a known revision display a
    localized Development build label with short revision; an unprepared
    checkout displays Local development build without asserting a revision.
    An accessible icon-only copy action SHALL copy exactly the displayed string.
    If clipboard access is unavailable, offer selectable text for manual copy
    and localized feedback. Separate Build and Channel rows SHALL NOT appear.
    Full revision, tag, distance and channel remain in Diagnostics. The shared
    identity and derivation rules are defined in
    [Application diagnostics](../application-diagnostics/spec.md#requirement-artifact-build-identity).

#### Scenario: Copy About version

- **WHEN** a user activates the copy action
- **THEN** the exact normalized displayed version is copied or selectable text and feedback are offered

### Requirement: Responsive content scrolling

Global Settings SHALL retain stable dimensions and reachable controls with appropriate scrolling.

#### Scenario: Navigate responsive settings

- **WHEN** a user switches sections or language at desktop, narrow or short viewport sizes
- **THEN** the following rules apply:

    At ordinary desktop and narrow viewport sizes the settings dialog SHALL
    retain stable dimensions across section changes, with header, navigation
    and footer stationary and only the selected content panel scrolling as
    needed. Narrow layouts stack navigation above the panel. At phone widths
    (600 CSS px or less) the sections of Global Settings and Tree Settings SHALL
    fold into one button that names the open section and opens them as a
    vertical list; choosing a section or pressing Escape folds the list and
    returns focus to the button, and Escape SHALL NOT close the dialog while
    the list is open. At exceptionally
    short viewports (360 CSS px or less, or 480 CSS px or less with stacked
    navigation), a single outer scroll owner preserves reachability.
    Section changes replace the panel contents, retain navigation focus and
    reset content scroll; same-section language refresh preserves scroll and
    focus where practical. Keyboard users SHALL be able to focus the scroll
    panel and reach all actions. Settings navigation SHALL NOT stop or restart
    Diagnostics recordings; nested confirmations retain their existing lifecycle.
    Other modals keep their own scrolling behavior.

#### Scenario: Switch sections on a short screen

- **WHEN** the user changes settings sections at a supported viewport
- **THEN** navigation and content remain reachable using the applicable scroll owner, without stopping Diagnostics

### Requirement: Consistent settings presentation

Groups SHALL use a subtle theme-adaptive surface using existing semantic
palette tokens, medium corner rounding, clear group headings and subtle
dividers. General preference selects share a 160px desktop width and fill
their control row on narrow screens. Informational rows without actions
span the available grid. Header/footer spacing is compact while preserving
reachability. Provider link styling and Diagnostics state presentation
remain unchanged.

#### Scenario: Change language or viewport

- **WHEN** settings controls are rendered on narrow or desktop layouts
- **THEN** shared surfaces and responsive control sizing preserve focus and readable content
