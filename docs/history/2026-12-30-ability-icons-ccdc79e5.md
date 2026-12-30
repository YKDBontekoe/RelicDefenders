# Drawn ability icons

The owner found the generated ability paintings ugly. At hotbar size their glows, sparks and fine detail also merged into dark smudges. The [new icons](../../scripts/abilityArt.ts) are vector drawings of one object each with flat tones, an outline and the hero's color behind it. Ultimates get a sunburst.

They are [baked](../../scripts/abilities.ts) to the same atlas grid rather than shipped as SVG, so the client, the catalog and saved references are unchanged. The sheet fell from 542 to about 180 KB. Pets and defenses still use the earlier paintings, so the two styles meet in the hotbar and the build tray. The equipment sheets are renders of the real models and stay as they are.

The [hotbar check](../../tests/hud/abilities.ts) captures all six heroes on desktop and phone.
