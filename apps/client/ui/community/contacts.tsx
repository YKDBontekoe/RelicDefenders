import type { Person, Social } from '../../../../packages/progression';
import { onlineStatus } from './offers';
import { me, act, working, copy, interact, ask, party, snap, link } from '../../store';
import { useState } from 'preact/hooks';
import { Button, IconButton, Head } from '../common';
import { X, Pencil, Copy, UserPlus, Link2, Check, Ban } from 'lucide-preact';

export function PlayerLabel({ player, online = true }: { player: Person; online?: boolean }) {
  const here = onlineStatus(player.id);
  return (
    <div class="grow">
      <div class="row tight">
        <b class="truncate">{player.name}</b>
        {online && <small class={here ? 'leaf' : ''}>{here ? 'Online' : 'Offline'}</small>}
      </div>
      <small>{player.code}</small>
    </div>
  );
}
export function FriendCode() {
  const p = me();
  const [editing, setEditing] = useState(false),
    [name, change] = useState(p.name);
  const save = () =>
    void act({ type: 'name', name: name.trim() }, 'Display name saved').then((v) => {
      if (v) setEditing(false);
    });
  if (editing)
    return (
      <form
        class="row"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <input
          type="text"
          aria-label="Display name"
          class="grow"
          maxLength={24}
          required
          value={name}
          onInput={(e) => change(e.currentTarget.value)}
        />
        <Button type="submit" accent="teal" disabled={!name.trim() || working.value}>
          Save name
        </Button>
        <IconButton title="Cancel rename" onClick={() => setEditing(false)}>
          <X />
        </IconButton>
      </form>
    );
  return (
    <div class="row">
      <h3 class="truncate">{p.name}</h3>
      <IconButton title="Edit display name" onClick={() => setEditing(true)}>
        <Pencil />
      </IconButton>
      <div class="grow" />
      <Button onClick={() => void copy(p.code)} title="Copy friend code">
        <span class="muted">My code</span>
        <b class="honey">{p.code}</b>
        <Copy />
      </Button>
    </div>
  );
}
export function AddFriend() {
  const [code, enter] = useState('');
  return (
    <form
      class="row"
      onSubmit={(e) => {
        e.preventDefault();
        void interact({ type: 'request', code }, 'Friend request sent').then((v) => {
          if (v) enter('');
        });
      }}
    >
      <input
        type="text"
        class="grow"
        maxLength={10}
        value={code}
        aria-label="Friend code"
        placeholder="Enter a friend code"
        autoComplete="off"
        onInput={(e) => enter(e.currentTarget.value.trim().toUpperCase())}
      />
      <Button accent="teal" type="submit" disabled={working.value || code.length !== 10}>
        <UserPlus />
        Add friend
      </Button>
    </form>
  );
}
export function blockPlayer(player: Person) {
  ask(
    'Block ' + player.name + '?',
    'Remove your friendship, hide messages, close trades and prevent new invitations. Both sides recover any reserved goods.',
    'Block',
    () => void interact({ type: 'block', player: player.id }, 'Player blocked'),
  );
}
export function InviteButton({ player }: { player: Person }) {
  if (
    !party.value ||
    party.value.size >= party.value.limit ||
    snap.value?.players.some((p) => p.id === player.id)
  )
    return null;
  return (
    <Button
      onClick={() => {
        const body = link();
        if (body) void interact({ type: 'message', player: player.id, body }, 'Invitation sent');
      }}
      disabled={working.value}
      title={'Send party invite to ' + player.name}
    >
      <Link2 />
      Invite
    </Button>
  );
}
export function Requests({ data }: { data: Social }) {
  return (
    <div class="stack grow">
      <AddFriend />
      <div class="scroll grow stack">
        <Head>Received · {data.incoming.length}</Head>
        {data.incoming.map((p) => (
          <div class="friendLine row wrap">
            <PlayerLabel player={p} online={false} />
            <Button
              accent="teal"
              onClick={() => void interact({ type: 'accept', player: p.id }, p.name + ' added')}
            >
              <Check />
              Accept
            </Button>
            <Button onClick={() => void interact({ type: 'remove', player: p.id })}>Decline</Button>
            <IconButton title={'Block ' + p.name} onClick={() => blockPlayer(p)}>
              <Ban />
            </IconButton>
          </div>
        ))}
        {!data.incoming.length && <p>No pending requests.</p>}
        <Head>Sent · {data.outgoing.length}</Head>
        {data.outgoing.map((p) => (
          <div class="friendLine row">
            <PlayerLabel player={p} online={false} />
            <Button onClick={() => void interact({ type: 'remove', player: p.id })}>Cancel request</Button>
          </div>
        ))}
        {!data.outgoing.length && <p>Share your friend code or add someone by theirs.</p>}
      </div>
    </div>
  );
}
