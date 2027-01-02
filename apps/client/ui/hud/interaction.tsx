import { UpgradeStats, upgradeEffect } from './upgrade';
import { useEffect } from 'preact/hooks';
import { Dialog } from '../common/dialog';
import type { Context } from './context';
import {
  building,
  interactPrompt,
  decor,
  reason,
  cancel,
  upgradeId,
  branch,
  slotKeys,
} from '../../play/controls';
import { mapView, pocket, chatOpen, messages, snap, toast } from '../../store';
import { Pickup } from '../pickup';
import { touchUI } from '../../play/touchViewport';
import { TouchControls } from '../touch';
import { MeetPrompt } from '../residents';
import type { Player } from '../../../../packages/sim/types';
import { timer, Bar, Button } from '../common';
import { leave, chat } from '../../net';
import { defenses } from '../../../../packages/content';
import { improveCost } from '../../../../packages/sim/build';
import { upgrades } from '../../play/defensePlacement';
import { key } from '../../settings';

export function Interaction({ s, p, exploring }: Context) {
  const b = building.value,
    map = mapView.value,
    alive = p.state === 'alive',
    prompt = interactPrompt.value,
    info = pocket.value;
  return (
    <>
      {!map &&
        (!alive ? (
          <Downed p={p} />
        ) : b || decor.value || exploring ? (
          <div class={'cross ' + (b || decor.value ? (reason.value ? 'bad' : 'good') : '')}>
            <i />
            <i />
            <i />
            <i />
            <b />
          </div>
        ) : null)}
      {!map && alive && !b && !decor.value && info && info.drops.length > 0 && (
        <Pickup p={p} info={info} difficulty={s.config.difficulty} />
      )}
      {touchUI.value && !map && (
        <TouchControls p={p} exploring={exploring} finished={s.phase === 'postmatch'} />
      )}
      {!touchUI.value && !map && prompt && (prompt.promptKind !== 'loot' || b || !info?.drops.length) && (
        <MeetPrompt prompt={prompt} />
      )}
    </>
  );
}
function Downed({ p }: { p: Player }) {
  return (
    <div class="downed glass">
      <h2>{p.state === 'down' ? 'Downed' : p.state === 'dead' ? 'Spectating' : 'Extracted'}</h2>
      <p>
        {p.state === 'down'
          ? 'Get a kill or have an ally revive you.'
          : p.state === 'dead'
            ? p.timer < 0
              ? pocket.value?.frontier?.active
                ? 'A life returns every five cleared waves. Your defenses keep fighting.'
                : 'No respawn until next wave.'
              : 'Returning in ' + timer(p.timer / 30)
            : 'Your rewards are safe.'}
      </p>
      {p.state === 'down' && (
        <>
          <b>{timer(p.timer / 30)}</b>
          <Bar val={p.revive} max={120} />
        </>
      )}
      {p.state === 'extracted' && (
        <Button accent="gold" onClick={() => void leave()}>
          Return to camp
        </Button>
      )}
    </div>
  );
}
export function Chat() {
  return (
    <>
      {touchUI.value && chatOpen.value && (
        <button class="touchChatDismiss" aria-label="Close chat" onClick={cancel} />
      )}
      {chatOpen.value ? (
        <form
          class="chatbox glass"
          onSubmit={(e) => {
            e.preventDefault();
            chat((e.currentTarget.elements.namedItem('text') as HTMLInputElement).value);
            chatOpen.value = false;
          }}
        >
          {messages.value.slice(-7).map((m) => (
            <p>
              <b class="aqua">{m.name}</b> {m.text}
            </p>
          ))}
          <input
            name="text"
            maxLength={230}
            aria-label="Party chat"
            placeholder="Party chat"
            ref={(el) => {
              if (el) el.focus();
            }}
          />
          <Button type="submit">Send</Button>
          {touchUI.value && (
            <Button data-sound="back" onClick={cancel}>
              Cancel
            </Button>
          )}
        </form>
      ) : null}
    </>
  );
}
export function Evolution() {
  const quote = upgradeId.value;
  const target = quote && snap.value?.towers.find((t) => t.id === quote.id && t.tier === quote.tier);
  const stale = !!quote && !target;
  useEffect(() => {
    if (stale && upgradeId.peek() === quote) {
      upgradeId.value = undefined;
      toast('Defense changed. Check this defense again.', true);
    }
  }, [stale, quote]);
  return (
    <>
      {target && (
        <Dialog title={'Level ' + (target.tier + 1) + ' · ' + defenses[target.kind].name}>
          <p>
            {target.tier === 2 ? 'Choose a specialization' : 'Choose an evolution'} ·{' '}
            {snap.value?.phase === 'fortress' ? 'Free' : improveCost(target) + ' mana'} · Full repair
          </p>
          {upgrades(target).map((name, i) => (
            <Button class="upgradeChoice" onClick={() => branch(i)}>
              <span>
                <kbd>{key(slotKeys[i])}</kbd> {name}
                <small class="honey">{upgradeEffect(target, i)}</small>
              </span>
              <UpgradeStats tower={target} quote={snap.value?.upgrades?.[target.id]} branch={i} />
            </Button>
          ))}
          <Button data-pad-dismiss="" onClick={cancel}>
            Cancel
          </Button>
        </Dialog>
      )}
    </>
  );
}
