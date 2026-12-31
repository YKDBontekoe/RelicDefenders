# Hold the arrival screen through skipped frames

A second [portrait run](../../tests/browser.mobile.ts) found that waiting for the screen to clear could still leave every control covered. [Mission changes](../../apps/client/main.tsx) now mark the field as preparing immediately. The [frame loop](../../apps/client/frames.ts) keeps that state when the renderer skips a frame while previous GPU work finishes. The existing screen clears when the renderer submits the first ready view. Skipped frames during normal play leave the controls alone.

The mobile scenario checks the centre of each touch target both on arrival and after taking the screenshot, in Headquarters and at Campaign preparation. It retains the original target sizes, insets and timeouts.
