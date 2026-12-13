# Export fonts

Static [Inter](https://github.com/rsms/inter) TTF files from `@expo-google-fonts/inter` 0.4.3 (the Google Fonts build), unmodified and distributed under the included SIL Open Font License.

`geneograph-export-fonts.js` fetches them when a PNG, SVG or PDF is prepared: the upright styles that cards use, and the italic styles only when a note needs them. SVG and PDF files embed only the characters used. Inter covers Latin, Cyrillic, Greek and Vietnamese. Text in other scripts uses the computer's own font in PNG and SVG, and is placed as a picture in PDF, where the dialog says so.
