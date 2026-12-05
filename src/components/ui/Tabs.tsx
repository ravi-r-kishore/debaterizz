// Design kit: tabs built on Radix.
import * as RadixTabs from '@radix-ui/react-tabs';
import type { ReactNode } from 'react';

export interface TabItem {
  id: string;
  label: string;
  content: ReactNode;
}

/** Radix tabs: arrow keys move, one panel at a time. */
export function Tabs({ label, tabs }: { label: string; tabs: TabItem[] }) {
  return (
    <RadixTabs.Root defaultValue={tabs[0]?.id}>
      <RadixTabs.List aria-label={label} className="flex gap-2 border-b border-border">
        {tabs.map((t) => (
          <RadixTabs.Trigger
            key={t.id}
            value={t.id}
            className="min-h-11 min-w-11 border-b-2 border-transparent px-4 font-medium text-muted hover:text-text data-[state=active]:border-brand data-[state=active]:text-text"
          >
            {t.label}
          </RadixTabs.Trigger>
        ))}
      </RadixTabs.List>
      {tabs.map((t) => (
        <RadixTabs.Content key={t.id} value={t.id} className="pt-3">
          {t.content}
        </RadixTabs.Content>
      ))}
    </RadixTabs.Root>
  );
}
