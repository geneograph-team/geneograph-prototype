## Why

Relationship labels from #742 appeared only in the People list. Issue #743 shows each person's relationship to the default person wherever that person is opened.

## What Changes

- `renderPeopleRelationshipLine` in `modules/people/directory.js` renders the line under the name on the shared person card (People and Family Tree sidebars) and the People profile header, using the same label as the People list.
- The line uses the shared `.text-action` link style, matching "View profile", so it can become clickable in a follow-up. It is plain text until then.
- The default person shows a star with "Default person" («Основной человек»). Unconnected people show nothing.
- Making someone the default person from the person actions menu re-renders People or the tree, and saving tree settings with a new default person refreshes the inspector, so the line never goes stale.
- The route for relatives by marriage and the Family and Relationships lists are unchanged; the route is designed in #744.

## Impact

People sidebar, People profile header, Family Tree inspector. Records and the label engine are unchanged.
