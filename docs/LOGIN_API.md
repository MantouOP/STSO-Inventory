# Student login: API and data contract

The fixed contract between the database (`sql/13_student_login.sql`), the website (`web/`) and the teachers' app (`apex/`). The plan and the reasons behind it are in [LOGIN_PLAN.md](LOGIN_PLAN.md). Change this file first if any of it has to change.

## Rules

| Rule | Value |
|---|---|
| Email | Lower case, trimmed, must match `^[a-z0-9._%+-]+@moe-dl\.edu\.my$`, unique across accounts |
| Temporary password | 8 characters from `ABCDEFGHJKMNPQRSTUVWXYZ23456789`, shown as `XXXX-XXXX`. Valid 7 days. When checking a temporary password, the server ignores case, spaces and hyphens |
| Own password | 12–64 characters. Not equal to the temporary password (after the same normalising), not equal to the email, and must not contain the part of the email before `@` when that part has 4 or more letters and digits. It needs at least one letter, at least 5 different characters, and its letters alone must not be on the short list of easy guesses (`c_blocked` in `sql/13`, the same list as `web/js/password.js`). Capitals, digits and symbols are never required. Checked exactly as typed (case-sensitive) |
| Password hash | PBKDF2-HMAC-SHA256 with a salt of its own. `stso_auth.tune` measures the database at every run of `13` and picks the rounds, so that one hash takes about 0.3 seconds (table `hash_setting`). It never lowers them, and older logins move up at their next sign-in |
| Wrong password | 5 in a row → locked 15 minutes. Locked a second time on the same MYT day → 60 minutes. A correct sign-in sets the count to 0 |
| Unknown email | The same 401 answer, the same lock after 5 tries (`stso_secure.take`), and the server still runs one password hash so the timing matches. Nobody can find out which emails have a login |
| Session | 64 hex characters, only the SHA-256 is stored. `remember=1` → 30 days, otherwise 12 hours. A member has at most 10: the oldest one ends when an 11th begins |
| Nobody at the keyboard | Without `remember=1` the website itself signs out after 30 minutes without a touch, a key or a scroll (`web/js/idle.js`) |
| Must change | While `must_change = 'Y'`, every route except `auth/change-password` and `auth/logout` answers 403 `{"ok":false,"must_change":true}` |
| Password change or teacher reset | Deletes all sessions for that member |
| Disabled account or deleted member | Login refused with the same 401 as a wrong password. Existing sessions stop working |
| Committee | `committee = true` when `member.committee_post IS NOT NULL` at the time of each request, not at sign-in |
| Dates | MYT only: `CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24`. Never bare `SYSDATE` |
| Privacy | `ic_no`, `phone_no` and `address` are never selected. Emails never appear in website routes except the signed-in member's own (`me.email`). What the instruments are worth and what was paid are for the committee and the teachers only |
| Text from people | One line, without control characters and invisible marks (`stso_secure.plain_text`) |
| Errors | An unexpected error is answered with a plain sentence, never with the words of Oracle. It is noted in `error_log` when `22` is installed |

## Website routes (ORDS module `stso.api`, form-encoded POST, JSON answers)

Every answer is a JSON object with `ok` (true or false). Failures also carry a plain-English `message` that the website can show as is. The HTTP status is set with `:status_code`.

### `POST auth/login`
Fields: `email`, `password`, `remember` (`1` or `0`)

| Status | Body |
|---|---|
| 200 | `{"ok":true,"token":"<64 hex>","must_change":false,"last_login":"2026-12-20T14:03:22+08:00","wrong_tries":0,"expires":"2027-01-13T10:00:00+08:00","me":{…}}` |
| 401 | `{"ok":false,"message":"Email or password is wrong."}` |
| 423 | `{"ok":false,"locked_seconds":873,"message":"Too many wrong tries. Try again in 15 minutes."}` |
| 410 | `{"ok":false,"message":"Your temporary password has expired. Ask an orchestra teacher for a new one."}` |

`me` is `{"member_id":1,"name":"Lim Jia Hui","class_name":"5 Bestari","email":"…@moe-dl.edu.my","committee":true,"post":"President","browsers":2}`. `post` is null for ordinary members. `browsers` is how many browsers are signed in to this login now, this one too.

