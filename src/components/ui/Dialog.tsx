// Design kit: modal dialogs built on Radix, including the "are you sure?" ConfirmDialog.
import * as RadixDialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from './Button';
import { uiStrings as s } from './strings';

/** Modal dialog on Radix: focus is trapped, Escape closes, the title names it. */
export function Dialog({
  title,
  trigger,
  children,
  open,
  onOpenChange,
}: {
  title: string;
  trigger?: ReactNode;
  children: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger ? <RadixDialog.Trigger asChild>{trigger}</RadixDialog.Trigger> : null}
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-40 bg-text/50" />
        <RadixDialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-1/2 z-50 w-[min(32rem,92vw)] -translate-x-1/2 -translate-y-1/2 rounded-panel border border-border bg-surface p-6 text-text shadow-modal"
        >
          <div className="flex items-start justify-between gap-3">
            <RadixDialog.Title className="text-xl font-semibold">{title}</RadixDialog.Title>
            <RadixDialog.Close
              aria-label={s.close}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full"
            >
              <X aria-hidden="true" size={20} />
            </RadixDialog.Close>
          </div>
          <div className="mt-3">{children}</div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

/** Anything permanent asks first. Cancel is the safe choice. */
export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  cancelLabel,
  onConfirm,
  trigger,
  danger = true,
  confirmDisabled = false,
  extra,
}: {
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  trigger: ReactNode;
  danger?: boolean;
  confirmDisabled?: boolean;
  extra?: ReactNode;
}) {
  return (
    <RadixDialog.Root>
      <RadixDialog.Trigger asChild>{trigger}</RadixDialog.Trigger>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-40 bg-text/50" />
        <RadixDialog.Content
          aria-describedby="confirm-body"
          className="fixed left-1/2 top-1/2 z-50 w-[min(28rem,92vw)] -translate-x-1/2 -translate-y-1/2 rounded-panel border border-border bg-surface p-6 text-text shadow-modal"
        >
          <RadixDialog.Title className="text-xl font-semibold">{title}</RadixDialog.Title>
          <p id="confirm-body" className="mt-2 text-muted">
            {body}
          </p>
          {extra}
          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <RadixDialog.Close asChild>
              <Button variant="secondary">{cancelLabel}</Button>
            </RadixDialog.Close>
            <RadixDialog.Close asChild>
              <Button variant={danger ? 'danger' : 'primary'} disabled={confirmDisabled} onClick={onConfirm}>
                {confirmLabel}
              </Button>
            </RadixDialog.Close>
          </div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
