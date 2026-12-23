# Student login: API and data contract

The fixed contract between the database (`sql/13_student_login.sql`), the website (`web/`) and the teachers' app (`apex/`). The plan and the reasons behind it are in [LOGIN_PLAN.md](LOGIN_PLAN.md). Change this file first if any of it has to change.

## Rules

| Rule | Value |
|---|---|
| Email | Lower case, trimmed, must match `^[a-z0-9._%+-]+@moe-dl\.edu\.my$`, unique across accounts |
| Temporary password | 8 characters from `ABCDEFGHJKMNPQRSTUVWXYZ23456789`, shown as `XXXX-XXXX`. Valid 7 days. When checking a temporary password, the server ignores case, spaces and hyphens |
| Own password | 12–64 characters. Not equal to the temporary password (after the same normalising), not equal to the email, and must not contain the part of the email before `@` when that part has 4 or more letters and digits. It needs at least one letter, at least 5 different characters, and its letters alone must not be on the short list of easy guesses (`c_blocked` in `sql/13`, the same list as `web/js/password.js`). Capitals, digits and symbols are never required. Checked exactly as typed (case-sensitive) |
| Wrong password | 5 in a row → locked 15 minutes. Locked a second time on the same MYT day → 60 minutes. A correct sign-in sets the count to 0 |
| Unknown email | Same 401 answer as a wrong password, and the server still runs one password hash so the timing matches |
| Session | 64 hex characters, only the SHA-256 is stored. `remember=1` → 30 days, otherwise 12 hours |
| Must change | While `must_change = 'Y'`, every route except `auth/change-password` and `auth/logout` answers 403 `{"ok":false,"must_change":true}` |
| Password change or teacher reset | Deletes all sessions for that member |
| Disabled account or deleted member | Login refused with the same 401 as a wrong password. Existing sessions stop working |
| Committee | `committee = true` when `member.committee_post IS NOT NULL` at the time of each request, not at sign-in |
| Dates | MYT only: `CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24`. Never bare `SYSDATE` |
| Privacy | `ic_no`, `phone_no` and `address` are never selected. Emails never appear in website routes except the signed-in member's own (`me.email`) |

## Website routes (ORDS module `stso.api`, form-encoded POST, JSON answers)

Every answer is a JSON object with `ok` (true or false). Failures also carry a plain-English `message` that the website can show as is. The HTTP status is set with `:status_code`.

### `POST auth/login`
Fields: `email`, `password`, `remember` (`1` or `0`)

| Status | Body |
|---|---|
| 200 | `{"ok":true,"token":"<64 hex>","must_change":false,"expires":"2027-01-13T10:00:00+08:00","me":{…}}` |
| 401 | `{"ok":false,"message":"Email or password is wrong."}` |
| 423 | `{"ok":false,"locked_seconds":873,"message":"Too many wrong tries. Try again in 15 minutes."}` |
| 410 | `{"ok":false,"message":"Your temporary password has expired. Ask an orchestra teacher for a new one."}` |

`me` is `{"member_id":1,"name":"Lim Jia Hui","class_name":"5 Bestari","email":"…@moe-dl.edu.my","committee":true,"post":"President"}`. `post` is null for ordinary members.

The handler always COMMITs so failed-attempt counts are saved.

### `POST auth/change-password`
Fields: `token`, `old`, `new`

200 → `{"ok":true,"token":"<new token>","expires":"…","me":{…}}`. All other sessions end, and the new session keeps the old one's remember setting.
401 → bad or expired token. 400 → `{"ok":false,"message":"…"}`, for example a wrong old password or a new one that breaks a rule. A wrong old password counts towards the lockout.

### `POST auth/logout`
Fields: `token` → 200 `{"ok":true}` (also when the token is already invalid).

### `POST me/data`
Fields: `token`

200 →
```json
{
  "ok": true,
  "me": { "member_id": 1, "name": "…", "class_name": "…", "email": "…", "committee": false, "post": null },
  "summary": { /* same keys as GET summary */ },
  "stock": [ /* same rows as GET stock */ ],
  "instruments": [ /* same rows as GET instruments: code, section, brand, condition, price_rm, remark, state, due_date */ ],
  "requests": [ /* same item rows as POST status today, including fee_paid_rm, fee_due_rm, proof_status, proof_reject_reason, for this member only */ ]
}
```
When `me.committee` is true, the response also has:
- `instruments` rows with `holder`, `holder_class`, `loan_id`, `borrow_date` added
- `loans`: the same rows as `committee/data` returns today

Dates are `YYYY-MM-DD` (the old `GET` routes add `T00:00:00Z`; the pages read only the first 10 letters). In a list, a value that is empty can be missing instead of null, so the pages must accept both.

`proof_status` and `proof_reject_reason` are null when `payment_proof` does not exist. Use dynamic SQL or a check on `user_tables`, so `13` works with or without `12`.

401 → `{"ok":false,"message":"Please sign in again."}`. 403 → must change password.

### `POST me/request`
Fields: `token`, `codes`, `due_month`, `remark`. Same rules, messages and answer shape as `POST request` today, but the member comes from the session.

With `15_loan_signature.sql` installed the student also signs, so four more fields are needed:

| Field | Value |
|---|---|
| `terms` | The version of the promise on screen (`PROMISE.version` in `web/js/promise.js`, `c_terms` in `sql/15`) |
| `agree` | `1` when the box is ticked |
| `signature` | The drawing: `M12 80L14 78L18 70M40 60L…`, whole numbers in a box of 600 by 240, up to 4000 characters. `M` starts a stroke, `L` carries on. Only the shape is sent, never the speed or the pressure |
| `typed_name` | Instead of a drawing: the student's full name, compared without caring about case or extra spaces |

