## ADDED Requirements

### Requirement: Text and CSV document encoding and columns

TXT and CSV previews and CSV import checks SHALL decode UTF-16 by byte order mark, then valid UTF-8, then Windows-1251 or Windows-1252 by byte pattern. CSV SHALL use whichever of comma, semicolon or tab gives consistent columns, keep quoted delimiters inside cells and treat a one-column file as valid. Long plain text SHALL render in steps as the reader scrolls.

#### Scenario: Preview a semicolon CSV
- **WHEN** a user previews a CSV exported with semicolons, such as from Russian Excel
- **THEN** the table shows each field in its own column, with the first row as headings

#### Scenario: Preview legacy Russian text
- **WHEN** a user previews a TXT or CSV file saved in Windows-1251
- **THEN** Cyrillic text reads correctly instead of replacement characters

#### Scenario: Preview a very long text file
- **WHEN** a TXT file is longer than one rendering step
- **THEN** the first step appears at once and the next steps are appended as the reader scrolls near the end

### Requirement: XLSX workbook previews

Archive, record previews and the Resource Picker SHALL show an XLSX workbook as read-only tables, one sheet at a time, with a sheet switcher when there is more than one sheet. Cells SHALL show saved values: dates in the reader's language, TRUE or FALSE, saved formula results and empty cells. A sheet SHALL show its first 200 columns with a note when more exist, and rows SHALL render in steps as the reader scrolls. The workbook reader SHALL load on first use.

#### Scenario: Preview a multi-sheet workbook
- **WHEN** a user opens an XLSX with several sheets
- **THEN** the first sheet shows as a table with the first row as headings, and choosing another sheet in the switcher shows that sheet

#### Scenario: Preview an empty sheet or workbook
- **WHEN** the selected sheet, or the whole workbook, has no cells
- **THEN** the viewer shows the localized empty state instead of a blank table

## MODIFIED Requirements

### Requirement: Safe DOCX document previews

Archive, record previews and the Resource Picker SHALL render documents through one shared read-only renderer, so DOCX content passes the same HTML sanitization policy before insertion. Mammoth external file access SHALL remain disabled. The policy SHALL use DOMPurify's HTML profile, forbid iframe, object, embed and form elements, and remove href and target attributes. Ordinary supported text, formatting, tables, lists and embedded images remain previewable.

#### Scenario: Preview a converted DOCX
- **WHEN** any preview path receives converted DOCX HTML
- **THEN** the shared sanitizer removes unsafe content before insertion and preserves supported inert document content

#### Scenario: Preview a document in the Resource Picker
- **WHEN** a user previews a PDF, DOCX, TXT, CSV or XLSX file in the file picker
- **THEN** it shows the same content, empty-document and failure states as the Archive viewer, and Download becomes available once the original has loaded
- **AND** a file in another format shows its description or the localized download hint, with Download when an original exists
