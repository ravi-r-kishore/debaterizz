// The DebateRizz logo: the mark as inline SVG, and the mark with the wordmark as real text.
import { strings } from '../../app/strings';

// Two overlapping speech bubbles. Proposition: gold, square corners, a square cut-out.
// Opposition: red, round corners, a round cut-out. The cues are shapes, not only colour.
const PROP_PATH =
  'M12 8H30a8 8 0 0 1 8 8V28a8 8 0 0 1-8 8H22L10 48L12 36a8 8 0 0 1-8-8V16a8 8 0 0 1 8-8Z' +
  'M14 16h10v10H14Z';
const OPP_PATH =
  'M40 22H46a14 14 0 0 1 14 14V60L48 50H40a14 14 0 0 1-14-14a14 14 0 0 1 14-14Z' +
  'M37 36a6 6 0 1 0 12 0a6 6 0 1 0-12 0Z';

interface MarkProps {
  /** Text alternative when the mark stands alone. */
  title?: string;
  /** True when the word "DebateRizz" is right beside it. */
  decorative?: boolean;
  /** One colour (currentColor), for print and single-colour uses. */
  mono?: boolean;
  size?: number;
}

export function LogoMark({ title, decorative = false, mono = false, size = 32 }: MarkProps) {
  const hidden = decorative || !title;
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      role={hidden ? undefined : 'img'}
      aria-label={hidden ? undefined : title}
      aria-hidden={hidden ? 'true' : undefined}
      focusable="false"
    >
      <path d={PROP_PATH} fill={mono ? 'currentColor' : 'var(--prop)'} fillRule="evenodd" />
      <path
        d={OPP_PATH}
        fill={mono ? 'currentColor' : 'var(--opp)'}
        fillRule="evenodd"
        stroke="var(--surface)"
        strokeWidth="3"
        paintOrder="stroke"
      />
    </svg>
  );
}

/** Mark plus the wordmark as real text (never text inside an image). */
export function Logo({ mono = false }: { mono?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <LogoMark decorative mono={mono} />
      <span className="text-base font-bold sm:text-lg">{strings.appName}</span>
    </span>
  );
}
