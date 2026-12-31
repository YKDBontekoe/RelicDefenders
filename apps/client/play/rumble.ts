import { effect } from '@preact/signals';
import { clamp } from '../../../packages/sim/move';
import { padActive, settings } from '../settings';
import { page, profile, snap } from '../store';
import { padDevice } from './pad';
import { type Pulse, RumbleReader } from './rumblePulse';

type Actuator = { playEffect?(type: 'dual-rumble', options: object): Promise<unknown> };

/** Drive the motors of the connected controller. Browsers without support stay silent. */
function vibrate({ strong, weak, length }: Pulse, level: number) {
  if (!level) return;
  const actuator = (padDevice() as { vibrationActuator?: Actuator } | undefined)?.vibrationActuator;
  try {
    void actuator
      ?.playEffect?.('dual-rumble', {
        startDelay: 0,
        duration: Math.round(length),
        strongMagnitude: clamp(strong * level, 0, 1),
        weakMagnitude: clamp(weak * level, 0, 1),
      })
      ?.catch(() => {});
  } catch {
    /* A controller can disconnect between the lookup and the pulse. */
  }
}

/** Follow the live match. Only an active controller on the play screen vibrates. */
export function setupRumble() {
  const reader = new RumbleReader();
  effect(() => {
    const s = snap.value;
    const me = profile.peek()?.id;
    if (!s || !me) return;
    const pulse = reader.read(s, me);
    if (!pulse || !padActive.peek() || page.peek() !== 'play' || document.hidden) return;
    vibrate(pulse, settings.peek().rumble / 100);
  });
  // Let the player feel the new strength while moving the slider.
  let level = settings.peek().rumble;
  effect(() => {
    const next = settings.value.rumble;
    if (next !== level && padActive.peek()) vibrate({ strong: 0.8, weak: 0.5, length: 120 }, next / 100);
    level = next;
  });
}
