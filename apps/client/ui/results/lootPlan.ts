export const galleryPage = 7;
/** Legendary gear and better gets a longer look and a brighter burst. */
export const grandTier = 4;

const lead = 480;
const beat = 430;
const savor = 320;
const hush = 560;
const finale = 1900;

/** When each find turns over, in milliseconds. Cores open first, then the front page of gear
 * from its weakest piece up. `tiers` lists that page best first, as the gallery shows it. */
export function revealPlan(cores: number, tiers: number[]) {
  const page = tiers.slice(0, galleryPage).reverse();
  const at: number[] = [];
  let time = lead;
  for (let i = 0; i < cores; i++) {
    at.push(time);
    time += beat;
  }
  for (const [i, tier] of page.entries()) {
    if (i && i === page.length - 1) time += hush;
    at.push(time);
    time += beat + (tier >= grandTier ? savor : 0);
  }
  return { at, end: at.length ? at[at.length - 1] + (page.length ? finale : beat) : 0 };
}