`last_login` is the sign-in before this one, or null, and `wrong_tries` how many wrong passwords were typed for this email since then. The website warns when more were typed than on this page.

The handler always COMMITs so failed-attempt counts are saved.

### `POST auth/change-password`
Fields: `token`, `old`, `new`

200 → `{"ok":true,"token":"<new token>","expires":"…","me":{…}}`. All other sessions end, and the new session keeps the old one's remember setting.
401 → bad or expired token. 400 → `{"ok":false,"message":"…"}`, for example a wrong old password or a new one that breaks a rule. A wrong old password counts towards the lockout.

### `POST auth/logout`
Fields: `token`, `everywhere` (`1` ends every session of this member, not only this one) → 200 `{"ok":true}` (also when the token is already invalid).

### `POST me/data`
Fields: `token`

200 →
```json
{
  "ok": true,
  "me": { "member_id": 1, "name": "…", "class_name": "…", "email": "…", "committee": false, "post": null, "browsers": 1, "emails": true },
  "summary": { /* instruments, available, on_loan, overdue, damaged, members, pending_requests, as_of */ },
  "stock": [ /* same rows as GET stock */ ],
  "instruments": [ /* same rows as GET instruments: code, section, brand, condition, price_rm, remark, state, due_date, and asked */ ],
  "requests": [ /* same item rows as POST status today, including fee_paid_rm, fee_due_rm, proof_status, proof_reject_reason, for this member only */ ]
}
```
`price_rm` is null unless the instrument can be borrowed now: its price is in the agreement that the student signs.

`asked` is how many **other** students have a request for this instrument waiting for a teacher. It is missing when nobody has. Who they are is only for the teachers and the committee.

`item_state` in `requests` and `loans` is `Pending`, `Approved`, `Out`, `Overdue`, `Returned`, `Rejected` or `Closed`. `Closed` means that it was approved and nobody came for it: the pages say **Not collected**. Then there is nothing to pay, so `fee_due_rm` is null.

`me.emails` is true while the teachers have emails switched on ([EMAILS.md](EMAILS.md)). Then the pages say that the answer comes by email, and to which address. When it is false or missing they say nothing about emails.

When `me.committee` is true, the response also has:
- `summary.asset_value_rm` and `summary.fees_collected_rm`, and the `price_rm` of every instrument
- `instruments` rows with `holder`, `holder_class`, `loan_id`, `borrow_date` added
- `loans`: the same rows as `committee/data` returns today

With `18_club_loans.sql` installed ([CLUB_LOANS.md](CLUB_LOANS.md)):
- `school_only`, for every member: the names of the sections that are not lent to students, for example `["Double Bass","Percussion","Tuba"]`. Their instruments are still `Available` when they are in the store, but `me/request` refuses them. Without `18` it is missing, and nothing is closed.
- `club_items`, only when `me.committee` is true: what other clubs have now, `[{ "code": "Percussion-5", "club": "Brass Band" }]`. Such an instrument is `On loan` or `Overdue`, with a `borrow_date` and a `due_date` but without `holder` and `loan_id`. Other members only see that it is on loan.

Dates are `YYYY-MM-DD` (the old `GET` routes add `T00:00:00Z`; the pages read only the first 10 letters). In a list, a value that is empty can be missing instead of null, so the pages must accept both.

`proof_status` and `proof_reject_reason` are null when `payment_proof` does not exist. Use dynamic SQL or a check on `user_tables`, so `13` works with or without `12`.

Every row of `requests` also has `needs_parent`: 1 while a parent or guardian still has to sign before that instrument is collected, otherwise null. It is null when `15` is not installed.

401 → `{"ok":false,"message":"Please sign in again."}`. 403 → must change password.

### `POST me/request`
Fields: `token`, `codes`, `due_month`, `remark`. Same rules, messages and answer shape as `POST request` today, but the member comes from the session.

With `15_loan_signature.sql` installed the student also signs, and so does a parent or guardian when the student is under 18:

