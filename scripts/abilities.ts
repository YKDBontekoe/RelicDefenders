/** Bake the ability drawings into the atlas used by the hotbar, skill tree and camp. */
import sharp from 'sharp';
import { abilityIcons, abilityTile } from './abilityArt';

const columns = 5,
  tile = 192;
const cells = await Promise.all(
  Array.from({ length: abilityIcons }, async (_, n) => ({
    // Draw at twice the size so outlines and facets stay smooth.
    input: await sharp(Buffer.from(abilityTile(n, tile * 2)))
      .resize(tile, tile)
      .png()
      .toBuffer(),
    left: (n % columns) * tile,
    top: Math.floor(n / columns) * tile,
  })),
);
const file = process.argv[2] ?? 'apps/client/public/art/abilities.webp';
await sharp({
  create: { width: tile * columns, height: (tile * abilityIcons) / columns, channels: 3, background: '#000' },
})
  .composite(cells)
  .webp({ quality: 90, smartSubsample: true })
  .toFile(file);
console.log(file);
