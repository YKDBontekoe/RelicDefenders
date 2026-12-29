import { realm, party, me, interact, inspect, working } from '../../store';
import { join as joinGame } from '../../net';
import { Link2, Eye, Send } from 'lucide-preact';
import { Button, IconButton } from '../common';
import type { Social } from '../../../../packages/progression';
import { useState, useRef, useEffect } from 'preact/hooks';
import { Empty, onlineStatus, agentName } from './offers';
import { InviteButton } from './contacts';

function parseInvite(body: string) {
  try {
    const url = new URL(body);
    const room = url.searchParams.get('party'),
      invite = url.searchParams.get('invite'),
      r = url.searchParams.get('realm');
    if (
      url.origin === location.origin &&
      url.pathname === '/' &&
      room &&
      invite &&
      /^[\w-]{1,80}$/.test(room) &&
      /^[\w-]{1,80}$/.test(invite) &&
      (r === 'eternal' || r === 'seasonal')
    )
      return { room, invite, realm: r };
  } catch {
    // Most messages are ordinary text and have no invitation to parse.
  }
  return null;
}
function MessageBody({ body, mine }: { body: string; mine: boolean }) {
  const params = parseInvite(body);
  if (!params) return <p>{body}</p>;
  const wrong = params.realm !== realm.value;
  const enter = async () => {
    if (!params || wrong || party.value) return;
    await joinGame(params.room, params.invite);
  };
  return (
    <div class="row wrap">
      <Link2 />
      <b>Party invitation</b>
      <small>{params.realm === 'eternal' ? 'Eternal' : 'Seasonal'}</small>
      {mine ? (
        <span class="leaf">Sent</span>
      ) : wrong ? (
        <small>Switch realms to join.</small>
      ) : party.value ? (
        <small>
          {party.value.id === params.room ? 'In this party' : 'Leave your current party to join.'}
        </small>
      ) : (
        <Button accent="teal" onClick={() => void enter()}>
          Join party
        </Button>
      )}
    </div>
  );
}
export function Messages({
  data,
  selected,
  change,
}: {
  data: Social;
  selected: string;
  change: (id: string) => void;
}) {
  const p = me();
  const selectedFriend = data.friends.find((f) => f.id === selected) ?? data.friends[0];
  const [body, edit] = useState('');
  const thread = useRef<HTMLDivElement>(null);
  const entries = data.messages.filter(
    (e) => e.from.id === selectedFriend?.id || e.to.id === selectedFriend?.id,
  );
  const lastSentAt = entries.at(-1)?.time;
  useEffect(() => {
    if (thread.current) thread.current.scrollTop = thread.current.scrollHeight;
  }, [selectedFriend?.id, lastSentAt]);
  if (!selectedFriend)
    return (
      <Empty title="No conversations">
        <p>Add a friend to exchange messages and party invitations.</p>
      </Empty>
    );
  const send = () => {
    if (!body.trim()) return;
    void interact({ type: 'message', player: selectedFriend.id, body: body.trim() }).then((v) => {
      if (v) edit('');
    });
  };
  return (
    <div class="stack grow">
      <div class="row">
        <select
          aria-label="Conversation"
          class="grow"
          value={selectedFriend.id}
          onChange={(e) => {
            change(e.currentTarget.value);
            edit('');
          }}
        >
          {data.friends.map((f) => (
            <option value={f.id}>
              {onlineStatus(f.id) ? 'Online · ' : ''}
              {agentName(f)}
            </option>
          ))}
        </select>
        <InviteButton player={selectedFriend} />
        <IconButton title="Inspect friend" onClick={() => void inspect(selectedFriend.id)}>
          <Eye />
        </IconButton>
      </div>
      <div class="scroll grow directThread" ref={thread} role="log" aria-live="polite">
        {!entries.length && (
          <Empty title={'Message ' + selectedFriend.name}>
            <p>Only friends can exchange direct messages.</p>
          </Empty>
        )}
        {entries.map((e) => (
          <div class={'directLine ' + (e.from.id === p.id ? 'mine' : '')}>
            <small>
              {e.from.id === p.id ? 'You' : e.from.name} ·{' '}
              {new Date(e.time).toLocaleString(undefined, {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </small>
            <MessageBody body={e.body} mine={e.from.id === p.id} />
          </div>
        ))}
      </div>
      <form
        class="row"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <input
          type="text"
          maxLength={300}
          placeholder="Write a message"
          aria-label="Message"
          value={body}
          class="grow"
          autoComplete="off"
          onInput={(e) => edit(e.currentTarget.value)}
        />
        <Button accent="teal" type="submit" disabled={!body.trim() || working.value}>
          <Send />
          Send
        </Button>
      </form>
      <small>Recent direct messages are kept for 30 days.</small>
    </div>
  );
}
