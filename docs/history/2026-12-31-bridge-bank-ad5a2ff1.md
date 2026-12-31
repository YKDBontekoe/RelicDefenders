# Seat bridges at the bank and step onto the deck

The [Drawbridge](../../apps/client/render/world/castleBridge.ts) had a one-centimetre inset at each end of its oak slab. The [end-face test](../../tests/art-bridge-contacts.test.ts) found no timber on the landing plane. The slab now reaches the physical boundary on both sides while the planks keep their small joints.

A valid plot at (35, 75) with seed 47213 also reproduced a 61 cm lip on the approach to a 40 cm deck. The hero stopped 41 cm from the first plank. The [bridge bank check](../../packages/content/frontier/passages.ts) samples the same dry short ends for visible paving and [field collision](../../packages/content/frontier/solids.ts). Only a completed ground-level crossing can add its measured bank drop to the step. The [movement resolver](../../packages/sim/move.ts) checks that allowance for both horizontal and vertical movement and uses the existing footprint tolerance for two stacked 24 cm floors.

The [bank tests](../../tests/sim.frontier-bank.test.ts) exercise both crossings on foot and mounted in four orientations. They check the step boundary, suspended pieces and both long edges. The [pose tests](../../tests/art-drawbridge.test.ts) and [passage tests](../../tests/sim.frontier-passages.test.ts) cover the moving axle, raised shield, open archway and ground attackers.
