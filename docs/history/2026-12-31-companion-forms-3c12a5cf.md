# Companion forms

A companion stopped changing once it was mature. All fifteen species shared the same seven stat talents and one command. A mature companion now takes one of [two forms](../../packages/content/forms.ts). The first stays beside its hero, gains a habit such as breathing fire at whatever you hit, and keeps its command. The second swaps the command for a job at the spot you aim at. That split gives every species the same question, so players can judge a new companion quickly.

Forms change what a companion does and give no plain stat bonus. Changing is free, because a paid change would make players look up the better form instead of trying both. Existing mature companions keep working as before until their owner picks a form.

[Form rules](../../packages/sim/companions.ts) run on the server. Damage, dodge and cast code call a small [registry](../../packages/sim/reactions.ts), since importing the companions there would have closed an import loop. The saved `form` and the public `petPost` are omitted when unused. Golden traces are unchanged, no save migration is needed and the protocol number stays. The content revision already separates old and new peers.

Each form has its own [outfit and palette](../../apps/client/render/companions/companion-forms.ts) in the existing geometry budget. To make room, a formed companion drops the plain mature trim and the scarf and goggles use fewer sides at normal and low detail. The [working area](../../apps/client/render/core/companion-posts.ts) of a companion is drawn from public state rather than a long effect, so it survives a late join and follows a moving wave.

BALANCE

[Simulation tests](../../tests/sim.companions.test.ts) cover every form, [form scenes](../../tests/art-forms.test.ts) follow each companion out and back, and [model tests](../../tests/art-companions.test.ts) check all outfits against the rig and budgets. The `--companions` HUD check covers choosing, changing and a companion that is still too young on desktop and phone. A real phone, GPU and controller were not tested.
