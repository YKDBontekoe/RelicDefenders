# Free the cursor for a party vote

A trip could leave the mouse captured in the courtyard while the response timer ran. [Input state](../../apps/client/play/inputState.ts) suspends capture during a proposal. [Keyboard controls](../../apps/client/play/keyboard.ts) cycle only enabled responses and leave activation to the buttons. Chat and active dialogs keep their normal focus.

The [party scenario](../../tests/browser.party.ts) checks lock state, declining a trip and accepting the next vote. The host still needs unanimity within the same 30 seconds.

Both votes passed in Chrome using software WebGPU. A later timeout on rejoining from camp prompted separate checks for the session response, the reserved seat and the visible Rejoin button. No guest identifiers or session details are logged.
