import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Art } from '../../components/art/Art';
import { motionCover } from '../../components/art/artMap';
import { isPoiShortcut } from '../timer/poi';
import { HelpDialog } from './HelpDialog';
import { roomStrings as s } from './strings';

export interface RoomLayoutProps {
  debateId: string;
  motion: string;
  statusLabel: string;
  meet: ReactNode;
  timer: ReactNode;
  strip: ReactNode;
  queue: ReactNode;
  side: ReactNode;
  /** Called when the P key is pressed outside a text box. */
  onPoiKey?: () => void;
}

/**
 * Debate page layout (PRD 12.6). Dark by default: the room carries the dark token set, so every
 * colour still comes from the tokens. Phone: one column, side panel as a bottom sheet. Desktop
 * (1024 px and up): timer, speakers and queue on the left (timer sticky), side panel on the right.
 */
export function RoomLayout({ debateId, motion, statusLabel, meet, timer, strip, queue, side, onPoiKey }: RoomLayoutProps) {
  const [help, setHelp] = useState(false);
  const closeHelp = useCallback(() => setHelp(false), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (isPoiShortcut({ key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, target: e.target as HTMLElement | null })) onPoiKey?.();
      else if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const t = e.target as HTMLElement | null;
        const tag = t?.tagName?.toUpperCase();
        if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT' && !t?.isContentEditable) setHelp(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onPoiKey]);

  return (
    <div className="dark -mx-4 space-y-4 rounded-panel bg-bg p-4 pb-20 text-text lg:pb-4" role="region" aria-label={s.roomLabel}>
      <div className="space-y-2">
        <Link to={`/debates/${debateId}`} className="inline-flex min-h-11 items-center underline">
          {s.back}
        </Link>
        <p className="text-muted">
          <span className="font-semibold">{statusLabel}</span>
        </p>
        <Art name={motionCover(motion)} className="h-24 w-full rounded-card object-cover" />
        <h1 className="text-2xl md:text-3xl">{motion}</h1>
        <div className="flex flex-wrap items-center gap-3">
          {meet}
          <button type="button" onClick={() => setHelp(true)} aria-keyshortcuts="?" className="min-h-11 rounded-full border border-border bg-surface px-4 font-semibold">
            {s.helpButton}
          </button>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-4">
          <div className="lg:sticky lg:top-2 lg:z-0">{timer}</div>
          {strip}
          {queue}
        </div>
        {side}
      </div>
      <HelpDialog open={help} onClose={closeHelp} />
    </div>
  );
}
