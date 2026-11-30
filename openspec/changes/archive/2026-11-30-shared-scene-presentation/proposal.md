# Shared scene presentation

Implement #533 using the existing Tree renderer and the accepted Mode E V3 mechanisms from #532. Tree and Geneograph retain independent cameras, rendering lifecycles and domain state. #529 owns the board presentation migration. #530 owns Tree-specific optimization and geometry retention. #534 owns layout transport.

**Final direction:** #529/#542/#543/#530 accepted and closed at founder direction. The final implementation uses DOM/SVG + PixiJS in Geneograph and D3/DOM/SVG/CSS in Family Tree, with independent solver transport (#534). This archive records the proposed #533 closeout for founder approval; the remaining integrated evidence is owned by #460.
