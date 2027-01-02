# Lists and tooltips

About 50 dropdowns and 200 tooltips used the browser's own look. Both now have a single layer each, so no screen needs its own component.

- [Lists](../../apps/client/play/picker.ts) open in place of the browser's list. The `<select>` stays in the page and keeps its value, label and events. Screens, form labels and browser tests carry on unchanged, and a new select needs no extra code. An option can set `data-tint` for a color, as rarities do. The trade-off is that the layer must handle presses, touches, keys and controllers itself.
- [Tooltips](../../apps/client/play/tips.ts) read the ordinary `title`. The attribute is emptied while the pointer rests on the element so the browser stays quiet, and returns afterwards. An element with no other name borrows the text as its label meanwhile. SVG shapes use `data-tip`. Keyboard and controller focus also shows them. Touch does not, as before.
- On a controller, confirm now opens a list. It used to step to the next choice. Left and right still step, and button assignments keep their preview and confirm flow.

Both sit in the browser's popover layer, above dialogs. Without popover support, the browser's own controls remain. The [list and tooltip check](../../tests/hud/pickers.ts) covers mouse, keyboard, controller navigation and emulated touch. [Unit tests](../../tests/client.pickers.test.ts) cover placement, typing and text splitting. No physical phone or controller was tested.
