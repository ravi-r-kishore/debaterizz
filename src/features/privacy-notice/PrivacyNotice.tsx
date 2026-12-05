// The small storage notice. We use essential storage only, so it informs and does not ask.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { noticeStrings as s } from './strings';

export const NOTICE_KEY = 'dr-notice-seen';

function alreadySeen(): boolean {
  try {
    return window.localStorage.getItem(NOTICE_KEY) === '1';
  } catch {
    return false;
  }
}

// Informs only. There is nothing to accept or decline: only essential storage is used.
export function PrivacyNotice() {
  const [hidden, setHidden] = useState(alreadySeen);
  if (hidden) return null;
  const dismiss = () => {
    try {
      window.localStorage.setItem(NOTICE_KEY, '1');
    } catch {
      // Storage may be blocked; the notice just hides for this visit.
    }
    setHidden(true);
  };
  return (
    <section
      aria-label={s.region}
      className="fixed inset-x-2 bottom-20 z-30 mx-auto max-w-page rounded-input border border-border bg-surface p-4 shadow-lg lg:bottom-4"
    >
      <p>{s.body}</p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <Link to="/privacy" className="font-semibold text-brand underline">
          {s.privacyLink}
        </Link>
        <button
          type="button"
          onClick={dismiss}
          className="min-h-11 rounded-full border border-border px-4 font-semibold"
        >
          {s.dismiss}
        </button>
      </div>
    </section>
  );
}
