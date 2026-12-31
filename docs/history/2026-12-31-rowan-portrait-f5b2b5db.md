# Rowan’s portrait in Headquarters

The [resident directory and map](../../apps/client/ui/common.tsx) showed a compass for Rowan. His [overhead badge](../../apps/client/play/emblems.ts) sampled beyond the last row of the twelve-face portrait sheet. The two views now share the same portrait choices. [Rowan’s illustration](../../apps/client/public/art/rowan.webp) follows his in-game model and the existing [illustration style](../../assets/illustrations.json). The badge crops closer to his face so the eyes and moustache remain visible. Rendering Vesper’s whole SVG also fixes a blank badge caused by cropping an image without a fixed pixel size.

The [badge test](../../tests/client.resident-portraits.test.ts) reproduced both invalid crops and passes across all residents. An isolated Chromium preview compared Vaelor, Rowan and Vesper at 135, 52 and 29 pixels in the directory style and at 32 and 18 pixels on canvas.
