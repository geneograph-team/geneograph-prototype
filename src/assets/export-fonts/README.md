# PDF export fonts

Static [Inter](https://github.com/rsms/inter) TTF files from `@expo-google-fonts/inter` 0.4.3 (the Google Fonts build), unmodified and distributed under the included SIL Open Font License.

`geneograph-export-pdf.js` fetches only the styles a canvas uses, when a PDF is exported, and jsPDF embeds only the glyphs used. Inter covers Latin, Cyrillic, Greek and Vietnamese. Text in other scripts is placed in the PDF as a picture, and the dialog says so.
