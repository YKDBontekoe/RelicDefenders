import * as game from '../packages/content';
import * as gear from '../packages/progression/catalog';
import { categories, curses, outcomes, seals } from '../packages/progression';
import { codex, collectionAwards, milestones, recipes } from '../packages/progression/collection';
import { skillTree } from '../packages/progression/skills';

// A catalog's index is the persisted ID. Record the name beside it so that a
// swap is visible even if the two entries have identical costs and stats.
function names(items: readonly { name: string }[]) {
  return items.map(({ name }) => name);
}

export function catalogIds() {
  return {
    classes: names(game.classes),
    weapons: names(game.weapons),
    defenses: names(game.defenses),
    priorities: game.priorities,
    branches: game.branches,
    evolutions: game.evolutions,
    supportBranches: game.supportBranches,
    supportEvolutions: game.supportEvolutions,
    abilities: names(game.abilities),
    companions: names(game.pets),
    enemies: names(game.enemies),
    bosses: game.maps.map(({ boss }) => boss),
    maps: names(game.maps),
    interiors: names(game.indoorMaps),
    modes: names(game.modes),
    difficulties: names(game.difficulties),
    modifiers: names(game.modifiers),
    elements: names(game.elements),
    reactions: names(game.reactions),
    facilities: names(game.facilities),
    residents: names(game.npcs),
    curses: names(curses),
    categories: names(categories),
    seals: names(seals),
    outcomes: names(outcomes),
    rooms: gear.rooms,
    decorations: gear.decorations,
    themes: gear.themes,
    lighting: gear.lighting,
    weather: gear.weather,
    tiers: names(gear.tiers),
    sets: names(gear.sets),
    slots: gear.slots,
    materials: gear.regions,
    species: gear.species,
    bodies: gear.bodyTypes,
    hair: gear.hairStyles,
    markings: gear.markings,
    voices: gear.voices,
    poses: gear.poses,
    celebrations: gear.celebrations,
    armorSkins: gear.armorSkins,
    weaponSkins: gear.weaponSkins,
    styleEffects: names(gear.styleEffects),
    hues: gear.hues,
    effects: names(gear.effects),
    uniques: names(gear.uniques),
    runes: names(gear.runeTypes),
    specializations: gear.runeTypes.map(({ specs }) => names(specs)),
    petSkills: names(gear.petSkills),
    petGear: names(gear.petGear),
    petAccessories: gear.petAccessories,
    currencies: gear.currencies,
    recipes: recipes.map(({ op }) => op),
    milestones: milestones.map(({ id }) => id),
    awards: names(collectionAwards),
    // Discovery IDs are strings, independent of the order of categories in the UI.
    discoveries: Object.fromEntries(codex.map(({ id, name }) => [id, name])),
    skills: skillTree.map(({ id, tree, subject, weapon, branch, name }) =>
      [id, tree, subject, weapon ?? '-', branch, name].join(' | '),
    ),
  };
}
