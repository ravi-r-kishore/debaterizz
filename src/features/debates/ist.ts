/** Debate times are entered and shown in IST (UTC+05:30, no daylight saving). */
const IST_OFFSET_MIN = 330;

/** "2026-12-10T17:00" typed as IST -> ISO instant. Returns null if the text is not a real date and time. */
export function istInputToIso(local: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number) as [number, number, number, number, number];
  const utc = Date.UTC(y, mo - 1, d, h, mi) - IST_OFFSET_MIN * 60_000;
  const back = new Date(utc + IST_OFFSET_MIN * 60_000);
  // reject 31 February, hour 25 and the like (Date would roll them over)
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d
    || back.getUTCHours() !== h || back.getUTCMinutes() !== mi) return null;
  return new Date(utc).toISOString();
}

/** ISO instant -> value for a datetime-local box, in IST. */
export function isoToIstInput(iso: string): string {
  const t = new Date(new Date(iso).getTime() + IST_OFFSET_MIN * 60_000);
  return t.toISOString().slice(0, 16);
}

/** Same on every device, whatever the device's own time zone. */
export function formatIst(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(iso)) + ' IST';
}
