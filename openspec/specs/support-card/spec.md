# Support card

## Purpose

Define the Support us card that invites engaged visitors to join early access or donate, matching the support card on the website.

## Requirements

### Requirement: Corner card after 90 seconds

The app SHALL show a small corner card titled Help GeneoGraph grow, with Join early access and Support GeneoGraph (with a pink heart), after 90 seconds with the app on screen, counted across reloads in the browser tab. Time while the tab is hidden SHALL NOT count. The card SHALL NOT dim, block or cover the app with an overlay, SHALL NOT take focus, and on phones SHALL sit above the bottom bar.

#### Scenario: Waiting for a pause

- **WHEN** 90 seconds have passed
- **THEN** the card appears only after 3 seconds without input, with no modal, menu, Welcome card, tour, drawer, drag, focused text field or unsaved Project settings
- **AND** a modal or the tour that opens later hides the card until the next pause

#### Scenario: Actions open the website and the donation page

- **WHEN** a user follows Join early access or Support GeneoGraph
- **THEN** `https://geneograph.com/#early-access` (`/ru/#early-access` in Russian, English for Ukrainian) or `https://ko-fi.com/geneograph` opens in a new tab
- **AND** the card is hidden for good, kept in `localStorage` under `geneograph.support`

#### Scenario: Closing the card

- **WHEN** a user presses the close button, or Escape with focus inside the card
- **THEN** the card is hidden for the rest of the tab session (`sessionStorage`) and can appear again in a new tab

#### Scenario: Blocked storage

- **WHEN** browser storage is blocked
- **THEN** the card stays hidden and nothing fails
