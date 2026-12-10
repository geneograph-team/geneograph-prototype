## 1. Albums photos and shared transfer (#746)

- [x] 1.1 Item descriptor for the board chooser; People descriptor with unchanged behavior
- [x] 1.2 Shared commit with grid placement for non-person items
- [x] 1.3 Albums photo menu, inspector menu and selection toolbar actions
- [x] 1.4 Open in Albums for image nodes with a project photo
- [x] 1.5 English, Russian and Ukrainian strings
- [x] 1.6 Tests: People transfer via the descriptor; photo descriptor, repeat adds, grid placement, stale, unavailable and failed placement

## 2. Places (#747)

- [x] 2.1 Shared descriptor for items that reference a project record; place descriptor
- [x] 2.2 Add to canvas in the place menu (list rows and inspector). Places has no multi-selection, so there is no bulk action
- [x] 2.3 English, Russian and Ukrainian strings; descriptor test

## 3. Archive images (#748)

- [x] 3.1 `imageRef` scope `archive` in validation, normalization and image resolution (inspector, scene, preview, PNG)
- [x] 3.2 .ggboard export embeds Archive images
- [x] 3.3 Deleting an Archive file keeps board images as board-local copies, or deletes nothing when the image is unavailable
- [x] 3.4 Add to canvas in the file menu, the inspector menu and the selection menu, for images only; Open in Archive
- [x] 3.5 Data contract; English, Russian and Ukrainian strings
- [x] 3.6 Tests: validation, image resolution, export embedding, deletion detaching and blocking, descriptor

## 4. Verification

- [x] 4.1 Agent browser smoke check: add a photo to the sample board, a place to a new board and an Archive image; export and import validation, Archive deletion keeping the image; no console errors
- [x] 4.2 Founder QA in English and Russian, both themes, keyboard; PNG export; People and Family Tree Add to canvas unchanged (founder QA passed)
