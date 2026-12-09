## Implementation

- [x] Inventory `!important` and unused selectors in `foundation.css`, and audit competing rules across all stylesheets in load order.
- [x] Remove the unused selectors and replaceable `!important`, and move the Notes form rules to their owner.
- [x] Document the remaining exceptions in code style, and update CR-008 in the register.

## Verification

- [x] Computed-style snapshot of every element compared before and after: 36 scenes per theme, light and dark, at 1440, 1024 and 390 px. All are identical apart from tree portrait hydration timing in the first light-theme Family Tree scene at desktop and tablet width.
- [x] Full suite, build and global load contract pass.
- [ ] Founder visual QA in both themes (pending; tracked in #698 and #689).
