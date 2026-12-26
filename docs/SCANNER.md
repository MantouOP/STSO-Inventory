# Label scanner: how it works, and its contract

Teachers scan the QR on a case label with the teachers' app and do the job in front of them: hand over, take back, report damage, mark repaired, or count the store. Students and the public website cannot do any of this.

| Part | File |
|---|---|
| The screen and the QR reader | `apex/stso-scan.js`, loaded by `apex/stso-teachers.js` only when somebody presses **Scan a label** |
| Damage reports and stock checks | `sql/16_store_checks.sql` (optional: without it the scanner says one more step is needed, and the rest of the app works as before) |
| Tests | `tests/scan.test.mjs` (the QR reader), `tests/e2e-teachers.test.mjs` (the screen, with a pretend camera), `sql/17_sign_and_store_tests.sql`. `tests/oracle/run.sh` runs the SQL on a real Oracle and checks that `tests/teachers/mock-store.js` answers with the same fields |

## The label

The QR holds `https://stso-inventory.vercel.app/#/i/Violin-9` (`labelUrl` in `web/js/labels.js`). The scanner uses only the part after `#/i/`, so a label printed for an older address still works. A bare code (`Violin-9`) works too. Anything else is answered with "This is not an STSO label".

## The camera

- It needs `https` (or `localhost`) and the teacher's permission. Pictures from the camera are read on the phone and thrown away: none is kept or sent.
- iPhones and most computers have no QR reader for web pages, so `stso-scan.js` has its own. Where the browser has one (`BarcodeDetector`, on most Android phones), that is tried first.
- No camera, or no permission: type the code instead. `violin 9` finds `Violin-9`.

## Jobs (APEX app 166554, page 1, Ajax process `TODO_ACTION`)

`stso_todo.ajax` passes any job starting with `store_` to `stso_store.teacher_ajax`, which repeats the guard of the other packages: app 166554, page 1, signed in. When `sql/22` is installed, `stso_todo.ajax` also asks for the second sign-in step first and writes the job into the activity log ([`TEACHER_SIGN_IN.md`](TEACHER_SIGN_IN.md)). Every answer is `{"ok":true|false,"message":"…"}` plus the extras. Handing over, taking back and payment use the jobs of the To do list (`handover`, `return`, `paid`).

`x05` is the teacher chosen on the To do list, for accounts that are not on the Teachers list.

| `x01` | Inputs | Answer extras |
|---|---|---|
| `store_codes` | none | `items`: `code`, `section` of every instrument, for typing a code |
| `store_find` | `x03` code | `item` |
| `store_damage` | `x03` code, `x04` what is wrong, `x05` | `item`. Only for an instrument in the store: one that is out is taken back first, as Damaged |
| `store_fixed` | `x03` code, `x04` what was done, `x05`, `x06` Good or Fair, `x07` cost in RM | `item` |
| `store_repairs` | none | `open`: damaged instruments, longest waiting first. `years`: `year`, `repairs`, `cost_rm` |
| `store_check` | none | `check` when one is open, and `past`: the last 10 (`check_id`, `finished_at`, `finished_by`, `in_store`, `missing`) |
| `store_check_start` | `x05` | `check`: a new one, or the one that is already open |
| `store_check_tick` | `x02` check, `x03` codes with commas, `x04` `1` seen or `0` not | `seen`: the `code` of everything seen so far, by every teacher |
| `store_check_finish` | `x02` check, `x05` | `check` |
| `store_check_cancel` | `x02` check | none |
| `store_check_view` | `x02` check | `check` |

`item`:

```json
{
  "code": "Violin-9", "section": "Violin", "brand": "Stentor", "serial_no": null, "price_rm": 700,
  "condition": "Good", "remark": null, "state": "collect",
  "loan": [ { "loan_id": 39, "name": "…", "class_name": "…", "borrow_date": null, "due_date": "2027-01-31", "days_late": 0, "fee_rm": 10, "fee_paid": 0 } ],
  "asked": [ { "loan_id": 41, "name": "…", "class_name": "…", "request_date": "2026-12-20" } ],
  "history": [ { "name": "…", "class_name": "…", "borrow_date": "2026-02-01", "return_date": "2026-05-30" } ],
  "damage": [ { "what": "…", "reported_on": "2026-05-30", "reported_by": "…", "last_with": "…", "closed_on": null, "outcome": null, "cost_rm": null, "repair_note": null } ],
  "school_only": false
}
```

With `18_club_loans.sql` installed ([CLUB_LOANS.md](CLUB_LOANS.md)), `school_only` is true for an instrument that is not lent to students. One that another club has is in the state `club`, has an empty `loan`, and also has `club`: `[ { "club_loan_id": 4, "club": "Brass Band", "person": "…", "purpose": "Year-end concert", "lent_on": "2026-12-21", "due_date": "2026-12-30", "days_late": 0 } ]`. In `history` a club has its name in `name`, and who collected the instrument in `class_name`.

| `state` | Meaning | What the screen offers |
|---|---|---|
| `free` | In the store | Lend to a club; report damage |
| `waiting` | Somebody asked for it | Open the request; report damage |
| `collect` | Approved, waiting to be collected | Hand over (with the fee and the signature) |
| `out`, `late` | With a student | Take back, with its condition and a note |
| `club` | With another club | Take back (`club_back`), with its condition and a note; its slip |
| `damaged` | Cannot be lent | Mark repaired |
| `gone` | Written off | Nothing |

`check`:

```json
{
  "check_id": 4, "started_at": "2026-12-23 10:11", "started_by": "…", "finished_at": null, "finished_by": null,
  "items": [ { "code": "Violin-9", "section": "Violin", "brand": "Stentor", "condition": "Good", "expected": "Store", "seen_at": null, "holder": null } ]
}
```
`expected` is `Loan` when a student or a club has it, and `holder` says who while the check is open. A finished check keeps no names.

## Rules

- One open report per instrument (`uq_damage_open`). `trg_damage_log` opens a report whenever the condition becomes Damaged and closes it when it stops being Damaged, whichever page made the change. So a return marked Damaged on the To do list is recorded too, with the student who had it.
- Damage reported from the store is for teachers only. A note written while taking an instrument back also becomes `instrument.remark`, as it always did on the To do list, and students and the public list can see that. So the form there says to leave names out.
- One open stock check (`uq_stock_check_open`). Several teachers can count together: every answer to `store_check_tick` has everything seen so far.
- A count may take days, and lending goes on. `catch_up` runs when the check is opened and when it is finished: what came back counts as seen, what went out counts as lent, and what was written off leaves the list.
- In the store without a signal, ticks wait on the phone and are sent when it is back. The screen says how many are waiting.
- The 8-table design is unchanged (see "Scope Authority" in `AGENTS.md`): these tables are a separate, optional script.
