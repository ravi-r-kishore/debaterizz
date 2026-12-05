// View: a speaker's own judge feedback on /me/feedback.
import { feedbackStrings as s } from './strings';

export type FeedbackItem = {
  debateId: string;
  motion: string | null;
  style: number;
  content: number;
  strategy: number;
  feedback: string | null;
};

export function Feedback({ items }: { items: FeedbackItem[] }) {
  return (
    <div>
      <h1>{s.title}</h1>
      <p>{s.intro}</p>
      {items.length === 0 ? (
        <p>{s.empty}</p>
      ) : (
        <ul>
          {items.map((i, n) => (
            <li key={`${i.debateId}-${n}`}>
              <h2>{i.motion ?? s.motionTbc}</h2>
              <dl>
                <dt>{s.style}</dt>
                <dd>{i.style}/40</dd>
                <dt>{s.content}</dt>
                <dd>{i.content}/40</dd>
                <dt>{s.strategy}</dt>
                <dd>{i.strategy}/20</dd>
                <dt>{s.total}</dt>
                <dd>{i.style + i.content + i.strategy}/100</dd>
              </dl>
              {i.feedback ? (
                <p>
                  <strong>{s.note}:</strong> {i.feedback}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
