# Club loans: how they work, and their contract

The big instruments (Percussion, Double Bass, Tuba) stay at school: students cannot borrow them. Other clubs can, for example the brass band a bass drum for its concert. A teacher records that in the teachers' app under **Club loans**, and the club gets a slip.

| Part | File |
|---|---|
| The database | `sql/18_club_loans.sql` (optional: without it, students can ask for every instrument, and Club loans says that one more step is needed) |
| The screen | `apex/stso-clubs.js`, loaded by `apex/stso-teachers.js` only when somebody opens **Club loans** |
| The slip | `clubSlip` in `web/js/slip.js` = `apex/stso-slip.js` |
| Tests | `sql/19_club_tests.sql`, `tests/clubs.test.mjs`, `tests/e2e-teachers.test.mjs`. `tests/oracle/run.sh` runs the SQL on a real Oracle and checks that `tests/teachers/mock-store.js` answers with the same shapes |

## What stays at school

- `school_only_section` lists the sections. The first run of `18` puts Percussion, Double Bass and Tuba there. After that teachers choose them in the app, and running `18` again changes nothing.
- A student cannot ask for an instrument of such a section, and a teacher cannot approve a request for one (error `-20601`, checked by `trg_loan_school` and `trg_loan_item_school`).
- What was approved before its section was closed can still be handed over, and comes back as usual.
- The student site still shows these instruments, and says that students play them at practice but cannot borrow them.

## What a club has

- A club loan has no fee, no phone number and no member. It keeps the club, who collects the instruments, what for, and until when.
- A teacher signs for STSO, as for **Approve**. The person who collects the instruments signs on the same screen, under the conditions, or on the printed slip.
- Instruments come back together or one by one. One that comes back damaged opens a damage report (`16`) that names the club.
- The return date can move while something is out. The slip shows the first date too.
- Nothing else can change, also not by hand in SQL Workshop (error `-20612`). Something recorded by mistake is taken back with a note, then recorded again.
- A club can borrow any instrument that is free, also a violin. No student can get it until it is back (error `-20602`). `check_school_rules` and `lend` lock the same rows in the same order, so two teachers cannot lend one instrument twice.
- `18` makes the view `v_open_items` (`03_views.sql`) again, with what clubs have. That is how the website, the dashboards, the scanner and the stock check count it. **Run `18` again whenever `03` is run again.**
- The committee sees which club has an instrument. Other students only see that it is on loan.

## The conditions

`club_terms` keeps every version of the conditions, in Malay and in English. `C1` is a proposal: a teacher reads and approves it before the first slip is signed. From then on never change its words. Add a new version in `18` and give it to `c_terms`.

## Jobs (APEX app 166554, page 1, Ajax process `TODO_ACTION`)

`stso_todo.ajax` passes any job starting with `club_` to `stso_clubs.teacher_ajax`, which repeats the guard of the other packages: app 166554, page 1, signed in. When `sql/22` is installed, `stso_todo.ajax` also asks for the second sign-in step first and writes the job into the activity log ([`TEACHER_SIGN_IN.md`](TEACHER_SIGN_IN.md)). Every answer is `{"ok":true|false,"message":"…"}` plus the extras.

`x05` is the teacher chosen on the screen, for accounts that are not on the Teachers list. The jobs that change something need one.

| `x01` | Inputs | Answer extras |
|---|---|---|
| `club_now` | none | `open` |
| `club_list` | none | `open`. `past`: the last 100 that are over. `sections`: `section_id`, `section`, `instruments`, `school_only` (1 or 0). `clubs`: `club` and `person` of the last 20 clubs. `terms`: `version`, `en`, `ms` |
| `club_free` | none | `items`, everything that can go out now: `code`, `section`, `brand`, `remark`, `condition`, `price_rm`, `asked` (how many students are waiting for it) |
| `club_lend` | `x03` codes with commas, at most 40, `x04` the teacher's drawing or `x07` their typed name, `x05`, `x08` `{"club":"…","person":"…","purpose":"…","from":"2026-12-25","until":"2027-01-08"}`, `x09` the drawing of the person who collects them, or empty | `club_loan_id` |
| `club_back` | `x02` club loan, `x05`, `x08` `[{"code":"Percussion-5","condition":"Good","note":""}]`. Damaged needs a note | none |
| `club_until` | `x02` club loan, `x05`, `x06` the new date | none |
| `club_slip` | `x02` club loan | the loan as below, and `person_signature`, `signed_at`, `how` (`Drawn` or `Typed`), `signature`, `terms` |
| `club_sections` | `x03` the section numbers with commas, or `0` for none, `x05` | none |

A drawing has the format of `signature` in [LOGIN_API.md](LOGIN_API.md). One loan in `open` and `past`:

```json
{
  "club_loan_id": 4, "club": "Brass Band", "person": "…", "purpose": "Year-end concert",
  "lent_on": "2026-12-21", "due_date": "2026-12-30", "first_due": "2026-12-30", "moved_on": null, "moved_by": null,
  "lent_by": "Tan Mei Ling", "person_signed": true, "out_now": 2, "days_late": 0,
  "items": [ { "code": "Percussion-5", "section": "Percussion", "brand": "Adams Concert Bass Drum", "serial_no": null, "remark": null, "price_rm": 40000,
               "condition_out": "Good", "returned_on": null, "returned_to": null, "condition_in": null, "note": null } ]
}
```

In a list, a value that is empty can be missing instead of null.

`person_signed` says only whether the club signed on the screen. The drawings are in `club_slip` alone.
