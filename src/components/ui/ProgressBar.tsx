/** Progress with a number as well as a bar, so colour is never the only cue. */
export function ProgressBar({ value, label }: { value: number; label: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className="flex items-center gap-3">
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={v}
        className="h-2 flex-1 overflow-hidden rounded-full bg-surface-raised"
      >
        <div className="h-full rounded-full bg-xp" style={{ width: `${v}%` }} />
      </div>
      <span className="tabular text-sm text-muted">{v}%</span>
    </div>
  );
}
