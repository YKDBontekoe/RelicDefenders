import {
  RoomId,
  capacity,
  decorationLimit,
  economy,
  marketFee,
  portalBonus,
  roomCost,
  runeCost,
  type Profile,
} from '../../../packages/progression';

function benefit(p: Profile, room: number) {
  const discount = (rate: number) => Math.round(p.home.rooms[room] * rate * 100) + '% off';
  switch (room) {
    case RoomId.GreatHall:
    case RoomId.TrophyHall:
      return decorationLimit(p) + ' slots';
    case RoomId.Vault:
      return capacity(p) + ' slots';
    case RoomId.RuneLaboratory:
      return runeCost(p).essence + ' Essence';
    case RoomId.Marketplace:
      return marketFee(p, 100) + '% fee';
    case RoomId.PortalChamber:
      return '+' + portalBonus(p, 100) + '% gold';
    case RoomId.Blacksmith:
    case RoomId.ArcaneLibrary:
      return discount(economy.forge.room);
    case RoomId.DefenseWorkshop:
      return discount(economy.forge.relicRoom);
    case RoomId.Armory:
    case RoomId.PetSanctuary:
    case RoomId.TrainingGrounds:
      return discount(economy.mira.room);
  }
}

/** Project only the selected room. Both halls contribute to the same decoration limit. */
export function roomUpgrade(p: Profile, room: number, levels: number[] = p.home.rooms) {
  const level = levels[room];
  const current = { ...p, home: { ...p.home, rooms: levels } };
  const before = benefit(current, room);
  if (!before || level >= economy.forge.roomCap) return { before, level };
  const rooms = levels.slice();
  rooms[room]++;
  const after = benefit({ ...p, home: { ...p.home, rooms } }, room);
  return { before, level, after, cost: roomCost(current, room) };
}