| Field | Value |
|---|---|
| `terms` | The version of the loan agreement on screen (`TERMS.version` in `web/js/agreement.js`, `c_terms` in `sql/15`) |
| `agree` | `1` when the box is ticked |
| `signature` | The drawing: `M12 80L14 78L18 70M40 60L…`, whole numbers in a box of 600 by 240, up to 4000 characters. `M` starts a stroke, `L` carries on. Only the shape is sent, never the speed or the pressure |
| `typed_name` | Instead of a drawing: the student's full name, compared without caring about case or extra spaces |
| `parent` | `now` when a parent or guardian signs on the same screen, `later` when one still has to sign, `adult` when the student says they are 18 or older. Without it: `later` |
| `parent_name` | With `parent=now`: their full name, not the student's own |
| `parent_relation` | With `parent=now`: `Mother`, `Father` or `Guardian` |
| `parent_signature` | With `parent=now`: their drawing, like `signature`. Empty means they signed by typing their name |
| `parent_agree` | With `parent=now`: `1` when they ticked their own box |

201 → `{"ok":true,"loan_id":137,"due_date":"2027-03-31","signed":true,"message":null}`. The website says "signed" only when the answer has `signed: true`. Without `15` these fields are ignored and `signed` is missing.
400 → `{"ok":false,"loan_id":null,"due_date":null,"message":"…"}` for a broken borrowing rule, a request of the same student that still waits (`Your request 137 is still waiting for a teacher. …`), an instrument that stays at school or is with another club, a missing tick, a drawing that is not a signature, a name that does not match, or an old copy of the page. Then nothing is saved.

### `POST me/signature` (`15_loan_signature.sql`)
Fields: `token`, `loan_id`. Everything on the printed slip (`loanSlip` in `web/js/slip.js`) of one of the student's own requests.

200 →
```json
{
  "ok": true, "loan_id": 137, "name": "…", "class_name": "4 Amanah", "status": "Approved",
  "request_date": "2026-12-23", "decided_by": "Tan Mei Ling", "decision_date": "2026-12-24", "paid_date": null,
  "signed_name": "…", "signed_at": "2026-12-23T10:11:12+08:00", "how": "Drawn", "signature": "M12 80L14 78…",
  "adult": false, "parent_name": "…", "parent_relation": "Mother", "parent_signed_at": "2026-12-23T10:14:02+08:00",
  "parent_how": "Drawn", "parent_signature": "M20 90L31 77…",
  "teacher_name": "Tan Mei Ling", "teacher_signed_at": "2026-12-24T09:02:40+08:00", "teacher_how": "Drawn", "teacher_signature": null,
  "due_date": "2027-03-31", "fee_rm": 20, "changed": false,
  "terms": { "version": "2027-4", "en": "Introduction\nOwnership: …\nUse: …", "ms": "Pengenalan\nPemilikan: …\nKegunaan: …" },
  "items": [ { "instrument_code": "Cello-1", "price_rm": 3500, "condition": "Good", "section_name": "Cello", "brand": "…", "serial_no": "…",
               "borrow_date": null, "return_date": null, "returned_to": null, "not_collected": null } ],
  "receipt": { "status": "Verified", "amount_rm": 20, "reference": "Cello-1", "sent_at": "2026-12-24 12:30",
               "checked_by": "Tan Mei Ling", "checked_at": "2026-12-24 15:05", "image": "data:image/jpeg;base64,…" },
  "message": null
}
```
- `how` is `Drawn` or `Typed`. `signature` is null when the name was typed. The same goes for the `parent_` fields, which are all null until a parent or guardian has signed on the website. `adult` is true when the student said they are 18 or older.
- The `teacher_` fields are null until a teacher has signed while approving (`sign_approve`). **A student never gets the teacher's drawing:** here `teacher_signature` is always null, so nobody can copy it onto something else. `sign_view` has it.
- `receipt` is only there when `12` is installed and the student sent a DuitNow receipt: `Submitted` while it waits for a teacher, or `Verified`, then with the picture (`image`) and who checked it. A rejected one is not shown. `checked_by` can be missing when the account is not on the Teachers list.
- `terms`, `due_date` and the `instrument_code`, `price_rm` and `condition` of the `items` are what was on the slip at the moment of signing, whatever changed later. `changed` is true when the request no longer has the instruments or the return date that were signed for.
- `not_collected` is 1 for an instrument that nobody came for, so that it went back to the others. Otherwise it is null or missing.
- `fee_rm` is the fee that was paid, or else what it is now. The other values are always the present ones.
- A request that nobody signed on the website: `signed_name`, `signed_at`, `how` and `signature` are null, and the agreement, instruments, prices and return date are those of now. The slip can then be printed and signed by hand.
- `terms`: the first line is the introduction, every other line one clause, `Heading: text`.

