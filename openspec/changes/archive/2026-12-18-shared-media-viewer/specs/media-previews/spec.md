## ADDED Requirements

### Requirement: Shared media viewer

Albums photos and Archive images SHALL open in one shared viewer. It SHALL browse the list the module shows, pan by default, tag people only on request, create a person beside the image and offer to link a new or unlinked person to the family at once.

#### Scenario: Browse the current list
- **WHEN** a user opens a photo in Albums or a viewable image in Archive
- **THEN** the viewer shows it with previous and next, a position counter and a filmstrip over the photos or images the module shows now, in its order and with its filters
- **AND** the arrow keys move between them, and moving is disabled while a person is being created or linked

#### Scenario: Pan and zoom
- **WHEN** the user drags the image without Tag person on
- **THEN** the image moves and no area or tag changes; the wheel, pinch and zoom buttons zoom, and Fit and Fit width reset the view

#### Scenario: Tag a person
- **WHEN** the user chooses Tag person and draws a box or clicks a face, or chooses Tag person in the People tab
- **THEN** the side panel asks who it is with a search field and an icon Create new person button on one row above the ranked people
- **AND** choosing a person tags them on the image with the drawn area, if any

#### Scenario: Mark a person's area
- **WHEN** the user tags a person without drawing first, selects a tagged person in the list or on the image, or chooses Mark area or Edit area
- **THEN** that person is selected and the image marks their area: drawing sets it, dragging the box moves it and its corner resizes it, and a click on another person's area switches to them
- **AND** Done, Pan, Escape or selecting the same person again ends marking and leaves the image to pan
- **AND** beside the marked area a ✓ keeps it and ends marking, and a ✕ puts back the area the person had before marking began, leaving them tagged, and returns to Pan

#### Scenario: Create a person while seeing the image
- **WHEN** the user chooses Create new person
- **THEN** the side panel shows the shared Add person fields and possible matches while the image stays visible, with the search words as the first name and last name
- **AND** Create and tag creates the person, tags them in the drawn area and opens the link step; choosing a possible match tags that person instead

#### Scenario: Link a new or unlinked person
- **WHEN** a person was just created, or the user chooses Link to a relative for a tagged person with no relationships
- **THEN** the panel says the person is not connected yet and asks "{person} is the [relationship] of [person]", with a relationship dropdown, people on the image first and a search for others
- **AND** the Connect relative choices and rules apply, the button names the relationship, and Skip leaves the person tagged with a Not linked badge

#### Scenario: Tagged people
- **WHEN** the People tab lists the tagged people
- **THEN** they are grouped by Marked area and No area, a person with no relationships shows Not linked, and each row's more actions menu offers marking or editing the area, clearing it, the profile photo (Albums only), linking, opening the profile and removing the tag through the shared Remove link confirmation
- **AND** the tab shows no count and no selected-person preview

#### Scenario: Description and transcript
- **WHEN** the user opens the second tab
- **THEN** Albums edits the photo's description and Archive edits the file's transcript, with Copy
- **AND** the text saves itself shortly after typing stops, and at once when the image, the tab or the window changes
- **AND** closing the viewer with unsaved new person fields asks before discarding them

#### Scenario: Step actions and layout
- **WHEN** the viewer changes tab or step
- **THEN** the side panel keeps one width on wide screens and the footer shows the step's own actions: Cancel tagging, Cancel creation with Create and tag, or Skip with the link action, and Done otherwise
- **AND** Done closes the viewer

#### Scenario: Tag from the Archive Image view
- **WHEN** the user chooses Tag person in the Archive Image view on a wide screen
- **THEN** the viewer opens over the image and inspector space at the same zoom and position, without hiding the image while its own copy loads
- **AND** closing it refreshes the inspector and marked areas without redrawing the image

#### Scenario: Transcript in Archive image details
- **WHEN** the user selects an Archive image file
- **THEN** its Details show the transcript, or No transcript, under Description, and Edit file edits it with the name, date and description
- **AND** a transcript saved in either place shows in the other; files that are not images have no transcript

## MODIFIED Requirements

### Requirement: Albums grid and tagging result continuity

Albums SHALL preserve full ordered results and compatible card/selection continuity while preparing detail on demand.

#### Scenario: Refresh Albums results

- **WHEN** a user searches, filters, resizes or tags photos
- **THEN** the following rules apply:

    Albums SHALL retain the full ordered photo result for search, filtering, scrolling and selection while preparing detailed grid cards on demand. Compatible resizing SHALL preserve the current card instances. Albums and Archive tagging SHALL rank the full eligible population and display up to 8 suggestions for empty search and up to 10 matches for active search. When matches exceed the cap, the modal SHALL display the shown and total counts and a refinement hint. Cancel and Escape SHALL leave tagging in the same viewer while preserving the image view and committed data. Selecting a face area SHALL select the associated person. Region and primary-photo actions SHALL retain existing canonical update and confirmation semantics.

    Empty search SHALL label the capped suggestions as Suggested people. Search SHALL exclude already-tagged, deleted and foreign-project candidates before ranking and applying the display cap. No pagination or Show more action extends the capped candidate list. Cancelling tagging and selecting a face area SHALL NOT create a tag or undo committed tags or regions; keyboard activation of an existing face area SHALL use the same transition. Archive SHALL preserve its existing owner refresh behavior and omit primary-profile-photo controls.

#### Scenario: Search beyond initial suggestions

- **WHEN** an eligible untagged person is outside the initial suggestions
- **THEN** search ranks the full eligible population but displays only the capped result window with appropriate counts and refinement guidance
