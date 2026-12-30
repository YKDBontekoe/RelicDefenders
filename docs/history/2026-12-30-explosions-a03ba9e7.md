# Explosions

Enemy shells and mortars still used the first explosion effect, a faint red dome with a flat ring. Explosions caused by defenses shared the 15% intensity meant for routine activations, so a Siege cannon hit was hard to see. A destroyed Decoy dealt its blast without showing one.

All of them now use the same [fireball](../../apps/client/render/core/fireball.ts), a set of shaded cards that cool from flame to soot. Cards were chosen over more geometry because one mesh and one batch serve every element and the edges can tear apart as the cloud thins. Defense explosions moved to 45% intensity, still below a hero's own shot. Enemy blasts joined the prioritized effects, which bounds their cost in a barrage. They keep full strength at any friendly effects setting because they show danger.

The Decoy gained one cosmetic event in the [simulation](../../packages/sim/damage.ts). Its damage, radius and targets are unchanged and all golden traces match. Event IDs after a Decoy breaks shift by one.

The trade-off is more CPU preparation and more transparent coverage during a blast. The [measurements](Performance.md#explosions-30-december-2026) list both and their limits. The [explosion tests](../../tests/art-blasts.test.ts) cover twelve attacks at each quality. The [scenes](../../tests/art/blasts.ts) can be captured with `tests/art/spell-capture.ts blastsiege`.
