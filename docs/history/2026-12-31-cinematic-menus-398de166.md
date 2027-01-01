# Keep the camp in view

The [camp](../../apps/client/ui/camp.css) and [Settings](../../apps/client/ui/settings.css) use open space, large serif navigation and a golden star for selection. The left edge softens the view under the menu while the active hero and pets stay clear. Shared [control styles](../../apps/client/ui/common/components.css) use soft fills and frosted surfaces across menus, including the rooms, shops and journals. Keyboard focus, map markings and interactive controls retain distinct states.

The desktop coin icon reveals balances. Daily progress appears on focus or hover and pinned challenges stay visible. This takes an extra action for occasional details and leaves the scene clear between visits. The [camp checks](../../tests/hud/playtime.ts) cover keyboard access and dismissal. The [inventory check](../../tests/hud/inventory.ts) keeps Settings inside the smallest header, where Defense cores uses a gem icon.

Compared WebGPU camp frames and Settings over the same scene in Chromium using SwiftShader. Checked category layouts at seven desktop and six compact sizes.
