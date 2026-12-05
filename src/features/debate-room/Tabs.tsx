// Views for the three side panel tabs: chat, source links and the audience poll. They only draw and
// call back; the data and the rules live in features/chat and features/poll and in the database.
import { Circle, Square } from 'lucide-react';
import { useState } from 'react';
import type { ChatMessage, SourceLink } from '../chat/chat';
import { agreePercent, type PollSummary } from '../poll/debatePoll';
import { roomStrings as s } from './strings';

const btn = 'min-h-11 rounded-full border border-border bg-surface px-4 font-semibold disabled:opacity-50';
const field = 'min-h-11 w-full rounded-input border border-border bg-surface px-3';

export interface ChatTabProps {
  messages: ChatMessage[];
  isModerator: boolean;
  canPost: boolean;
  message: string | null;
  onSend: (text: string) => Promise<boolean>;
  onDelete: (id: string) => void;
  onMute: (userId: string) => void;
}

export function ChatTab({ messages, isModerator, canPost, message, onSend, onDelete, onMute }: ChatTabProps) {
  const [text, setText] = useState('');
  const [paused, setPaused] = useState(false);
  const [frozen, setFrozen] = useState<ChatMessage[] | null>(null);
  const shown = paused && frozen ? frozen : messages;
  return (
    <div className="space-y-3">
      <button
        type="button"
        aria-pressed={paused}
        className={btn}
        onClick={() => {
          setFrozen(paused ? null : messages);
          setPaused(!paused);
        }}
      >
        {paused ? s.chat.resume : s.chat.pause}
      </button>
      {paused ? <p role="status">{s.chat.paused}</p> : null}
      {shown.length === 0 ? (
        <p className="text-muted">{s.chat.empty}</p>
      ) : (
        <div role="log" aria-label={s.chat.tabChat}>
        <ul className="space-y-2">
          {shown.map((m) => (
            <li key={m.id} className="rounded-input bg-surface p-2">
              <span className="font-semibold">{m.name}:</span> {m.text}
              {isModerator ? (
                <span className="ml-2 inline-flex gap-2">
                  <button type="button" className="min-h-11 underline" onClick={() => onDelete(m.id)}>{s.chat.remove}<span className="sr-only"> message from {m.name}</span></button>
                  <button type="button" className="min-h-11 underline" onClick={() => onMute(m.user_id)}>{s.chat.mute}<span className="sr-only">: {m.name}</span></button>
                </span>
              ) : null}
            </li>
          ))}
        </ul>
        </div>
      )}
      {canPost ? (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void onSend(text).then((ok) => ok && setText(''));
          }}
        >
          <label htmlFor="chat-text" className="block font-semibold">{s.chat.chatLabel}</label>
          <input id="chat-text" className={field} value={text} maxLength={s.chat.maxLength} autoComplete="off" placeholder={s.chat.placeholder} onChange={(e) => setText(e.target.value)} />
          <button type="submit" className={btn} disabled={text.trim() === ''}>{s.chat.send}</button>
        </form>
      ) : null}
      {message ? <p role="status">{message}</p> : null}
    </div>
  );
}

export interface LinksTabProps {
  links: SourceLink[];
  isModerator: boolean;
  canPost: boolean;
  message: string | null;
  onAdd: (title: string, url: string) => Promise<boolean>;
  onRemove: (id: string) => void;
}

