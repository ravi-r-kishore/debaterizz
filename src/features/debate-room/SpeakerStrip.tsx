// View: the strip of WSDC speeches showing whose turn it is.
import { Circle, Square } from 'lucide-react';
import { speechOrder, type PresetName } from '../../lib/wsdc/presets';
import { roomStrings as s } from './strings';

/** Six numbered speeches in Prop/Opp order, then the two replies. The current one is highlighted and named in text, not colour alone. */
export function SpeakerStrip({ preset, index, names }: { preset: PresetName; index: number; names: Record<string, string> }) {
  const slots = speechOrder(preset);
  return (
    <section aria-labelledby="strip-h" className="space-y-2">
      <h2 id="strip-h" className="text-lg">{s.speakersTitle}</h2>
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {slots.map((sp, i) => {
          const key = `${sp.side}${sp.kind === 'reply' ? 'r' : sp.position}`;
          const now = i === index;
          return (
            <li
              key={key}
              aria-current={now ? 'step' : undefined}
              className={`rounded-input border p-2 ${now ? 'border-brand bg-surface-2' : 'border-border bg-surface'}`}
            >
              <span className={`inline-flex items-center gap-1 font-bold ${sp.side === 'prop' ? 'text-prop' : 'text-opp'}`}>
                {sp.side === 'prop' ? <Square aria-hidden="true" size={12} fill="currentColor" /> : <Circle aria-hidden="true" size={12} fill="currentColor" />}
                {i + 1}. {s.slotShort(sp.side, sp.kind, sp.position)}</span>
              <span className="block text-muted">{names[key] ?? ''}</span>
              {now ? <span className="block font-semibold">{s.current}</span> : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
