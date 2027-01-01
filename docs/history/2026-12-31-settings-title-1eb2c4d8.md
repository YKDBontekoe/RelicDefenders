# Leave the Settings title room for descenders

The [desktop screen check](../../tests/browser.screens.ts) found that the Settings heading extended seven pixels below its line box at 1280 × 720. The [title](../../apps/client/ui/settings.css) now uses the typeface’s natural line height. The header still centers it at the same size.

Compared the title’s box and scroll height in Chromium at ten sizes from 320 × 568 to 3840 × 2160. The taller line fits inside the existing header at every size and keeps the lower part of the letters visible in compact layouts.
