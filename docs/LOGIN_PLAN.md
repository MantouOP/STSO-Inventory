# Plan: student login for the STSO website

Status: **proposal, not built yet.** For the team to review before any code changes.

## Goal

Every student signs in before they can use the website. A teacher registers each student once, with the student's MOE (DELIMa) email, and the system gives them a temporary password to hand over. Students choose their own password the first time they sign in. Too many wrong passwords lock the account for a while, and the screen shows a countdown.

This replaces two things that exist today:

- The **name + class + last 4 IC digits** check on Borrow, My Request and the receipt upload. It can be guessed (10,000 combinations, no limit).
- The separate **committee PIN**. Committee members sign in with the same account; their committee post gives them the extra pages.

Teachers keep using the Oracle APEX app and its own sign-in. Nothing changes for them except the new account buttons.

## What students see

1. **Sign-in screen** (the only page without an account). STSO crest, two boxes, one button:
   - **MOE email** (must end in `@moe-dl.edu.my`)
   - **Password**, with a **Show** button
   - **Keep me signed in on this phone** (ticked by default; 30 days. Unticked: until the browser tab closes)
   - **Forgot your password?** opens: "Ask an orchestra teacher to reset it. They will give you a new temporary password."
2. **First sign-in** with a temporary password goes straight to **Choose your password**: type it twice, at least 12 characters, then they are in. No symbols or capitals are required: the screen suggests three or four words, which is easy for Form 1 students. A short list of easy guesses (`password`, `orchestra`, `samtet`…) is refused.
3. **Wrong password:** "Email or password is wrong. 3 tries left."
4. **Locked:** "Too many wrong tries. Try again in **14:32**." The timer counts down on screen and the Sign in button wakes up when it reaches zero.
5. **Signed in:** the site as it is now, but simpler:
   - Home says "Hi Jia Hui" and shows their current instruments and due dates.
   - **Borrow** skips the "who are you" step (name and class come from the account).
   - **My Request** shows their requests straight away, with no lookup form.
   - **Committee** appears in the menu only for members with a committee post.
   - **Sign out** sits under the Display menu.
6. **Changing password** later: Display menu → **Change password**. Changing it signs out every other device.

## What teachers see (APEX app 166554)

A **Student logins** panel on the teachers' home page (page 1), listing every member with a search and a class filter. No typing of passwords: the system makes them.

| Button | What it does |
|---|---|
| **Create login** (on a member) | Teacher enters the student's MOE email. The system makes a temporary password and shows it **once**, with a **Print slip** button. |
| **Create logins for a class** | Filter to a class, type each student's MOE email into their row, press **Create logins for all filled rows**. The system makes temporary passwords and prints one slip per student, ready to cut and hand out. |
| **Reset password** | New temporary password, shown once with a slip. Ends the student's sessions and clears any lock. |
| **Unlock** | Clears a lock without changing the password. |
| **Turn off login** | For students who leave. Their loan history stays. |

A slip looks like:

```
STSO Instruments — your login
Name:      Lim Jia Hui (5 Bestari)
Email:     m-1234567@moe-dl.edu.my
Temporary password:  KM7Q-4RTP
Go to stso-inventory.vercel.app, sign in, and choose your own password.
This password stops working on 28 Dec 2026.
```

**New student joins:** teacher adds the member as today, types their MOE email, presses Create login, prints the slip. Done in under a minute.

## Rules

| Rule | Value |
|---|---|
| Email | Must end in `@moe-dl.edu.my`, stored in lower case, unique |
| Temporary password | 8 characters from letters and digits that are hard to mix up (no `0/O`, `1/I/L`), shown as `KM7Q-4RTP`. Works for 7 days, then a teacher must reset it |
| Student's own password | 12 to 64 characters, not the same as the temporary one, not containing their email, not an easy guess (see `docs/LOGIN_API.md`) |
| Wrong passwords | 5 in a row locks the account for 15 minutes. If it is locked again the same day, 1 hour. A correct sign-in resets the count |
| Session | 30 days with "Keep me signed in", otherwise 12 hours. Only a hash of the token is stored |
| Password reset or change | Ends all sessions for that account |
| Unknown email | Same "Email or password is wrong" message, so nobody can test which emails have accounts |

## Database (new script `sql/13_student_login.sql`)

Kept outside the 8-table poster design, like the committee tables.

**`member_account`**

| Column | Notes |
|---|---|
| `member_id` | PK, FK → `member` |
| `email` | `UNIQUE`, `CHECK (email = LOWER(email) AND email LIKE '%@moe-dl.edu.my')` |
| `pw_salt`, `pw_hash`, `pw_rounds` | Password hash (see below) |
| `must_change` | `Y` while on a temporary password |
| `temp_expires` | When the temporary password stops working |
| `failed_count`, `locked_until`, `lock_count_day` | Lockout |
| `last_login`, `disabled_at`, `created_by` | Housekeeping |