201 → `{"ok":true,"loan_id":137,"due_date":"2027-03-31","signed":true,"message":null}`. The website says "signed" only when the answer has `signed: true`. Without `15` the four fields are ignored and `signed` is missing.
400 → `{"ok":false,"loan_id":null,"due_date":null,"message":"…"}` for a broken borrowing rule, a missing tick, a drawing that is not a signature, a name that does not match, or an old copy of the page. Then nothing is saved.

### `POST me/signature` (`15_loan_signature.sql`)
Fields: `token`, `loan_id`. What this student signed for one of their own requests.

200 →
```json
{
  "ok": true, "loan_id": 137, "signed_name": "…", "signed_at": "2026-12-23T10:11:12+08:00",
  "how": "Drawn", "signature": "M12 80L14 78…", "erased_on": null,
  "due_date": "2027-03-31", "fee_rm": 20,
  "terms": { "version": "2027-1", "en": "one promise per line", "ms": "satu janji setiap baris" },
  "items": [ { "instrument_code": "Cello-1", "price_rm": 3500 } ],
  "message": null
}
```
`how` is `Drawn` or `Typed`. `signature` is null when the name was typed, or once the drawing is deleted (then `erased_on` has the date). `due_date`, `fee_rm` and `items` are what was on the slip at the moment of signing, whatever changed later.
404 → `{"ok":false,"message":"You did not sign this request on the website."}`, also for somebody else's request.

### `POST me/payment-proof`
Fields: `token`, `loan_id`, `amount_rm`, `reference_note`, `receipt_data`. Same as `POST payment-proof` today, but the member comes from the session. It calls `stso_receipts.submit_receipt` dynamically, so `13` still compiles without `12`. If `12` is not installed, it returns 400.

### Unchanged during rollout
`GET summary`, `GET stock`, `GET instruments`, `GET loans`, `POST request`, `POST status`, `POST payment-proof` and `committee/*` keep working until the cutover. The new website must not call any of them.

## Teachers' app actions (APEX app 166554, page 1, Ajax process `TODO_ACTION`)

`stso_todo.ajax` passes any job starting with `login_` to `stso_auth.teacher_ajax` with `EXECUTE IMMEDIATE`, as it already does for receipts. `teacher_ajax` repeats the receipts guard: app 166554, page 1, `apex_authentication.is_authenticated`, and APP_USER not null. Job names are at most 20 characters.

Call it as `apex.server.process('TODO_ACTION', { x01: job, x02: …, x03: … })`. Every answer is `{"ok":true|false,"message":"…", …}`.

| `x01` | Inputs | Answer extras |
|---|---|---|
| `login_list` | none | `items`: `member_id`, `name`, `class_name`, `post`, `email`, `state` (`none`, `temp`, `expired`, `active`, `locked`, `off`), `locked_until` (`YYYY-MM-DD HH24:MI` or null), `last_login` (same format or null). Every member, ordered by class then name |
| `login_create` | `x02` member_id, `x03` email | `slip` |
| `login_reset` | `x02` member_id | `slip` (new temporary password, sessions ended, lock cleared, account turned back on) |
| `login_email` | `x02` member_id, `x03` email | none (changes the email; sessions ended) |
| `login_unlock` | `x02` member_id | none |
| `login_off` | `x02` member_id | none (turns the login off and ends sessions) |

| `sign_list` | none | `items`: `loan_id`, `how`, `signed_name`, `signed_at` (`YYYY-MM-DD HH24:MI`), `signature` for every waiting or open request that was signed on the website |
| `sign_view` | `x02` loan_id | the same fields as `POST me/signature`, plus `class_name` and `changed` (true when the request no longer has the instruments or the return date that were signed for) |

`sign_*` jobs go to `stso_sign.teacher_ajax` (`15_loan_signature.sql`). The jobs of the label scanner, `store_*`, are in [SCANNER.md](SCANNER.md).

`slip` = `{"name":"…","class_name":"…","email":"…","temp_password":"KM7Q-4RTP","expires":"2026-12-28"}`. The temporary password is only ever returned here; only its hash is stored.

Teacher messages are plain English, for example "Lim Jia Hui already has a login. Use Reset password instead." or "That email is already used by Tan Wei Ming."

## Database objects (all in `sql/13_student_login.sql`, all dropped in `00_drop_all.sql`)

- `member_account` and `member_session`. Created only if missing, as `09` does for the committee tables.
- Package `stso_auth`.
- ORDS templates and handlers for `auth/login`, `auth/change-password`, `auth/logout`, `me/data`, `me/request` and `me/payment-proof`. Use `ensure_template` and never redefine the module.
- One small change to `stso_todo.ajax` in `10_teacher_todo.sql` (the `login_` dispatch).

Tests go in `sql/14_login_tests.sql`, in the same style as `10_committee_tests.sql`, with no ORDS calls.

In `sql/15_loan_signature.sql`: `loan_terms` (every version of the promise), `loan_agreement` (one signed slip per request), `loan_agreement_item` (its instruments, with the price on the day), and the package `stso_sign`. The drawing is emptied 90 days after everything on the request is back, or after it was turned down (`c_keep_days`). Who signed, when and what they promised is kept with the loan.
