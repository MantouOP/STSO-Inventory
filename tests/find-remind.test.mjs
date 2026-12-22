// Instrument search and the return-date calendar file, without a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { returnEvent } from '../web/js/rules.js';

test('the calendar file is an all-day event on the return date, in valid iCalendar form', () => {
  const ics = returnEvent({ loanId: 5, code: 'Violin-7', due: '2026-12-31', now: new Date('2026-12-14T02:03:04.567Z') });
  assert.match(ics, /DTSTART;VALUE=DATE:20261231\r\n/);
  assert.match(ics, /DTEND;VALUE=DATE:20270101\r\n/, 'the end day is the next day, across the new year');
  assert.match(ics, /DTSTAMP:20261214T020304Z\r\n/);
  assert.match(ics, /LOCATION:Instrument store\\, SMJK/, 'commas are escaped');
  assert.equal(ics.match(/BEGIN:VALARM/g).length, 2);
  assert.ok(!/[^\r]\n/.test(ics), 'every line ends with CRLF');
});
