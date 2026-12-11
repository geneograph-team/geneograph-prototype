## MODIFIED Requirements

### Requirement: Safe DOCX document previews

Archive, record previews and the Resource Picker SHALL render documents through one shared read-only renderer, so DOCX content passes the same HTML sanitization policy before insertion. Mammoth external file access SHALL remain disabled. The policy SHALL use DOMPurify's HTML profile, forbid iframe, object, embed and form elements, and remove href and target attributes. Ordinary supported text, formatting, tables, lists and embedded images remain previewable.

#### Scenario: Preview a converted DOCX
- **WHEN** any preview path receives converted DOCX HTML
- **THEN** the shared sanitizer removes unsafe content before insertion and preserves supported inert document content

#### Scenario: Preview a document in the Resource Picker
- **WHEN** a user previews a PDF, DOCX, TXT or CSV file in the file picker
- **THEN** it shows the same content, empty-document and failure states as the Archive viewer, and Download becomes available once the original has loaded
- **AND** a file in another format shows its description or the localized download hint, with Download when an original exists
