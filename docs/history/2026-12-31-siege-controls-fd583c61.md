# Keep building shortcuts separate from siege decisions

During a break, [the input handler](../../apps/client/play/frontier.ts) gives the confirm and rotate keys to placement or order review first. Showing the same shortcuts on Cash out and Risk all could lead someone to order a wall while trying to collect their rewards. The [siege buttons](../../apps/client/ui/castle/combat.tsx) now hide those shortcuts until the order is closed. Their click and touch actions stay available.

An isolated render of the interval reproduced the extra keys before the change. It passed ten owner states across keyboard and controller and checked the helper view after the fix. The [siege playthrough](../../tests/browser.siege.ts) opens and cancels placement before banking wave one. It checks both buttons and their shortcuts through that transition.