404 → `{"ok":false,"message":"You have no request with that number."}`, also for somebody else's request.

### `POST me/parent-signature` (`15_loan_signature.sql`)
A parent or guardian signs later, on the student's My Request page. Fields: `token`, `loan_id`, `terms` (the version the student signed, from `me/signature`), `parent_name`, `parent_relation`, `parent_signature`, `parent_agree`, as in `me/request`. It works once per request, while the request is waiting or open.

200 → `{"ok":true,"loan_id":137,"message":null}`. 400 → `{"ok":false,"loan_id":null,"message":"…"}`. 404 as above.

### `POST me/withdraw`
The student takes back a request that no teacher has answered yet. Fields: `token`, `loan_id`.

200 → `{"ok":true}`. The request is deleted, with its signatures, and the student can send another one at once. What stays is one line in the activity log (`22`): who, when, and which instruments.
400 → `{"ok":false,"message":"…"}` when a teacher has answered it in the meantime, or for the sixth one on the same day. 404 → `{"ok":false,"message":"You have no request with that number."}`, also for somebody else's request. 401 and 403 as above.

### `POST me/payment-proof`
Fields: `token`, `loan_id`, `amount_rm`, `reference_note`, `receipt_data`. Same as `POST payment-proof` today, but the member comes from the session. It calls `stso_receipts.submit_receipt` dynamically, so `13` still compiles without `12`. If `12` is not installed, it returns 400.

### The routes of the old website
`GET summary`, `GET stock`, `GET instruments`, `GET loans`, `POST request`, `POST status`, `POST payment-proof` and `committee/*` (`09`, `12`) keep working until `sql/24` closes them. They count wrong tries like `auth/login` does, and send no price, no worth and no fee. The new website must not call any of them.

When the first students have signed in on the new website, `sql/24_close_old_routes.sql` closes them. Each then answers 410 with `{"ok":false,"message":"This page is out of date. Refresh it, then sign in with your school email."}`. The same file lets browsers call the API only from `https://stso-inventory.vercel.app`: another address of the website has to be added there.

## Teachers' app actions (APEX app 166554, page 1, Ajax process `TODO_ACTION`)

`stso_todo.ajax` passes any job starting with `login_` to `stso_auth.teacher_ajax` with `EXECUTE IMMEDIATE`, as it already does for receipts. `teacher_ajax` repeats the receipts guard: app 166554, page 1, `apex_authentication.is_authenticated`, and APP_USER not null. Job names are at most 20 characters.

Call it as `apex.server.process('TODO_ACTION', { x01: job, x02: …, x03: … })`. Every answer is `{"ok":true|false,"message":"…", …}`. With `22_teacher_sign_in.sql` installed, a teacher who has not typed a sign-in code yet gets `{"ok":false,"guard":"code","message":"…"}` for every job, and every job that changed something is noted in the activity log ([TEACHER_SIGN_IN.md](TEACHER_SIGN_IN.md)).

