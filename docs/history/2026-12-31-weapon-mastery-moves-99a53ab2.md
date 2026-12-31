# Weapon mastery moves

Youri asked for weapon mastery that unlocks new moves for all 15 weapons, such as a shotgun blast that launches you backwards. Earlier upgrades were turned down as stat tricks, so each move changes where the hero or the enemies are, or what the weapon can reach. Damage is budgeted at about two seconds of ordinary fire.

- **One button.** The move belongs to the weapon in hand and each weapon rests on its own. Swapping gives a second move without a second key.
- **Five steps.** The first version unlocked at proficiency 10 and 25, reached in an estimated 3 to 8 missions. Youri found that far too fast and asked for a grind with satisfying progress. Mastery now takes about 100 missions with one weapon, with a new step at about 4, 12, 30 and 60. Each step changes when or how the move is used.
- **Own counter.** Proficiency follows damage, so strong heroes on hard ranks fill it in a few missions. Practice pays per cleared wave and is split over the weapons used. It is an optional save field, so saves need no migration and everyone starts at zero.
- **Shared inputs.** Every letter key and controller button was taken. The key is shared with grid snapping, which only works while placing. On a controller the Ready button performs the move during a battle, when there is nothing to ready up for. Both can be rebound. Settings saved before this change put the move on the player's own snap key, so nobody's bindings reset.
- **Prediction.** The client does not predict moves. It only stops predicting ordinary shots while a move has the weapon. Hits, flights and positions come from the server, so the first frames of a move wait for the connection.
- **Tuning.** The first numbers gave the crossbow 84% extra damage against a tight group and let Tracer round apply the Scout damage bonus unannounced. Both were cut back. The scythe, shield, daggers and shotgun were raised.

The [move tests](../../tests/sim.techniques.test.ts) drive every move through the input path. The [trigger tests](../../tests/client.weaponsound.test.ts), [binding tests](../../tests/client.bindings.test.ts) and [effect tests](../../tests/art-techniques.test.ts) cover the client. The [balance table](../Balance.md#mastery-moves) uses still targets. No one has judged the feel by hand, on a physical controller, a phone or a graphics card.
