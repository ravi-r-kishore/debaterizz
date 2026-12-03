// T-066: wires the live data (timer, call clock, queue, chat, links, poll) to the room layout.
// The server decides every rule; this file only fetches, listens, and shows plain words.
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { PRESETS, speechOrder } from '../../lib/wsdc/presets';
import { addLink, applyEvent, deleteMessage, fetchPanel, listenPanel, muteUser, removeLink, sendMessage, type ChatResult } from '../chat/chat';
import { batcher, castVote, closeVoting, fetchSummary, listenPoll, type PollSummary } from '../poll/debatePoll';
import type { RosterEntry } from '../debates/list';
import { listStrings } from '../debates/listStrings';
import { callView, fetchCallClock, type CallClockServer } from '../timer/callClock';
import { answerPoi, askPoi, fetchQueue, listenQueue, poiStrings, type PoiItem } from '../timer/poi';
import { controlTimer, fetchTimer, listenTimer, localView, timerStrings, type ServerTimer, type TimerAction } from '../timer/sharedTimer';
import { QueuePanel } from './QueuePanel';
import { RoomLayout } from './RoomLayout';
import { SidePanel } from './SidePanel';
import { SpeakerStrip } from './SpeakerStrip';
import { LinksTab, ChatTab, PollTab } from './Tabs';
import { TimerCard } from './TimerCard';
import { roomStrings as s } from './strings';

export interface LiveRoomProps {
  debateId: string;
  motion: string;
  status: 'live' | 'open' | 'scheduled' | 'finished' | 'cancelled';
  roster: RosterEntry[];
  myId: string | null;
  isModerator: boolean;
  meet: React.ReactNode;
}

const chatWords = (r: Extract<ChatResult, { ok: false }>) => s.chat[r.reason];

