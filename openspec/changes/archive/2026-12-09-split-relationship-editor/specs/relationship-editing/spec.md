## ADDED Requirements

### Requirement: One parentage rule set for editing and validation

Relationship editing and detached project and board validation SHALL apply the same parentage rules. A person SHALL NOT be their own parent, and parent links SHALL NOT form a cycle. The editor SHALL check a proposed parent link in a fixed order: both people given, both available in the active project, not self-parentage, not already linked (for new links), then no descendant or ancestor loop.

#### Scenario: Editing and import reject the same parentage

- **WHEN** a researcher proposes making a person their own parent or ancestor, or an imported project or board file records such parentage
- **THEN** the editor blocks the link with its existing message and validation rejects the records, using the same self-parentage and cycle rules
