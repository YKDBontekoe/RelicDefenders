# Defense shots in flight

The Siege cannon's ball crossed any distance in a sixth of a second and was drawn with a 2.6 metre arc. Ballista and Bolt turret damage landed before their bolts did. [Shots now travel](../../packages/sim/flight.ts) and deal damage on arrival. Speeds were chosen by eye because no published figures for the reference game were found.

The cannonball became a server projectile so it can burst on whoever steps in front of it. Bolts and mortar shells stay timed effects to avoid extra snapshot traffic. Shots lead walking foes along their lane, which keeps damage close to the old instant hits without changing any stats. A foe that stops or is rooted mid-flight can still be missed.

One defense at 21 sites on seven regions dealt 0 to 6% less damage than before across ten enemy groups. Four of the harder scripted Hunts won 24 of 64 runs, compared with 25 before, and 48 capped solo Campaign runs won 20, compared with 23.

Crowds expose the delay more. An early version won none of 16 scripted Apocalypse runs, where instant shots won 14, because mortars led the front foe and missed the pack. Landing the shell behind the leader brought that to 9, and to 7 of 16 once combined with the new hero movement on main. The owner considered 14 too many, so no damage was added. Three regression scripts moved to seeds they can finish.

The [flight tests](../../tests/sim.flight.test.ts) cover level flight, early bursts, arrival timing, leading and lost targets. [Capture scenes](../../tests/art/flight.ts) show each shot with `tests/art/spell-capture.ts flightcannon`. Only a software GPU was used.
