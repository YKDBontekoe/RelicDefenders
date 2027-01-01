# Settings over the game scene

[Settings](../../apps/client/ui/settings.tsx) keeps six categories visible beside the controls on desktop. Smaller screens put the categories above them. Group spacing, soft color and [backdrop blur](../../apps/client/ui/settings.css) separate controls while preserving the game behind them. Keyboard and controller focus remains visible.

Captions live in Audio. Party voice and the field guide open the relevant category directly. Find action filters keyboard assignments by name or current key. Reset HUD and Reset bindings stay local to their sections, while Reset all asks first. The same browser preferences still save automatically.

The [desktop checks](../../tests/browser.hud.ts) exercise the category list, search, changing preferences and reloading. The [touch checks](../../tests/hud/touch.ts) open every category across six emulated phone and tablet sizes.
