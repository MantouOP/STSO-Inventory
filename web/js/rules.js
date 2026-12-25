/* Dates and borrowing rules, matching the Oracle constraints and triggers.
   All dates are ISO 'YYYY-MM-DD' strings in Malaysia time (see AGENTS.md). */

export const TZ = 'Asia/Kuala_Lumpur';
export const OFFICE = '05-254 5457'; // SMJK Sam Tet's office, as on the school's own website; it is printed on the case labels
export const LIMIT = 2; // BR6: a member holds at most two instruments
// BR11, rental_rate in 04_sample_data.sql: paid once per loan, by whole months
export const FEE = (months) => (months <= 2 ? 10 : 20);

export const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const day = (s) => (s ? String(s).slice(0, 10) : null);
export const pad = (n) => String(n).padStart(2, '0');
export const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
export const isLast = (iso) => { const [y, m, d] = iso.split('-').map(Number); return d === lastDay(y, m); };

export function fmtDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MON[m - 1]} ${y}`;
}

/** "2026-12-20T14:03:22+08:00", as the API writes a moment → "20 Dec 2026, 14:03". */
export const fmtStamp = (s) => (s ? `${fmtDate(day(s))}, ${String(s).slice(11, 16)}` : '');

export const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5);

/** Today's date in Malaysia, whatever the device's time zone is. */
export function todayMYT() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

export function addMonths(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const t = m - 1 + n;
  const yy = y + Math.floor(t / 12);
  const mm = (t % 12) + 1;
  const dd = isLast(iso) ? lastDay(yy, mm) : Math.min(d, lastDay(yy, mm));
  return `${yy}-${pad(mm)}-${pad(dd)}`;
}

/** An all-day calendar event (.ics) for a return date, with reminders 7 days and 1 day before. */
export function returnEvent({ loanId, code, due, now = new Date() }) {
  const flat = (iso) => iso.slice(0, 10).replace(/-/g, '');
  const next = new Date(Date.parse(`${due.slice(0, 10)}T00:00:00Z`) + 864e5).toISOString();
  const text = (s) => String(s).replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n');
  const alarm = (days) => ['BEGIN:VALARM', 'ACTION:DISPLAY', text(`DESCRIPTION:Return ${code}`), `TRIGGER:-P${days}D`, 'END:VALARM'];
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//STSO//Instruments//EN', 'BEGIN:VEVENT',
    `UID:stso-${loanId}-${text(code)}@stso-inventory`, `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, '')}`,
    `DTSTART;VALUE=DATE:${flat(due)}`, `DTEND;VALUE=DATE:${flat(next)}`,
    `SUMMARY:Return ${text(code)} to STSO`, 'LOCATION:Instrument store\\, SMJK Sam Tet',
    ...alarm(7), ...alarm(1), 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
}

/** Oracle MONTHS_BETWEEN(a, b). */
export function monthsBetween(a, b) {
  const [ya, ma, da] = a.split('-').map(Number);
  const [yb, mb, db] = b.split('-').map(Number);
  const whole = (ya - yb) * 12 + (ma - mb);
  return da === db || (isLast(a) && isLast(b)) ? whole : whole + (da - db) / 31;
}

/** BR9: the month-ends a loan may end on, from today up to 12 months ahead, with their fee. */
export function dueOptions(today) {
  const [y, m] = today.split('-').map(Number);
  const max = addMonths(today, 12);
  const out = [];
  for (let k = 0; k <= 12; k += 1) {
    const t = m - 1 + k;
    const yy = y + Math.floor(t / 12);
    const mm = (t % 12) + 1;
    const iso = `${yy}-${pad(mm)}-${pad(lastDay(yy, mm))}`;
    if (iso > today && iso <= max) {
      const months = Math.floor(monthsBetween(iso, today));
      out.push({ value: iso.slice(0, 7), iso, months, fee: FEE(months), month: MONTH[mm - 1], year: yy });
    }
  }
  return out;
}
