// View: the debate room's side panel with Chat, Links and Poll tabs.
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { roomStrings as s } from './strings';

export type TabId = 'chat' | 'links' | 'poll';
const TABS: { id: TabId; label: string }[] = [
  { id: 'chat', label: s.chat.tabChat },
  { id: 'links', label: s.chat.tabLinks },
  { id: 'poll', label: s.tabPoll },
];

export interface SidePanelProps {
  chat: ReactNode;
  links: ReactNode;
  poll: ReactNode;
}

/**
 * Tabs: Chat, Links, Poll. On a phone it is a bottom sheet that opens to half height (closed it is
 * out of the way); from 1024 px up it is always visible in the right column.
 */
export function SidePanel({ chat, links, poll }: SidePanelProps) {
  const [tab, setTab] = useState<TabId>('chat');
  const [sheet, setSheet] = useState(false);
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const panels: Record<TabId, ReactNode> = { chat, links, poll };

  useEffect(() => {
    if (!sheet) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setSheet(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [sheet]);

  const move =(e: KeyboardEvent, i: number) => {
    let next = i;
    if (e.key === 'ArrowRight') next = (i + 1) % TABS.length;
    else if (e.key === 'ArrowLeft') next = (i + TABS.length - 1) % TABS.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = TABS.length - 1;
    else return;
    e.preventDefault();
    setTab(TABS[next]!.id);
    refs.current[TABS[next]!.id]?.focus();
  };

  return (
    <>
      <button
        type="button"
        aria-expanded={sheet}
        aria-controls="side-panel"
        onClick={() => setSheet((v) => !v)}
        className="fixed bottom-3 right-3 z-20 min-h-11 rounded-full bg-brand px-5 font-semibold text-on-brand shadow-modal lg:hidden"
      >
        {sheet ? s.closeSide : s.openSide}
      </button>
      <aside
        id="side-panel"
        aria-label={s.sideTitle}
        className={`${sheet ? 'fixed inset-x-0 bottom-0 z-10 flex h-1/2' : 'hidden'} flex-col gap-2 overflow-hidden rounded-t-panel border border-border bg-bg p-3 lg:static lg:flex lg:h-auto lg:rounded-card`}
      >
        <div role="tablist" aria-label={s.tabsLabel} className="flex gap-2">
          {TABS.map((t, i) => (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[t.id] = el;
              }}
              role="tab"
              type="button"
              id={`tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls={`panel-${t.id}`}
              tabIndex={tab === t.id ? 0 : -1}
              onClick={() => setTab(t.id)}
              onKeyDown={(e) => move(e, i)}
              className={`min-h-11 rounded-full border px-4 font-semibold ${tab === t.id ? 'border-brand bg-surface-2' : 'border-border bg-surface'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {TABS.map((t) => (
          <div
            key={t.id}
            role="tabpanel"
            id={`panel-${t.id}`}
            aria-labelledby={`tab-${t.id}`}
            hidden={tab !== t.id}
            className="min-h-0 flex-1 overflow-y-auto"
          >
            {panels[t.id]}
          </div>
        ))}
      </aside>
    </>
  );
}