export function LiveRoom({ debateId, motion, status, roster, myId, isModerator, meet }: LiveRoomProps) {
  const [timer, setTimer] = useState<{ t: ServerTimer; offset: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [call, setCall] = useState<{ c: CallClockServer; offset: number } | null>(null);
  const [queue, setQueue] = useState<PoiItem[]>([]);
  const [panel, dispatch] = useReducer(applyEvent, { messages: [], links: [] });
  const [summary, setSummary] = useState<PollSummary | null>(null);
  const [msg, setMsg] = useState<Record<'timer' | 'queue' | 'chat' | 'links' | 'poll', string | null>>({ timer: null, queue: null, chat: null, links: null, poll: null });
  const say = useCallback((k: keyof typeof msg, v: string | null) => setMsg((m) => ({ ...m, [k]: v })), []);
  const offset = useRef(0);

  const mine = roster.find((r) => r.user_id === myId) ?? null;
  const isSpeaker = mine?.role === 'speaker';
  const canPost = mine !== null || isModerator;

  useEffect(() => {
    let dead = false;
    const stops: Array<() => void> = [];
    const load = () => {
      void fetchTimer(debateId).then((r) => !dead && (offset.current = r.offsetMs, setTimer({ t: r.timer, offset: r.offsetMs }))).catch(() => say('timer', timerStrings.error));
      void fetchQueue(debateId).then((q) => !dead && setQueue(q)).catch(() => undefined);
      void fetchPanel(debateId).then((p) => !dead && dispatch({ type: 'load', ...p })).catch(() => undefined);
      void fetchCallClock(debateId).then((r) => !dead && setCall({ c: r.clock, offset: r.offsetMs })).catch(() => undefined);
    };
    load();
    void fetchSummary(debateId).then((x) => !dead && setSummary(x)).catch(() => undefined);
    const poll = batcher<PollSummary>((x) => setSummary((old) => (old ? { ...x, mine_before: old.mine_before, mine_after: old.mine_after } : x)));
    const onStatus = (st: string) => {
      if (st === 'SUBSCRIBED') load();
    };
    stops.push(
      listenTimer(debateId, (t) => setTimer({ t, offset: offset.current }), onStatus),
      listenQueue(debateId, setQueue),
      listenPanel(debateId, dispatch),
      listenPoll(debateId, poll.push),
      poll.stop,
    );
    return () => {
      dead = true;
      stops.forEach((f) => f());
    };
  }, [debateId, say]);

  const running = timer?.t.status === 'running';
  useEffect(() => {
    if (!running && !call?.c.running) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [running, call?.c.running]);

  const protectedMs = timer ? PRESETS[timer.t.preset].protectedMs : 0;
  const tv = useMemo(() => (timer ? localView(timer.t, timer.offset, protectedMs, now) : null), [timer, protectedMs, now]);
  const cv = call ? callView(call.c, call.offset, now) : null;

  const control = useCallback(async (a: TimerAction) => {
    const r = await controlTimer(debateId, a);
    if (r.result === 'ok') {
      offset.current = r.offsetMs;
      setTimer({ t: r.timer, offset: r.offsetMs });
      say('timer', null);
    } else say('timer', timerStrings[r.result]);
  }, [debateId, say]);

  const ask = useCallback(async (kind: 'poi' | 'floor') => {
    const r = await askPoi(debateId, kind);
    say('queue', r.ok ? null : poiStrings[r.reason === 'closed' ? 'refused' : r.reason]);
  }, [debateId, say]);

  const phase = timer?.t.status === 'finished' ? 'after' : timer ? 'before' : null;
  const names: Record<string, string> = {};
  for (const r of roster) if (r.role === 'speaker' && r.side && r.position) names[`${r.side}${r.position}`] = r.display_name;

  if (!timer || !tv) {
    return <p role="status">{timerStrings.reconnecting}</p>;
  }
  return (
    <RoomLayout
      debateId={debateId}
      motion={motion}
      statusLabel={listStrings.status[status]}
      meet={meet}
      onPoiKey={isSpeaker && tv.poiAllowed ? () => void ask('poi') : undefined}
      timer={
        <TimerCard
          view={tv}
          status={timer.t.status}
          index={timer.t.index}
          total={speechOrder(timer.t.preset).length}
          canControl={isModerator}
          callMessage={cv?.message ?? null}
          message={msg.timer}
          onControl={(a) => void control(a)}
        />
      }
      strip={<SpeakerStrip preset={timer.t.preset} index={timer.t.index} names={names} />}
      queue={
        <QueuePanel
          queue={queue}
          myId={myId}
          isSpeaker={isSpeaker}
          isModerator={isModerator}
          poiAllowed={tv.poiAllowed}
          message={msg.queue}
          onAsk={(k) => void ask(k)}
          onAnswer={(id, a) => void answerPoi(id, a).then((r) => say('queue', r.ok ? null : poiStrings[r.reason === 'closed' ? 'refused' : r.reason]))}
        />
      }
      side={
        <SidePanel
          chat={
            <ChatTab
              messages={panel.messages}
              isModerator={isModerator}
              canPost={canPost && status === 'live'}
              message={msg.chat}
              onSend={async (t) => {
                const r = await sendMessage(debateId, t);
                say('chat', r.ok ? null : chatWords(r));
                return r.ok;
              }}
              onDelete={(id) => void deleteMessage(id)}
              onMute={(uid) => void muteUser(debateId, uid, 30).then((r) => say('chat', r.ok ? null : chatWords(r)))}
            />
          }
          links={
            <LinksTab
              links={panel.links}
              isModerator={isModerator}
              canPost={canPost && status === 'live'}
              message={msg.links}
              onAdd={async (title, url) => {
                const r = await addLink(debateId, title, url);
                say('links', r.ok ? null : chatWords(r));
                return r.ok;
              }}
              onRemove={(id) => void removeLink(id)}
            />
          }
          poll={
            <PollTab
              summary={summary}
              phase={phase}
              canVote={canPost && !isSpeaker}
              canClose={isModerator}
              message={msg.poll}
              onVote={(v) =>
                phase &&
                void castVote(debateId, phase, v).then(async (r) => {
                  say('poll', r.ok ? null : s.poll[r.reason]);
                  if (r.ok) setSummary(await fetchSummary(debateId));
                })
              }
              onClose={() => void closeVoting(debateId).then(async (r) => (r.ok ? setSummary(await fetchSummary(debateId)) : say('poll', s.poll[r.reason])))}
            />
          }
        />
      }
    />
  );
}