export function LinksTab({ links, isModerator, canPost, message, onAdd, onRemove }: LinksTabProps) {
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  return (
    <div className="space-y-3">
      {links.length === 0 ? (
        <p className="text-muted">{s.chat.linksEmpty}</p>
      ) : (
        <ul className="space-y-2">
          {links.map((l) => (
            <li key={l.id} className="rounded-input bg-surface p-2">
              <a href={l.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-11 items-center font-semibold underline">
                {l.title}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
              <span className="text-muted"> · {l.name}</span>
              {isModerator ? (
                <button type="button" className="ml-2 min-h-11 underline" onClick={() => onRemove(l.id)}>{s.chat.remove}<span className="sr-only"> link {l.title}</span></button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {canPost ? (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void onAdd(title, url).then((ok) => {
              if (ok) {
                setTitle('');
                setUrl('');
              }
            });
          }}
        >
          <label htmlFor="link-title" className="block font-semibold">{s.chat.linkTitle}</label>
          <input id="link-title" className={field} value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
          <label htmlFor="link-url" className="block font-semibold">{s.chat.linkUrl}</label>
          <input id="link-url" type="url" inputMode="url" className={field} value={url} onChange={(e) => setUrl(e.target.value)} />
          <button type="submit" className={btn} disabled={title.trim() === '' || url.trim() === ''}>{s.chat.addLink}</button>
        </form>
      ) : null}
      {message ? <p role="status">{message}</p> : null}
    </div>
  );
}

export interface PollTabProps {
  summary: PollSummary | null;
  phase: 'before' | 'after' | null;
  canVote: boolean;
  canClose: boolean;
  message: string | null;
  onVote: (v: 'prop' | 'opp') => void;
  onClose: () => void;
}

function Bar({ label, counts }: { label: string; counts: { prop: number; opp: number } | null }) {
  const pct = agreePercent(counts);
  if (pct === null) return <p className="text-muted">{label}: {s.poll.hidden}</p>;
  return (
    <div className="space-y-1 rounded-card border border-border bg-surface p-3">
      <p className="font-semibold">{label}</p>
      <div aria-hidden="true" className="flex h-3 overflow-hidden rounded-full bg-opp"><div className="h-3 bg-prop" style={{ width: `${pct}%` }} /></div>
      <p className="flex flex-wrap gap-x-4 text-sm">
        <span className="inline-flex items-center gap-1 text-prop"><Square aria-hidden="true" size={14} fill="currentColor" />{pct}% {s.poll.agree.toLowerCase()}</span>
        <span className="inline-flex items-center gap-1 text-opp"><Circle aria-hidden="true" size={14} fill="currentColor" />{100 - pct}% {s.poll.disagree.toLowerCase()}</span>
      </p>
    </div>
  );
}

export function PollTab({ summary, phase, canVote, canClose, message, onVote, onClose }: PollTabProps) {
  const mine = phase === 'before' ? summary?.mine_before : phase === 'after' ? summary?.mine_after : null;
  return (
    <div className="space-y-3">
      <p className="font-semibold">{s.poll.question}</p>
      {canVote && phase && !mine && !summary?.closed ? (
        <div className="flex gap-2">
          <button type="button" className={btn} onClick={() => onVote('prop')}>{s.poll.agree}</button>
          <button type="button" className={btn} onClick={() => onVote('opp')}>{s.poll.disagree}</button>
        </div>
      ) : null}
      {mine ? <p role="status">{phase === 'before' ? s.poll.votedBefore : s.poll.votedAfter}</p> : null}
      {summary?.closed ? <p>{s.poll.closed}</p> : null}
      {summary ? <Bar label="Before" counts={summary.before} /> : null}
      {summary?.closed ? <Bar label="After" counts={summary.after} /> : null}
      {summary?.closed && summary.shift ? (
        <div>
          <h3 className="text-base">{s.poll.shiftTitle}</h3>
          <ul>
            <li>{summary.shift.to_prop} {s.poll.toProp}</li>
            <li>{summary.shift.to_opp} {s.poll.toOpp}</li>
            <li>{summary.shift.stayed} {s.poll.stayed}</li>
          </ul>
        </div>
      ) : null}
      {canClose && !summary?.closed ? <button type="button" className={btn} onClick={onClose}>{s.poll.closeVoting}</button> : null}
      {message ? <p role="status">{message}</p> : null}
    </div>
  );
}
