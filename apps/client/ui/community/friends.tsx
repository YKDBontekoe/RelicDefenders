import type { Social } from '../../../../packages/progression';
import { useState, useEffect } from 'preact/hooks';
import {
  social,
  updateSocial,
  fail,
  interact,
  inspect,
  ask,
  party,
  presence,
  previousRoom,
  me,
} from '../../store';
import { canTravel } from '../../../../packages/contracts';
import { campaignAccess } from '../../../../packages/progression';
import { join } from '../../net';
import { lockReason, roomLocation } from '../party/filters';
import { FriendCode, AddFriend, PlayerLabel, InviteButton, blockPlayer, Requests } from './contacts';
import { Button, Tabs, IconButton } from '../common';
import { tradePeer, Trades } from './trade';
import { Empty, onlineStatus } from './offers';
import { Eye, Trash2, Ban, MessageCircle, ArrowLeftRight } from 'lucide-preact';
import { Messages } from './messages';

function JoinFriend({ id }: { id: string }) {
  const current = party.value ?? previousRoom.value;
  const group = presence.value.rooms.find((r) => r.leader === id && r.id !== current?.id);
  if (!group) return null;
  const lock = lockReason(group, campaignAccess(me()));
  return (
    <Button
      title={lock}
      disabled={!group.joinable || !!lock || (!!current && !canTravel(current))}
      onClick={() => void join(group.id)}
    >
      {group.size >= group.limit
        ? 'Full'
        : !group.joinable
          ? 'Closed'
          : current
            ? 'Switch party'
            : 'Join party'}{' '}
      · {roomLocation(group)}
    </Button>
  );
}

function Blocked({ data }: { data: Social }) {
  return (
    <div class="scroll stack grow">
      {!data.blocked.length && <Empty title="No blocked players" />}
      {data.blocked.map((player) => (
        <div class="friendLine row">
          <PlayerLabel player={player} online={false} />
          <Button onClick={() => void interact({ type: 'unblock', player: player.id }, 'Player unblocked')}>
            Unblock
          </Button>
        </div>
      ))}
    </div>
  );
}
export function Friends() {
  const [tab, setTab] = useState(0),
    [selected, select] = useState('');
  const data = social.value;
  useEffect(() => {
    void updateSocial().catch(fail);
  }, []);
  if (!data)
    return (
      <div class="stack grow">
        <FriendCode />
        <p>Opening contacts…</p>
        <Button onClick={() => void updateSocial().catch(fail)}>Refresh</Button>
      </div>
    );
  const start = (id: string) => {
    const choose = () => {
      select(id);
      setTab(3);
    };
    if (data.trades.some((t) => tradePeer(t).id === id)) choose();
    else
      void interact({ type: 'trade', player: id }, 'Trade opened').then((r) => {
        if (r) choose();
      });
  };
  const mark = (n: number) => (n ? ' · ' + n : '');
  return (
    <div class="stack grow community">
      <FriendCode />
      <Tabs
        tabs={[
          'Friends' + mark(data.friends.length),
          'Requests' + mark(data.incoming.length),
          'Messages',
          'Trades' + mark(data.trades.length),
          'Blocked',
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 0 ? (
        <div class="stack grow">
          <AddFriend />
          <div class="scroll stack grow">
            {!data.friends.length && (
              <Empty title="Invite a friend">
                <p>
                  Share your code above. After they accept, you can chat, send party invitations and trade
                  together.
                </p>
              </Empty>
            )}
            {data.friends
              .slice()
              .sort((a, b) => Number(onlineStatus(b.id)) - Number(onlineStatus(a.id)))
              .map((player) => (
                <div class="friendLine stack tight" key={player.id}>
                  <div class="row">
                    <PlayerLabel player={player} />
                    <InviteButton player={player} />
                    <IconButton title={'Inspect ' + player.name} onClick={() => void inspect(player.id)}>
                      <Eye />
                    </IconButton>
                    <IconButton
                      title={'Remove ' + player.name}
                      onClick={() =>
                        ask(
                          'Remove ' + player.name + '?',
                          'You will need a new request to become friends again.',
                          'Remove',
                          () => void interact({ type: 'remove', player: player.id }),
                        )
                      }
                    >
                      <Trash2 />
                    </IconButton>
                    <IconButton title={'Block ' + player.name} onClick={() => blockPlayer(player)}>
                      <Ban />
                    </IconButton>
                  </div>
                  <div class="row">
                    <Button
                      class="grow"
                      onClick={() => {
                        select(player.id);
                        setTab(2);
                      }}
                    >
                      <MessageCircle />
                      Message
                    </Button>
                    <Button class="grow" onClick={() => start(player.id)}>
                      <ArrowLeftRight />
                      Trade
                    </Button>
                  </div>
                  <JoinFriend id={player.id} />
                </div>
              ))}
          </div>
          {!!data.friends.length && !party.value && (
            <small>Open a party in a mission or at headquarters to send invitations.</small>
          )}
        </div>
      ) : tab === 1 ? (
        <Requests data={data} />
      ) : tab === 2 ? (
        <Messages data={data} selected={selected} change={select} />
      ) : tab === 3 ? (
        <Trades data={data} selected={selected} change={select} start={start} />
      ) : (
        <Blocked data={data} />
      )}
    </div>
  );
}
