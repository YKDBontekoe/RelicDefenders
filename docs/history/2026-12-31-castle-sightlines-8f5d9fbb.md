# Hide ordinary health bars behind the gate

A training dummy showed a red bar through a closed gate. [Target labels](../../apps/client/play/labelSpace.ts) now use the camera's view of the enemy's body after checking range. Locks and telegraphed attacks keep their warnings. In the field, [line of sight](../../apps/client/render/core/camera.ts) only considers solids in the rectangle around the ray up to its target.

[Overlay tests](../../tests/client.overlays.test.ts) reproduce the blocked view, then raise and lower a bridge, open the doors and move the target behind a pier and past the wall.
