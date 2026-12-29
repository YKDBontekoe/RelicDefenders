import { curses, formatStats, outcomes, type Gear } from '../../../packages/progression';

export function CurseDetails({ gear }: { gear: Gear }) {
  const receipt = gear.merchant;
  if (!receipt) return null;
  return (
    <div class="sealProperties">
      <strong>{outcomes[receipt.outcome].name} seal</strong>
      {receipt.curses.map((id) => {
        const curse = curses[id];
        return (
          <div class="sealCurse" key={id}>
            <b>{curse.name}</b>
            {Object.entries(curse.stats).map(([key, n]) => (
              <span key={key} class={n < 0 ? 'warn' : 'aqua'}>
                {formatStats({ [key]: n })}
              </span>
            ))}
          </div>
        );
      })}
      {receipt.curses.length > 0 && <small>Applies while equipped. Each named curse counts once.</small>}
    </div>
  );
}
