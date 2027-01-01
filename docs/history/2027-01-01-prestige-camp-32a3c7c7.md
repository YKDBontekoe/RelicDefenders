# Keep prestige visible in the new camp

The [camp](../../apps/client/ui/camp.tsx) shows the crest with the hero’s level and offers the Prestige action when a rank or attribute is available. The hero’s class still appears only when it differs from their name. [Overhead names](../../apps/client/play/nameplates.ts) center the lettering next to taller crests. The [HUD fixture](../../tests/hud/preview.tsx) retains both the portrait check and party announcements.

Built the game, regenerated model provenance and ran the focused prestige, renderer, startup and touch tests. Checked the [prestige scenario](../../tests/hud/prestige.ts) in Chromium at desktop and compact touch sizes, including the camp action at level 100.
