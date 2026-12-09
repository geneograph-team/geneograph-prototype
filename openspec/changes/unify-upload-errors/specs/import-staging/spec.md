## ADDED Requirements

### Requirement: Persistent upload rejection list

Upload dialogs SHALL show rejected files in one shared error box between the dropzone and the staged files. Each row SHALL show the file name and a localized reason. Rejections SHALL persist across further selections and removal of staged files during the dialog session, SHALL be listed once per file and reason, and SHALL leave when dismissed, when the same file is later prepared successfully, or when the dialog closes. Commit-time failures SHALL replace only earlier commit-time failures.

#### Scenario: Choose more files after a rejection

- **WHEN** a user chooses an unsupported file and a valid photo, then chooses another valid photo
- **THEN** the rejection for the unsupported file is still listed with its name and reason
- **AND** both valid photos are staged

#### Scenario: Retry a rejected file

- **WHEN** the same rejected file is chosen again and is rejected again
- **THEN** it is listed once
