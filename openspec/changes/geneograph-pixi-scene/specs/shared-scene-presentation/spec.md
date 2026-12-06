## ADDED Requirements

### Requirement: Geneograph retains passive board presentation during zoom

Geneograph SHALL render passive board objects and connectors through the retained scene when their resources are ready. The shared scene frame SHALL coordinate visual publication while existing editor state owns camera input, routes, selection, and canonical geometry.

#### Scenario: Reverse direction through a semantic threshold

- **WHEN** a resident person card crosses detail thresholds or reverses through them
- **THEN** the scene SHALL retain its Pixi container and update the applicable content without mounting a passive HTML card.

#### Scenario: A resource is pending

- **WHEN** a replacement portrait, image, or rich-text resource is pending
- **THEN** compatible ready content SHALL stay visible until the replacement is publishable. The scheduler SHALL release obsolete leases and ignore stale results after scene disposal.

#### Scenario: Edit and export

- **WHEN** a user edits a board object or activates a retained item by keyboard
- **THEN** the scene SHALL make the associated native controls available. Export SHALL use full-detail content independent of the current interactive scale.

#### Scenario: Graphics recovery

- **WHEN** graphics acceleration becomes unavailable
- **THEN** the board SHALL preserve edits and display recovery feedback without preventing access to the project shell.
