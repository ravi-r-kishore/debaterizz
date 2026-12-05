// Design kit: dropdown menu built on Radix (keyboard and screen reader friendly).
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { ChevronDown } from 'lucide-react';

export interface MenuEntry {
  id: string;
  label: string;
  onSelect: () => void;
}

/** Dropdown menu on Radix: keyboard open, arrow keys, Escape to close. */
export function Menu({ label, items }: { label: string; items: MenuEntry[] }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className="inline-flex min-h-11 min-w-11 items-center gap-1 rounded-full border border-border bg-surface px-4 font-medium text-text">
        {label}
        <ChevronDown aria-hidden="true" size={16} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          className="z-50 min-w-40 rounded-card border border-border bg-surface p-1 text-text shadow-modal"
        >
          {items.map((i) => (
            <DropdownMenu.Item
              key={i.id}
              onSelect={i.onSelect}
              className="flex min-h-11 cursor-pointer items-center rounded-input px-3 data-[highlighted]:bg-surface-raised"
            >
              {i.label}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
