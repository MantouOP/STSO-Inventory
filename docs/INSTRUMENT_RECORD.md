# The instrument record: what it holds, and its contract

A complete list of STSO's instruments with their total worth, for the files of the school and the club. A teacher opens **Instrument record** in the teachers' app, prints it, and the three people of the school's form sign it. It is made for once a year, and can be printed on any day.

| Part | File |
|---|---|
| The database | `sql/20_instrument_record.sql` (optional: without it, Instrument record says that one more step is needed) |
| The screen and its pages | `apex/stso-assets.js`, loaded by `apex/stso-teachers.js` only when somebody opens **Instrument record** |
| The letterhead and tables on paper | `web/js/slip.js` = `apex/stso-slip.js` |
| The Excel file | `web/js/files.js` = `apex/stso-files.js`, made in the browser and sent nowhere |
| Tests | `sql/21_instrument_record_tests.sql`, `tests/assets.test.mjs`, `tests/e2e-teachers.test.mjs`. `tests/oracle/run.sh` runs the SQL on a real Oracle and checks that `tests/teachers/mock-store.js` answers with the same shapes |

## What the numbers mean

- **Worth** is the price of each instrument in STSO's own list (`instrument.price_rm`), added up. Age and wear are not taken off, and the paper says so. A teacher corrects a price under All Records, Instruments.
- **Written off** instruments are listed at the end and not counted, neither in the number nor in the worth. Everything else counts, also what is damaged, on loan or with another club.
- **Who paid** and **the year it came** are not in the 8-table design. `instrument_origin` keeps them, for as many instruments as a teacher knows. What nobody wrote down stays empty: the paper then says "Not noted", or leaves the column out when nothing is noted at all.

## The two papers

1. **The full record**: a page with the totals, by section and by who paid, with room for three signatures. Then every instrument with its code, name, serial number, condition and price, with a subtotal for each section. The columns for the serial number, who paid and the year are there only when a teacher filled in at least one.
2. **The school's form**, Lampiran 19 "Senarai stok & inventori" of the school's co-curriculum file: what there is and how many, without prices. It counts by instrument, percussion by its own names, and leaves out what is written off. The room and the place are lines to write on.

Both have the three signatures of Lampiran 19: *Setiausaha*, *Ketua Guru Penasihat*, *Penolong Kanan Kokurikulum*.

This is STSO's own record, not the government's asset register (KEW.PA). That one is for what government money paid for or what was given to the school, so the screen says when an instrument is noted as paid for by the government or as a gift: the school's asset officer decides about those.

## Jobs (APEX app 166554, page 1, Ajax process `TODO_ACTION`)

`stso_todo.ajax` passes any job starting with `asset_` to `stso_assets.teacher_ajax`, which repeats the guard of the other packages: app 166554, page 1, signed in. When `sql/22` is installed, `stso_todo.ajax` also asks for the second sign-in step first and writes the job into the activity log ([`TEACHER_SIGN_IN.md`](TEACHER_SIGN_IN.md)). Every answer is `{"ok":true|false,"message":"…"}` plus the extras.

| `x01` | Inputs | Answer extras |
|---|---|---|
| `asset_list` | none | `items`: every instrument, also written off |
| `asset_note` | `x03` codes with commas, `x04` who paid (`STSO`, `PIBG`, `School`, `Government`, `Gift`), `x06` the year with four digits, `x05` the teacher chosen on the screen | none |

In `asset_note` an empty `x04` or `x06` leaves that value as it is, and `None` takes it away. All of the instruments are saved, or none.

```json
{ "code": "Violin-1", "section": "Violin", "brand": "Yamaha V5", "serial_no": "YV5-0001", "price_rm": 2500, "condition": "Good", "remark": null,
  "paid_by": "STSO", "came_in": 2014 }
```

A value that is empty can be missing instead of null.