| `x01` | Inputs | Answer extras |
|---|---|---|
| `todo_summary` | none | `instruments`, `available`, `on_loan`, `overdue`, `pending_requests`, `asset_value_rm`, `fees_collected_rm`, for the stock report |
| `uncollected` | `x02` loan_id | none. Nobody came for what is still waiting on this loan, or it is not needed any more, so it is free again. When nothing was collected, the loan closes. When a part was, only the rest comes off it, and it closes if that part is back already. Refused while a DuitNow receipt still has to be checked |
| `login_list` | none | `items`: `member_id`, `name`, `class_name`, `post`, `email`, `state` (`none`, `temp`, `expired`, `active`, `locked`, `off`), `locked_until` (`YYYY-MM-DD HH24:MI` or null), `last_login` (same format or null). Every member, ordered by class then name |
| `login_create` | `x02` member_id, `x03` email | `slip` |
| `login_reset` | `x02` member_id | `slip` (new temporary password, sessions ended, lock cleared, account turned back on) |
| `login_email` | `x02` member_id, `x03` email | none (changes the email; sessions ended). Emails go to the new address only after somebody has signed in with it, so a typing mistake never sends a student's loan to somebody else |
| `login_unlock` | `x02` member_id | none |
| `login_off` | `x02` member_id | none (turns the login off and ends sessions) |
| `sign_list` | none | `items`: `loan_id`, `how`, `signed_name`, `signed_at` (`YYYY-MM-DD HH24:MI`), `signature`, `adult` (1 or 0), `parent_name`, `parent_relation`, `parent_signed_at` for every waiting or open request that was signed on the website |
| `sign_view` | `x02` loan_id | the same fields as `POST me/signature`, for any request, and the drawing of the teacher in `teacher_signature` |
| `sign_approve` | `x02` loan_id, `x04` the drawing (like `signature` above) or `x07` the teacher's full name when they type it, `x05` teacher_id for an account that is not on the Teachers list | none. Approves like the job `approve`, with the same messages, and keeps the signature. When one of the two fails, neither happens. Without `15` the app uses `approve`, and the teacher signs the printed slip |
| `sign_find` | `x04` words from the name, the class, an instrument or the number on the slip, in any order. Empty: every loan | `items`: `loan_id`, `name`, `class_name`, `codes`, `status`, `out_now` (how many instruments are with the student), `not_collected` (1 when the loan ended without anybody coming for it), `request_date`, `paid_date`. Newest first, at most 51: the app shows 50 and says that there are more |

`sign_*` jobs go to `stso_sign.teacher_ajax` (`15_loan_signature.sql`). The jobs of the label scanner, `store_*`, are in [SCANNER.md](SCANNER.md), those of Club loans, `club_*`, in [CLUB_LOANS.md](CLUB_LOANS.md), and those of Emails, `mail_*`, in [EMAILS.md](EMAILS.md).

`slip` = `{"name":"…","class_name":"…","email":"…","temp_password":"KM7Q-4RTP","expires":"2026-12-28"}`. The temporary password is only ever returned here; only its hash is stored.

Teacher messages are plain English, for example "Lim Jia Hui already has a login. Use Reset password instead." or "That email is already used by Tan Wei Ming."

## Database objects (all in `sql/13_student_login.sql`, all dropped in `00_drop_all.sql`)

- `member_account`, `member_session` and `hash_setting`. Created only if missing, as `09` does for the committee tables and for `wrong_try` and `random_pool` (the limit on wrong tries, and random values, package `stso_secure`). `member_account.withdrawn_day` and `withdrawn_count` count the requests that were withdrawn on that day. A table from before gets the two columns when `13` runs again.
- Package `stso_auth`.
- ORDS templates and handlers for `auth/login`, `auth/change-password`, `auth/logout`, `me/data`, `me/request`, `me/withdraw` and `me/payment-proof`. Use `ensure_template` and never redefine the module.
- One small change to `stso_todo.ajax` in `10_teacher_todo.sql` (the `login_` dispatch).

Tests go in `sql/14_login_tests.sql`, in the same style as `10_committee_tests.sql`, with no ORDS calls.

In `sql/15_loan_signature.sql`: `loan_terms` (every version of the loan agreement), `loan_agreement` (one signed slip per request), `loan_agreement_item` (its instruments, with the price and the condition on the day), `loan_agreement_parent` (the parent or guardian who signed too), `loan_agreement_teacher` (the teacher who approved it and signed for STSO), and the package `stso_sign`. Signed slips, with their drawings, are kept for good: triggers refuse every change and deletion, except when a waiting request is withdrawn.