**`member_session`**: `token_hash` (PK), `member_id`, `created_at`, `expires_at`. Same design as `committee_session`, which it replaces.

**Package `stso_auth`:** `create_login`, `reset_password`, `unlock`, `disable_login` (teachers only, called from APEX), `login`, `change_password`, `logout`, `session_member` (website), `now_myt`.

**Password hashing.** Passwords need stronger protection than the 6-digit PINs: PBKDF2-HMAC-SHA256 with a per-account salt and many rounds. Use `DBMS_CRYPTO.MAC` if oracleapex.com grants it; otherwise build HMAC from `STANDARD_HASH` and `UTL_RAW`. **First step of the build:** time it on oracleapex.com and pick the number of rounds that takes about 0.3 seconds per sign-in. Store `pw_rounds` per account so it can be raised later.

All dates use MYT (`TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24)`), never bare `SYSDATE`. Both tables and the package are added to `00_drop_all.sql`.

## API changes (`stso.api`)

New, all form-encoded POSTs (no CORS preflight). Exact fields and answers: [LOGIN_API.md](LOGIN_API.md).

| Route | Sends | Returns |
|---|---|---|
| `auth/login` | `email`, `password`, `remember` | `token`, `name`, `class`, `committee` (true/false), `must_change` — or 401 with tries left — or 423 with `locked_seconds` |
| `auth/change-password` | `token`, `old`, `new` | ok, new `token` (other sessions ended) |
| `auth/logout` | `token` | ok |
| `me/data` | `token` | the student's name and requests, stock, instruments; plus holders and the loan register for committee members |
| `me/request` | `token`, `codes`, `due_month`, `remark` | as today |
| `me/payment-proof` | `token`, `loan_id`, `amount_rm`, `reference_note`, `receipt_data` | as today |

Retired after cutover: `status`, the IC-based `request` and `payment-proof`, `committee/login`, `committee/data`, `committee/logout`. The `committee_access` and `committee_session` tables are dropped once nobody uses them.

`GET summary` stays public for now because the teachers' dashboard reads it. It holds counts only. `GET stock`, `GET instruments` and `GET loans` are removed once the website reads `me/data`.

Privacy: emails never appear in public routes or committee screens. `ic_no`, `phone_no` and `address` are still never selected.

## Website changes (`web/`)

- New `web/js/pages/login.js` (sign in, choose password, locked countdown).
- The router sends every page to the sign-in screen until there is a valid session. The token is kept in `localStorage` ("keep me signed in") or `sessionStorage`.
- A 401 from any call signs the student out and returns them to the sign-in screen.
- Borrow loses step 1. My Request loses its form. The committee PIN screen goes.
- The saved offline copy (`snapshot.json`) can no longer be shown before sign-in. If the database is down, the sign-in screen says "The system is resting. Try again later."

## Tests

- `sql/14_login_tests.sql`, in the same style as `10_committee_tests.sql`:
  - email rules
  - temporary password works once, then must change
  - temporary password expiry
  - wrong-password count, 15-minute lock and 1-hour lock
  - unknown email gives the same answer as a wrong password
  - reset ends sessions
  - disabled account refused
  - session expiry
  - committee flag follows `committee_post`
- Playwright with a mocked API: sign in, first-time password change, locked countdown, sign out, 401 handling, on phone and desktop.

## Rollout

1. **Build and test** on a copy (`zt_` tables or a test schema), never on live data first.
2. **Install** `13_student_login.sql` on live. The old routes keep working, so nothing breaks yet.
3. **Teachers add emails** for all members, either one by one or from a class list CSV, then **Create logins for a class** and print the slips.
4. **Hand out slips** in orchestra practice.
5. **Switch the website** to the login version (Vercel deploy).
6. After a week with no problems, **remove the old routes** and the committee PIN tables.

## Questions to confirm before building

1. **DELIMa addresses:** do all students, including new Form 1s, have a working `@moe-dl.edu.my` address in the first week of school? If not, a student without one cannot get an account. Do we allow a teacher-approved exception, or wait?
2. **Address format:** is it always `@moe-dl.edu.my`, or do some students have other MOE domains?
3. **Who can reset passwords:** teachers only, or committee members too? (The plan says teachers only, in APEX. Allowing committee members means a reset button on the website.)
4. **Is a 7-day temporary password long enough** for slips to reach students during holidays? (It was 14 days; shortened in December 2026. A teacher can always press Reset for a new slip.)
