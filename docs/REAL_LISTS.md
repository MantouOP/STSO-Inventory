# Real students and instruments in, made-up ones out

The database came with made-up people for the course. Before STSO uses it, they go, and the school's own lists come in. A teacher copies the list of students, or of instruments, in Excel and pastes it in the teachers' app. The app shows what becomes of every line before anything is saved.

| Part | File |
|---|---|
| The rules, and the jobs `list_*` | `sql/28_real_lists.sql`: package `stso_lists`. It also makes the IC number and the phone number of a member optional |
| **Add a list** in the teachers' app | `apex/stso-lists.js`, loaded by `apex/stso-teachers.js` only when a teacher opens it. It reads what was pasted and finds the columns |
| The made-up rows out | `sql/30_remove_samples.sql`, run by hand in SQL Workshop |
| Tests | `sql/29_real_lists_tests.sql`, `tests/oracle/samples_tests.sql` (what goes and what stays, also after an error), `tests/lists.test.mjs` (how a list is read), `tests/e2e-lists.test.mjs` (the screen). `tests/oracle/shapes.mjs` compares the answers with those of the practice page (`tests/teachers/mock-lists.js`) |
| What a teacher reads | [TEACHERS_GUIDE.md](TEACHERS_GUIDE.md#add-a-list-of-students-or-instruments) |

Without `sql/28` both apps work as before, and **Add a list** says that it needs one more step.

## Try it

`npm run demo`, then open <http://localhost:8081/tests/teachers/#add-list>. Copy any list with made-up names, or press **Get an empty list for Excel**.

## Putting it live

This is step 7 of [Putting the new version live](../README.md#putting-the-new-version-live). Do it when nobody uses the app and the website.

1. **A copy first**, as in step 1 there: a new one, because the students and teachers have used the app since then. Also run `SELECT MAX(member_id) FROM member;` in SQL Workshop > SQL Commands and write the number down, for [the way back](#the-way-back).
2. **Real teachers** are on the list under **All Records > Teachers** since step 4 there. The made-up ones can only go when somebody else is on it.
3. **Look.** SQL Workshop > SQL Scripts: run `sql/30_remove_samples.sql` as it is. It changes nothing. It lists the students, loans, teachers and instruments that would go, and those that stay, with the reason. Is there a real person on it? Change something in that person's name in the app first: then the row stays. Look at the logins that somebody used: whoever tried the website under a made-up name needs a row and a login of their own afterwards.
4. **Take the people out.** Set `c_remove` at the top of the script to `TRUE` and run it again. The last line says `DONE`, or why nothing was changed.
5. **The instruments** go only when STSO has its own list of them. Then set `c_instruments` to `TRUE` too and run the script again, **before** the new list is pasted: many codes are the same. An instrument that was changed in the meantime stays. Delete or correct it under **All Records > Instruments**.
6. **Paste the lists** under **All Records > Add a list**: students, and instruments if they went.
7. **Student logins** for the new students.

The IC number and the phone number are optional in the database after `sql/28`. The page of APEX where one member is added or changed has a check of its own: App Builder > application 166554 > the form of Members > the items for the IC number and the phone number > Validation > **Value Required** off. `sql/25_security_check.sql` names the items and the page.

### The way back

**What `30` took out** does not come back by itself. It was made up, and the copy has it. If a real person was among them after all, add them again under **All Records > Members** and give them a login.

**A list that was wrong** can go out again as long as nobody has a login or a loan from it. In SQL Workshop > SQL Commands, with the number from step 1 instead of `178`:

```sql
DELETE FROM member m WHERE m.member_id > 178
   AND NOT EXISTS (SELECT 1 FROM member_account a WHERE a.member_id = m.member_id);
```

Students with a login stay. If one of the others has a loan already, Oracle refuses and nothing changes.

For instruments, this takes out every one that nothing hangs on yet: no loan, no damage report, no stock check and no note about who paid for it. Those that were there before the list go too, so have the right list ready to paste:

```sql
DELETE FROM instrument i
 WHERE NOT EXISTS (SELECT 1 FROM loan_item l WHERE l.instrument_code = i.instrument_code)
   AND NOT EXISTS (SELECT 1 FROM club_loan_item c WHERE c.instrument_code = i.instrument_code)
   AND NOT EXISTS (SELECT 1 FROM damage_report d WHERE d.instrument_code = i.instrument_code)
   AND NOT EXISTS (SELECT 1 FROM stock_check_item s WHERE s.instrument_code = i.instrument_code)
   AND NOT EXISTS (SELECT 1 FROM instrument_origin o WHERE o.instrument_code = i.instrument_code);
```

A few wrong lines are quicker to correct by hand, under **All Records**.

## How a list is read

- **Columns** are found by their heads in English, Malay and Chinese, and by what stands in them when there are no heads. The teacher sees which column was taken for what, and can choose another one.
- **Only what is needed leaves the computer**: name, class and section, or the seven things about an instrument. IC numbers, phone numbers, addresses and names of parents are never sent, also when they are on the list. An IC number or a phone number in the same cell as a name is taken out first.
- **A section** can have another name: "1st Violin", "Biola", "Sax Alto". The app guesses, and shows each guess for the teacher to correct.
- **The section or the class** can also stand in a line of its own above the names, in merged cells, or be the same for the whole list.
- **A Word document** with a title and a table for each section, like STSO's stock check, can be pasted as a whole. A title that is no section, such as "Saxophone", is asked about. What stands outside the tables and belongs to no line is shown and not used.
- **The name of a column comes first.** "Price" is the price, also while the column is empty and another one has numbers. Numbers under a name the app doesn't know, for example the year when something was bought, are never taken for prices.
- **The price** comes from the list, or from STSO's borrowing form, which has one price for each kind of instrument. Percussion has none there, so it needs one on the list.
- **The condition** is Good, Fair, Damaged or Written Off, in English, Malay or Chinese. "No string" is none of them: the teacher decides, and can keep the words in a column for remarks.

## What becomes of a line

| | When | What happens |
|---|---|---|
| New | Nobody with this name, no instrument with this code | It is added |
| There already | The same name in the same class, or the same code | Nothing. If the app has another section, brand or serial number, the screen says so |
| Somebody new? | The same name in another class | Nothing. A teacher decides: change the class of the one who is there, or add the other one by hand |
| Cannot be read | No name, no class, a section that does not exist, a price that is no number, the same code or serial number twice, … | Nothing. The screen says what is wrong, with the number of the line in Excel |

Capital letters, spaces, dots and hyphens make no difference: `SITI  AISYAH` is Siti Aisyah, `violin 01` is Violin-1. So the same list can be pasted again after a correction, and only what is new is added.

All new lines are added, or none. The database looks at the whole list again before it saves. If another teacher added somebody in the meantime, nothing is saved, and the screen shows the new state. At most 500 lines at once.

## What the removal script keeps

- **A student** goes when the IC number and the name are both as they were inserted, with the loans, payments, receipts, signed slips, login and emails. If one of the two is different, the student stays.
- **A teacher** goes when the name, the username and the email are as they were inserted and nothing refers to them: no loan that stays, no sign-in of the app. A start code that nobody used goes too.
- **An instrument** goes when nothing about it was changed, and no loan, slip, club, damage report or note about who paid for it stays.
- Sections, fees and the activity log always stay. Activity gets one line that says how many were taken out.

For a moment the script switches off `trg_loan_rules`, the rule that keeps loans that were decided. It switches it on again, also after an error. If the script was cut off in the middle, run it once more: it looks at that first. `sql/25_security_check.sql` looks at it too.

## Jobs (APEX app 166554, page 1, Ajax process `TODO_ACTION`)

`stso_todo.ajax` passes any job starting with `list_` to `stso_lists.teacher_ajax`, which repeats the guard of the other packages: app 166554, page 1, signed in. With `sql/22` it asks for the second sign-in step first, and writes `list_save` into the activity log: how many were added, never a name ([`TEACHER_SIGN_IN.md`](TEACHER_SIGN_IN.md)). Every answer is `{"ok":true|false,"message":"…"}` plus the extras.

| `x01` | Inputs | Answer extras |
|---|---|---|
| `list_start` | none | `students` and `instruments`: how many there are. `sections`: their names |
| `list_check` | `x02` `students` or `instruments`, `x06` the number of rows, the rows in `x03`, `x07`, `x08` and `x09` | `rows`: `n`, `state`, `why`, only for rows that are **not** new. `new`: how many are |
| `list_save` | the same, and `x04` the number of new rows that the teacher saw | `added` |

The rows are a JSON array without its outer brackets, cut into pieces between two rows, because one field takes 32,767 bytes. A row is `[name, class, section]`, or `[code, section, brand, serial number, price, condition, remark]`:

```text
["Lim Jia Hui","5 Bestari","Violin"],["Daniel Raj","4 Cemerlang","Cello"]
```

```json
{ "ok": true, "rows": [{ "n": 2, "state": "look", "why": "Somebody with this name is in 5 Cemerlang already." }], "new": 1 }
```

`state` is `there`, `look` or `bad`. `{7}` in `why` means row 7 of the same list. A value that is empty can be missing instead of null. Errors: -20901 to -20906 in `sql/28`, -20910 and -20911 in `sql/30`.
