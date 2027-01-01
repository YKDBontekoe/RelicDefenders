# Returning directly to camp

[Boot](../../apps/client/boot.ts) opens the saved realm as soon as the session and game version are verified. A returning guest follows the same path. Waiting for the profile keeps the title from flashing and means a slow save lookup stays on the loading screen a little longer. An expired session brings back sign-in, and WebGPU errors keep their own message.

An empty roster goes straight to [hero creation](../../apps/client/ui/camp.tsx), where Account remains available for changing realms and signing out. A returning player can review a party invitation before requesting a seat. The [realm preference](../../apps/client/preferences.ts) also follows an accepted invitation, so refreshing the page after the invitation disappears still opens the correct save.

The [startup](../../tests/browser.startup.ts) and [account](../../tests/browser.account.ts) scenarios observe the first menu after a reload. The [preference tests](../../tests/client.preferences.test.ts) cover blocked storage and older realm choices.
