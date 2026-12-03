# Import staging

## Purpose

Define local batch progress, validation, temporary preview budgets and original asset ownership.

## Requirements

### Requirement: Responsive staged import feedback

Local batch imports SHALL provide accessible progress, protect in-flight work and distinguish failures from committed successes.

#### Scenario: Prepare and commit a local batch

- **WHEN** the user stages, confirms or retries an Albums or Archive import
- **THEN** the following rules apply:

    Albums and Archive local batch imports SHALL expose localized progress before preparation and confirmed commit, with meaningful processed/total and failure counts, indeterminate finalization, and accessible progress feedback. Busy work SHALL prevent duplicate submission and ordinary dismissal, yield cooperatively, preserve original assets and destination/linking/validation semantics, and restore idle controls or close on success. Failures SHALL be reported distinctly; successful imports SHALL NOT be committed again on retry.

#### Scenario: Confirm a staged batch

- **WHEN** the user submits a valid staged import
- **THEN** localized progress precedes preparation and commit, controls prevent duplicate submission and outcomes distinguish success and failure

### Requirement: Bounded staging previews

Image staging SHALL use bounded, shared preview and validation resources without changing original bytes or committed assets.

#### Scenario: Validate and preview staged files

- **WHEN** a batch is inspected, previewed, changed or committed
- **THEN** the following rules apply:

    Staged images SHALL use lightweight shells and supported display-sized derivatives prepared near the viewport. Mounted previews, derivative bytes and concurrent jobs SHALL be bounded; unavailable previews SHALL retain generic fallbacks. Removal, replacement and closing SHALL release owned temporary URLs and prevent stale completion. Committed asset URLs SHALL NOT be revoked by staging. Existing canonical storage and full-resolution viewing SHALL remain intact. Staging SHALL use the shared derivative generation slot. Repeated validation of an unchanged File SHALL reuse equivalent inspection results. Albums, Archive and compatible photo pickers SHALL share format, size, signature, format-boundary, browser load and dimension checks. Ordinary validation SHALL avoid mandatory bitmap creation. Non-image document validation and original storage SHALL retain their existing contracts. Main Albums and Archive imports SHALL batch scoped notifications, including the final partial batch before linking or rendering.

    The staging session SHALL allow at most 32 mounted derivative images and 2 MiB encoded derivatives, with a maximum 192-pixel preview edge and a 48 Mi-pixel source dimension guard; these are application resource budgets, not total browser memory guarantees. Main import notification batches contain at most 16 successful additions before a flush. Image validation SHALL check JPEG/PNG terminal markers within the final 64 KiB and WebP declared RIFF length against the file; it SHALL release owned temporary validation URLs on success or failure. These checks plus browser loading detect the tested truncations but do not guarantee detection of every corrupt image. Unusual JPEG/PNG trailers outside the terminal scan window may be rejected. The original image bytes and caller-specific format/size/storage policies remain unchanged.

#### Scenario: Remove a staged image

- **WHEN** a preview target is removed or the staging session closes during generation
- **THEN** temporary leases and URLs are released, obsolete results cannot mount, and committed originals remain untouched
