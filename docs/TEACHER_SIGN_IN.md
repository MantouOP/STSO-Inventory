# Teachers' sign-in: the second step, and the activity log

After the password, the teachers' app asks for a code. A password that was guessed, copied or used on another website is then not enough. Every action is written down with the name of the person whose account it was.

| Part | File |
|---|---|
| The rules, the tables and the jobs `guard_*` | `sql/22_teacher_sign_in.sql`: packages `stso_guard` (the step) and `stso_log` (the logs) |
| The window, **Teachers' sign-in** and **Activity** | `apex/stso-guard.js`, loaded by `apex/stso-teachers.js` only when it is needed. `apex/stso-qr.js` draws the square for the phone |
| Tests | `sql/23_teacher_sign_in_tests.sql`, `tests/oracle/guard_tests.sql`, `tests/oracle/attack_tests.sql` (every teacher job without the step), `tests/e2e-sign-in.test.mjs`. `tests/oracle/shapes.mjs` compares the answers of the real database with those of the practice page (`tests/teachers/mock-guard.js`) |
| What a teacher reads | `docs/TEACHERS_GUIDE.md` |

Without `sql/22` the app works as before, with the password only.

## What a teacher does

1. **Once:** type the start code from the person who looks after the system, or from another teacher. Then choose:
   - an authenticator app on the phone (Google Authenticator, Microsoft Authenticator or any other), which shows 6 new numbers every 30 seconds. 10 spare codes on paper are for a day without the phone; or
   - a printed page with 20 codes. Each works once.
2. **At every sign-in:** the APEX password, then one code.
3. **Remember this computer for 30 days** skips the code on that computer. The password is still needed.

## Putting it live

