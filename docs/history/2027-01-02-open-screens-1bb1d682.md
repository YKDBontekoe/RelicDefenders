# Inventory, Codex and Challenges without panels

The owner felt these three screens looked like a dashboard next to camp and Settings. Large navy panels framed them and were often half empty. [Their own stylesheet](../../apps/client/ui/openScreen.css) drops the panels, places text on the scene and darkens only the edges. Other screens that share the build layout keep their panels.

The Codex list is now a [shelf of pictures](../../apps/client/ui/journal.tsx) grouped by category. Icons replace the category list, so browser tests select a category by button. Enemies and armor styles have no picture of their own and show the painting of the region where they are found. Challenges use the [ivory symbols](../../apps/client/ui/journal/medal.tsx) players know from battle, inside a ring that fills with progress. No new art was added.

On phones the Codex score scrolls away with the pictures, because a fixed header left room for only one row.

Checked in the running game with a software graphics adapter at 1600×900, 1280×720, 950×700, 844×390, 390×844 and 320×568, plus the affected interface fixtures. No physical phone was used.
