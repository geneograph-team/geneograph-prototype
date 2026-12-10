## 1. Model and records

- [ ] 1.1 Journey, journey setup and stop-rule shapes; `placeSavedJourneys` collection; remove the `placesRoute*` session state
- [ ] 1.2 Optional place marker style (palette slot, icon) in validation, normalization, backups and the data contract; sample data updated
- [ ] 1.3 Life journey and Generations derivation with exclusions, dashed gaps and approximate centres, cached on the project read model

## 2. Journeys modal

- [ ] 2.1 Shared modal replacing the route popover: list, colour, show/hide, remove
- [ ] 2.2 Add person, Add group (surname, family, ancestors, descendants, current filter) and Add generations with parent choice
- [ ] 2.3 Stop rules (event types, key life events preset, year range) applied live; Cancel restores
- [ ] 2.4 Save, Save as and Load journey setups with the project
- [ ] 2.5 Show journey on map from the person profile

## 3. Map presentation

- [ ] 3.1 One line layer per journey in its palette colour, direction arrows, dashed gaps, start and end glyphs
- [ ] 3.2 Stop list in the map side panel with Fix actions for excluded events
- [ ] 3.3 One pin per place with journey stop badges; off-journey pins dim; selection and stop details by pointer and keyboard (#750)
- [ ] 3.4 Default pin, selected pin and approximate area colours from Map Cyan and Heritage Green tokens
- [ ] 3.5 Marker style editor in the Place editor; Colour by (None, Event type, Country) with stored colour winning; legend

## 4. Strings and checks

- [ ] 4.1 English, Russian and Ukrainian strings with plural forms; catalog and literal-key checks
- [ ] 4.2 Tests for derivation, groups, Generations, exclusions, validation and saved setups
- [ ] 4.3 Founder QA in English and Russian, both themes, keyboard, map style reload, many journeys