This is step 4 of [Putting the new version live](../README.md#putting-the-new-version-live): the database and the files of the app are the new ones already. First add every real teacher under **All Records > Teachers**: a start code belongs to a name on that list. Then do these in one go, when no teacher is working: from step 1 on, nobody gets in without a start code.

1. SQL Workshop > SQL Scripts: run `sql/22_teacher_sign_in.sql`. Its tests (`23`) are for a test schema with the sample data, not for the live database.
2. SQL Workshop > SQL Commands: `BEGIN stso_guard.print_start_codes; END;` prints one start code for every teacher on the Teachers list. Give each teacher only their own, by hand. Throw away the codes of the made-up teachers: [30_remove_samples.sql](REAL_LISTS.md#putting-it-live) takes them off the list later. A code works once, for 7 days. Do not put them on Discord, in an e-mail or in a WhatsApp group.
3. App Builder > application 166554 > Shared Components > **Authorization Schemes** > Create > Next:
   - Name: `Second sign-in step`
   - Scheme Type: `PL/SQL Function Returning Boolean`
   - PL/SQL Function Body: `RETURN stso_guard.page_allowed(:APP_PAGE_ID);`
   - Identify error message displayed when scheme violated: `Open the first page and type your sign-in code.`
   - Validate authorization scheme: `Once per page view`. APEX has `Once per session` chosen: with that, page 1 would open all the other pages too.
4. App Builder > application 166554 > Shared Components > **Security Attributes** > Authorization Scheme: choose `Second sign-in step`, leave **Run on Public Pages** off, and press **Apply Changes**. Without this, the list on page 1 is closed but the pages under All Records can still be read with the password alone. Changing something there is refused in any case (triggers `trg_in_*`).
5. Run `sql/25_security_check.sql`. On the page of results choose **Detail** and press **Go**: the last lines name everything that is not right yet, in the scheme, on the page of step 4, in the files, on the pages and in the workspace. Work through them and run it again, until only the lines are left that [README.md](../README.md#putting-the-new-version-live) allows at this step.

**Every teacher needs an APEX account of their own.** Two people who share an account share the step, and the log cannot tell them apart.

**Nobody can get in any more?** Whoever has the workspace password can always print a new start code: `BEGIN stso_guard.print_start_codes(3); END;` for teacher number 3. To take the step away altogether: Security Attributes > Authorization Scheme: `- No application authorization required -`, then `DROP PACKAGE stso_guard;` in SQL Commands. The logs and everybody's set-up stay. Running `sql/22` again and choosing the scheme again puts it back.

## The rules

| What | Rule |
|---|---|
| Whose account | A start code ties one APEX account to one teacher. Their name then goes on every decision; the choice "who are you" disappears |
| How long a sign-in lasts | 12 hours at most, and never longer than the APEX session it belongs to |
| Numbers on the phone | RFC 6238 (HMAC-SHA1, 30 seconds, 6 digits). One step early or late is fine. Each works once |
| Printed codes | 8 letters and digits without `0 1 I L O`. Only a salted PBKDF2 hash is kept. A new page makes the old one stop working |
| Start codes | Like printed codes. One at a time for each teacher, 7 days. The set-up has to be finished within 60 minutes |
| Wrong codes | 5 in a row: wait 15 minutes. Again on the same day: 60 minutes. 15 in a row: blocked until another teacher gives a new start code |
| Remembered computers | A random key of 32 bytes, only its hash is kept. It is replaced at every use. An old key means that somebody copied it: that computer is forgotten, and it is logged |
| A code again | For a new page of codes, another phone, a start code for somebody else, and turning somebody off |
| Turning somebody off | Their sessions, codes, phone and computers stop working at once. Nobody can turn off their own |

## States and jobs (APEX app 166554, page 1, Ajax process `TODO_ACTION`)

`stso_guard.state` is `start` (no start code used yet, or blocked), `setup` (start code used, no phone or page yet), `code` (the second step is needed) or `in`.

`stso_todo.ajax` calls `stso_guard.before_job` first. Until the state is `in`, every job answers:

```json
{ "ok": false, "guard": "code", "message": "Type your sign-in code first." }
```

The app then opens the window, and sends the job once more when the teacher is in. `stso_todo.render` sends an empty list with `data-guard` and `data-out` (the address that signs out of APEX) and no name of any student.

`x03` is a fresh code where the table says so.

| `x01` | Inputs | Answer extras |
|---|---|---|
| `guard_state` | none | |
| `guard_start` | `x04` start code | |
| `guard_device` | `x04` key of this computer, `x07` its name | `device`: the next key |
| `guard_code` | `x04` code, `x06` `1` to remember this computer, `x07` its name | `device`, `device_days` when `x06` is `1` |
| `guard_app_new` | `x03`, except during the set-up | `key` in base32, for the square |
| `guard_app_ok` | `x04` the 6 numbers, `x07` | during the set-up `codes`: the 10 spare ones |
| `guard_codes` | `x03`, except during the set-up | `codes`: 20, or 10 with a phone |
| `guard_forget` | none | forgets every computer of this teacher |
| `guard_give` | `x02` teacher, `x03` | `start_code`, `start_for`, `expires` |
| `guard_off` | `x02` teacher, `x03` | |
| `guard_me` | none | `account`, `devices`: `label`, `added`, `used`, `until` |
| `guard_people` | none | `items`: `teacher_id`, `name`, `account`, `state` (`none`, `given`, `ready`, `blocked`), `app`, `last_in`, `start_until`, `you` |
| `guard_log` | `x02` only lines before this `id`, `x04` `sign`, `job` or `record` | `items`: `id`, `at`, `kind`, `what`, `who`, `loan_id`, `person`, `codes`, `detail`. 51 at most: the page shows 50 |
| `guard_errors` | none | `items`: `id`, `at`, `place`, `words`, the newest 30 |

Every answer has `ok`, `message`, `state` and `app` (a phone is connected). Also `name`, except in the state `start`; `blocked` after 15 wrong codes in a row; `wait` in seconds while a wait runs. An answer that lets somebody in also has `codes_left`, and `last_in`, `last_from` and `wrong` about the time before, so that a teacher sees when somebody else tried.

Codes, keys and start codes are in the answer only once, right when they are made.

## The logs

**`activity_log`**: `at_time`, `kind` (`sign`, `job`, `record`), `what`, `who` (the name at that moment), `app_user`, `loan_id`, `member_id`, `codes`, `detail`. A list of new students or instruments is one line that says how many (`list_save`), not one for each.

- `sign`: signing in, wrong codes that led to a wait, start codes, computers, and student logins that were locked.
- `job`: every action of the app that changes something, with the job's own name (`approve`, `handover`, `uncollected`, `paid`, …). One line comes from a student: `withdraw`, when they take back a request on the website. It has their number in `member_id` and nobody in `who`.
- `record`: a line added, changed or deleted on the pages under All Records. It names the boxes that were changed, never what was in them.

It holds no name, e-mail, phone number, IC number or address of a student, only their number: the app looks up the name when it shows the line. Nobody can change or delete a line, also not in SQL Workshop: it is an immutable table where Oracle allows one, otherwise the trigger `trg_activity_log_keep` refuses (-20820). Lines are deleted after two years, by `stso_log.tidy` when a teacher signs in. If that fails, **Activity > Errors** says why. Both privacy notices say so: change them when this number changes.

**`error_log`**: errors that nobody expected, 90 days. Texts between quotes and long numbers are taken out first. The app answers with a short sentence and a number, and **Activity > Errors** shows what it was.

## What it does not do

- It does not protect the workspace. Whoever can sign in to App Builder or SQL Workshop can change everything. Keep that password with one or two people, and see README.md > **Keeping it safe**.
- It does not stop a teacher from doing something wrong in their own name. The log shows it afterwards.
- Everybody who can approve can also see the activity log. Teachers have no ranks in this system.
- The key of a remembered computer is in the storage of that browser, which all apps on the same address of oracleapex.com share. It is useless without the password, and it changes at every use. On a computer that other people use, leave the box unticked.
