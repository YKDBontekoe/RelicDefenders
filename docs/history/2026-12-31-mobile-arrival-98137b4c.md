# Check touch targets after entering Headquarters

A portrait [mobile playthrough](../../tests/browser.mobile.ts) reached Headquarters after the Codex replay and Inventory. Its screenshot showed the loading screen over every touch control. The underlying movement stick can appear in the DOM before [the game](../../apps/client/main.tsx) releases input.

Wait for the loading screen to clear after the stick appears at Headquarters and after Ready appears in Campaign. The same viewport, insets, target sizes, centre hit tests and time limits still apply. A stuck loading screen will fail at the transition.
