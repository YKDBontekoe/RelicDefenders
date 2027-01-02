# Smooth screen changes

The old screen used to vanish in one frame while parts of the next one faded in. [Transitions](../../apps/client/transitions.ts) now use the browser's view transitions to fade a picture of the old screen over the live new one. Opening a screen moves slightly forward, going back settles slightly outward, and menus over a mission only fade.

Navigation state still changes at once, so input, sound and networking behave as before. Preact renders are held until the picture is taken, because callers clear state such as the mission snapshot in the same step and the old screen would otherwise be pictured empty. The hold ends after 250 ms at most. Copying the old elements was rejected because duplicate controls would confuse focus, `:has()` rules and the controller.

Browsers send presses during a transition to the page root. The first press therefore ends the fade and its click is passed to the control underneath. Returning to play on touch has no fade, so the sticks answer at once. Arriving on a battlefield, reduced motion, hidden tabs and browsers without view transitions also change at once.

The [transition test](../../tests/client.transitions.test.ts) covers the hold, shared and abandoned fades. Camp, Settings, Inventory and the Headquarters menu were checked in Chrome 159 with software rendering. Mouse and touch taps during a fade were checked on a small test page. No physical phone or GPU was measured.
