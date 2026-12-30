# Contributor & AI Agent Guide (`AGENTS.md`)

Shared technical context, invariants, and handoff rules for all teammates and AI coding agents working on **STSO-Inventory** (WIA2001 Database Part 2, OCC1 Group 1).

---

## 1. Architecture & Live Environments

| Layer | Repo Files | Live Environment | Notes |
|---|---|---|---|
| **Oracle Database (3NF)** | `sql/00`–`sql/08`, `run_all.sql` | `oracleapex.com` workspace `stso-inventory` | `08_roles_dba_only.sql` is Oracle XE / DBA-only; not part of `run_all.sql`. `07_tests.sql` has 40 tests (`T01`–`T40`). |
| **ORDS REST API** | `sql/09_rest_api.sql`, `sql/12_payment_proofs.sql`, `sql/13_student_login.sql`, `sql/15_loan_signature.sql` (+ tests `10_committee_tests.sql`, `14_login_tests.sql`, `17_sign_and_store_tests.sql`) | `https://oracleapex.com/ords/stso-inventory/api/` | The new website: `POST auth/login`, `auth/change-password`, `auth/logout`, `me/data`, `me/request`, `me/signature`, `me/parent-signature`, `me/payment-proof`. Contract: [`docs/LOGIN_API.md`](docs/LOGIN_API.md). The first website, until `sql/24_close_old_routes.sql` closes them: `GET summary`, `GET stock`, `GET instruments`, `GET loans`, `POST request`, `POST status`, `POST payment-proof`, `committee/*`. Nothing new may call those. |
| **Teachers' App** | `apex/stso.css`, `apex/stso-teachers.js`, `web/sam-tet.webp` | `https://oracleapex.com/ords/r/stso-inventory/stso-inventory/home` | Oracle APEX App `166554` (Universal Theme / Iris). The app loads `#APP_FILES#stso#MIN#.css` (`sam-tet.webp` for `.stso-hero-photo`). Its files are uploaded together as `install/app-files.zip`: see the next row. |
| **Install files** | `install/build.mjs` (`npm run build`) makes `install/database.sql`, `install/app-files.zip` and `install/way-back.sql`; `install/way-back-first.sql` | SQL Workshop and App `166554`, by hand | What somebody carries into APEX: the scripts of step 2 in one file, every file of the app in one zip with `stso.min.css`, and the version that is live now to go back to. Never edit the three by hand. Steps and way back: README > *Putting the new version live*. |
| **Teachers' To do list** | `sql/10_teacher_todo.sql`, `docs/TEACHERS_GUIDE.md` | App `166554` page 1 | Package `stso_todo`: Dynamic Content region "To do" (Static ID and HTML DOM ID `todo`, `RETURN stso_todo.render;`) and Ajax Callback `TODO_ACTION` (`stso_todo.ajax;`). Each button runs the same UPDATE/INSERT as `05_daily_operations.sql`, so the triggers still check every rule. Not part of `run_all.sql`. |
| **Second sign-in step and the logs** | `sql/22_teacher_sign_in.sql` (+ tests `23_teacher_sign_in_tests.sql`), `apex/stso-guard.js`, `apex/stso-qr.js` = `web/js/qr.js`, [`docs/TEACHER_SIGN_IN.md`](docs/TEACHER_SIGN_IN.md) | App `166554`, all pages (not live yet) | A code after the APEX password, **Teachers' sign-in** and **Activity**. Keep both out of the File URLs. The two copies of the QR code must stay identical (tested). |
| **Security checks** | `sql/24_close_old_routes.sql`, `sql/25_security_check.sql`, `SECURITY.md`, README > *Keeping it safe*, `.github/workflows/codeql.yml` | Oracle and GitHub | `25` changes nothing and can run at any time. It is the one list of what is not right yet: scripts, settings, files and pages. `24` only after students have signed in on the new website. |
| **Printed slip** | `web/js/slip.js` = `apex/stso-slip.js` | Both apps | The slip and the reports on STSO's letterhead. The two files must stay identical (tested): copy after every change. `stso-teachers.js` loads `stso-slip.js` when a teacher opens a slip, so keep it out of the File URLs. |
| **Signing and Loan slips** | `apex/stso-sign.js` = `web/js/sign.js`, `apex/stso-records.js` | App `166554` page 1 | `stso-teachers.js` loads the first when it opens the window to sign in (**Approve**), the second for **Loan slips**. Keep both out of the File URLs. The two copies of the box to sign in must stay identical (tested). A new screen of the teachers' app gets its own file and a line in `SCREENS`. |
| **Club loans** | `apex/stso-clubs.js`, `sql/18_club_loans.sql` (+ tests `19_club_tests.sql`), `docs/CLUB_LOANS.md` | App `166554` page 1 (not live yet) | Which sections stay at school, and what other clubs borrow. `stso-teachers.js` loads `stso-clubs.js` when a teacher opens **Club loans**, so keep it out of the File URLs. |
| **Instrument record** | `apex/stso-assets.js`, `apex/stso-files.js` = `web/js/files.js`, `sql/20_instrument_record.sql` (+ tests `21_instrument_record_tests.sql`), `docs/INSTRUMENT_RECORD.md` | App `166554` page 1 (not live yet) | Every instrument and the total worth, for the files of the school and the club. Loaded when a teacher opens it, so keep both files out of the File URLs. |
| **Emails to students** | `sql/26_emails.sql` (+ tests `27_email_tests.sql`), `apex/stso-mail.js`, `web/assets/mail/`, [`docs/EMAILS.md`](docs/EMAILS.md) | App `166554` page 1, and APEX's own mail function (not live yet) | Package `stso_mail`: the outbox, every email, the reminders. Off until a teacher switches it on under **All Records > Emails**. Keep `stso-mail.js` out of the File URLs. |
| **Real students and instruments** | `sql/28_real_lists.sql` (+ tests `29_real_lists_tests.sql`), `sql/30_remove_samples.sql`, `apex/stso-lists.js`, [`docs/REAL_LISTS.md`](docs/REAL_LISTS.md) | App `166554` page 1, and SQL Workshop (not live yet) | A teacher pastes a list from Excel under **All Records > Add a list**, or one with MOE emails under **Student logins**, both with `stso-lists.js`: keep it out of the File URLs. `30` takes the made-up rows of `04`, `05` and `11` out, and changes nothing until its first switch says TRUE. |
| **Label scanner** | `apex/stso-scan.js`, `sql/16_store_checks.sql`, `docs/SCANNER.md` | App `166554` page 1 | `stso-teachers.js` loads `stso-scan.js` from the same folder when a teacher presses **Scan a label**, so keep it out of the File URLs. The QR reader is our own code and runs on the phone: never send a camera picture anywhere. |
| **Public Website** | `web/` | `https://stso-inventory.vercel.app` | Static HTML + native ES modules (`web/js/`, `web/css/`), no build step. Every page needs a signed-in student; calls only `auth/*` and `me/*` from the browser. `web/sw.js` keeps the site's own files for use without a signal and must never store an API answer; its file list has to match `web/js/` and `web/css/` (tested). `web/vercel.json` sets the security headers: a new outside address needs an entry there. Node tests in `tests/`. |
| **Official STSO website** | `website/` | Not published yet | Separate static site for the public, no database. Five pages, the privacy notice, the credits and `404.html`; the bar at the top and the footer are the same on all of them (tested). Facts live in `website/js/content.js`, `shows.js` and `awards.js`; every sentence needs its Chinese and Malay in `words.js` (tested). Use only facts the committee has confirmed or a published source, and add doubtful ones to `TO_CHECK`. No student names. This repository is public: never commit a photo with a recognisable student's face until the school and the parents agree. YouTube may load only after a visitor presses play. The map (`map.js`, `streets.js`) uses OpenStreetMap data, so its credit on the Concerts page must stay (tested). `web/js/plan.js` and `website/js/plan.js` must stay identical (tested). |

---

## 2. Non-Negotiable Invariants & Oracle Gotchas

Use gold accents for the student site and royal blue for the teachers’ app in both themes.

1. **Always use Malaysia Time (`UTC+8`), never bare `SYSDATE`:**
   - `oracleapex.com` runs in UTC, so `SYSDATE` is 8 hours behind Malaysia (`00:00`–`07:59 MYT` causes off-by-one-day overdue and due-date bugs).
   - Use `TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24)` in SQL/PLSQL and format API timestamps as `+08:00`.
2. **Compound Trigger & `ON DELETE CASCADE` Safety (`sql/02_triggers.sql`):**
   - `loan_item.fk_item_loan` has `ON DELETE CASCADE`.
   - When `DELETE FROM loan` cascades into `loan_item`, Oracle forbids querying `loan` inside `loan_item` triggers (`ORA-04091`).
   - `trg_loan_rules` records deleted `Pending` `loan_id`s in `stso_trg_ctx.g_deleting_loan_ids`, and `trg_loan_item_rules` skips checking those IDs. Do **not** remove `stso_trg_ctx` or allow `trg_loan_item_rules` to query `loan` during a parent cascade.
3. **Sample Data & Daily Ops Compatibility (`sql/04`, `sql/05`):**
   - `04_sample_data.sql` inserts `Closed`/`Rejected` `loan` rows first and their `loan_item` rows right after — `INSERT` on `loan_item` must stay allowed for historical seeding.
   - `05_daily_operations.sql` updates `loan_item.remark` **after** setting a loan's status to `'Rejected'` — `trg_loan_item_rules` must allow `remark`-only updates on `Rejected` loans while blocking changes to `instrument_code`, `borrow_*`, and `return_*`.
4. **ORDS Module Deadlock on `oracleapex.com` (`sql/09_rest_api.sql`):**
   - Never call `ORDS.DELETE_MODULE` or `ORDS.DEFINE_MODULE` unconditionally on an existing module — on `oracleapex.com` that throws `ORA-00060`. Always check `user_ords_modules` first and only redefine templates/handlers.
5. **Run Order Independence (`run_all.sql` vs `sql/09_rest_api.sql`):**
   - `run_all.sql` runs `00`–`07` without ORDS. Keep `07_tests.sql` free of ORDS dependencies so it runs cleanly on FreeSQL / SQLcl / APEX SQL Workshop.
   - Keep `sql/00_drop_all.sql` in sync with **every** table, view, procedure, and package created in `01`, `02`, `03`, `09`, `10`, `12`, `13`, `15`, `16`, `18`, `20`, `22` and `26`, and the job of `26`.
6. **PDPA / Privacy Boundary:**
   - Member `ic_no`, `phone_no`, and `address` must **never** be selected in `09_rest_api.sql` or `v_committee_*` views. Only the borrower check of the first website (`submit_request`, `stso_portal.find_member`) compares IC digits, until `24` closes it. The login website never asks for them.
   - **Public endpoints never name borrowers.** `GET instruments` has no holder columns and `GET loans` returns no rows (its template stays, see invariant 4). Borrower names and the register are only in `POST me/data` for committee members (and legacy `committee/data`), behind a valid token. Test fixtures in `tests/fixtures/` use made-up names only. Emails in `member_account` are never returned except the member's own (`me.email`) and to signed-in teachers (`login_list`).
7. **Legacy committee PIN sign-in (`stso_portal` in `09`, ended by `24`, which also deletes the PINs):**
   - PINs are 6 digits, stored only as salted SHA-256 (`committee_access`). Sessions are stored only as the SHA-256 of the token (`committee_session`, 8 hours). Never store or log a raw PIN or token.
   - Only members with `committee_post` set may sign in, and `token_member` rechecks it on every request. 5 wrong PINs lock for 15 minutes. `set_committee_pin` ends that member's existing sessions.
   - `09` creates the two committee tables only if they are missing, so rerunning it keeps PINs. Both are dropped in `00_drop_all.sql`. Tests live in `10_committee_tests.sql`, not `07`.
8. **Student sign-in (`stso_auth` in `13`, contract `docs/LOGIN_API.md`):**
   - Emails must end in `@moe-dl.edu.my` and are stored lower case. Passwords are PBKDF2-HMAC-SHA256 with a per-account salt and `pw_rounds`; both hashing paths (DBMS_CRYPTO and the portable `STANDARD_HASH` one) must give identical output. `stso_auth.tune` measures the database at every run of `13` and picks the rounds; never lower them by hand. Never store, log or return a password or token, except a teacher-issued temporary password returned once in a `slip`.
   - Temporary passwords: 8 characters, 7 days, compared ignoring case, spaces and hyphens; `must_change = 'Y'` blocks every route except `auth/change-password` and `auth/logout` (403).
   - Own passwords: 12–64 characters plus the easy-guess checks of `stso_auth.weak_reason`. `web/js/password.js` has the same rules and list for instant feedback; change both together (`tests/password.test.mjs` compares them).
   - 5 wrong tries lock for 15 minutes, a second lock the same MYT day 60 minutes. Unknown emails get the same 401 after one hash and the same lock. Password change or teacher reset ends all sessions, `everywhere=1` on `auth/logout` too.
   - Without "Keep me signed in" the website signs out after 30 minutes without use (`web/js/idle.js`). A new page needs nothing for that.
   - Committee access is `member.committee_post IS NOT NULL` checked on every request, never cached at sign-in.
   - Teacher actions (`login_*` jobs) run only through `stso_todo.ajax` on authenticated App 166554 page 1. `13` creates its tables only if missing and leaves ORDS untouched unless `stso_auth` compiled (error `-20309`). Tests live in `14_login_tests.sql`, not `07`.
9. **Loan Item States (`v_loan_register` & `web/js/model.js`):**
   - An `Approved` loan item with `borrow_date IS NULL` and `return_date IS NULL` has `item_state = 'Approved'` (UI badge: `"To collect"`), **not** `'Out'` or `'Overdue'`. Only handed-over items (`borrow_date IS NOT NULL`, `return_date IS NULL`) appear in the `"Loan record"` slip or count as `'Overdue'`.
   - `item_state = 'Closed'` means approved, and nobody came for it (`Closed` with `borrow_date IS NULL`). Both apps say **Not collected**, and nothing has to be paid. A teacher does that with `stso_todo.not_collected`. A loan has one status for all its instruments, so when a part was collected, only the rest is taken off it.
   - One request at a time waits for a teacher. A student can withdraw it (`me/withdraw`) until it is answered, 5 a day. Whatever works on a loan locks its row first, so that a teacher and a student never both win.
   - Members see how many others asked for an instrument (`asked`), never who. Teachers and the committee see the names.
10. **Case labels (`web/js/labels.js`, `roll.js`, `crest.js`):**
   - Every label carries the black plate with the crest and STSO, so cases are not mixed up with other orchestras' at competitions. Do not remove it or make it smaller.
   - Pictures for the small label printer are pure black and white at 203 dpi, at most 48 mm (384 dots) wide, with nothing within 1 mm of the edge.
   - The office number is `OFFICE` in `web/js/rules.js` and `phone` in `website/js/content.js`: change both together (tested). Never print a person's own number.
   - `LABEL_SITE` is printed on stickers that cannot be changed. Do not edit it without asking the committee.
   - The scanner (`stso-scan.js`) reads only what comes after `#/i/`, so old stickers keep working if the address changes. Keep it that way.
11. **Signed loans (`stso_sign` in `15`, `web/js/agreement.js`, `web/js/signform.js`, `web/js/slip.js`, `signToApprove` in `apex/stso-teachers.js`):**
   - Never edit the words of an agreement that somebody has signed. Add a new version in `sql/15` (`loan_terms` and `c_terms`) and in `agreement.js`, and publish both together (`tests/sign.test.mjs` compares the words). A teacher has to approve the new words first.
   - A student under 18 needs a parent or guardian to sign too, on the website or on the printed slip. The apps say so and warn at the hand-over, but nothing is blocked: the teacher decides.
   - A teacher signs for STSO when approving (`sign_approve`, one transaction with `stso_todo.approve`). Students see the teacher's name and the time, never the drawing: `me/signature` must not send it. "Use my last signature" keeps the drawing in the page's memory only, never in the browser's storage.
   - The slip shows a DuitNow receipt only after a teacher has verified it, and only as a JPEG in base64.
   - Keep only the shape of the ink, never its speed or pressure. Only the student and the teachers may see it: never in `me/data`, on a public route or in the committee's pages. Signed slips are kept for good, as STSO's record (the agreement and the borrowing form say so). The `trg_agreement_*keep` triggers refuse every change and deletion. Only a request that is withdrawn while it waits takes its slip with it.
   - `15` replaces the handler of `me/request`. `13` leaves that handler alone when `15` is installed, so re-running `13` never brings back unsigned requests.
12. **Damage reports and stock checks (`stso_store` in `16`, contract `docs/SCANNER.md`):**
   - One open report for each damaged instrument, opened and closed by `trg_damage_log`, whichever page changes the condition. Do not insert or close reports by hand.
   - What a teacher writes in a damage report is for teachers only. `instrument.remark` is public.
   - A finished stock check keeps no names of who had what.
13. **What stays at school, and club loans (`stso_clubs` in `18`, contract `docs/CLUB_LOANS.md`):**
   - Teachers choose the sections in the app. Never write a section's name into the code: read `school_only_section`, or `school_only` in `me/data`.
   - `18` makes `v_open_items` again with what clubs have, so run it again whenever `03` is run again. An item of a club has no `loan_id` and no `member_id`: use a `LEFT JOIN`, or the instrument disappears from the count.
   - Available means in the store. Free to borrow is `free` in `web/js/model.js`: in the store, and its section is not closed.
   - The conditions on the slip of a club follow rule 11: never edit words that somebody has signed, add a version to `club_terms` and `c_terms`. A teacher approves `C1` first.
   - A club loan has names only, no phone numbers. Which club has something is for teachers and the committee, never for `me/data` of other members.
14. **Instrument record (`stso_assets` in `20`, contract `docs/INSTRUMENT_RECORD.md`):**
   - Worth is the sum of `instrument.price_rm` without what is written off. Age and wear are not taken off, and the paper says so.
   - The school's form keeps the words and the three signatures of its own template (Lampiran 19). It is not the government's asset register (KEW.PA): do not call it that.
   - Who paid for an instrument is for teachers only: never in `me/data`, on a public route or on either website.
15. **Privacy notices and credits:**
   - `web/js/pages/privacy.js` (members, `#/privacy`, readable without signing in) and `website/privacy.html` (visitors) must stay true. When a table, a route or a page changes what is kept about a person, who sees it or for how long, change the notice in the same commit, in every language, with its date. Never write there that something complies with a law.
   - The official website keeps nothing but the chosen language, and asks no other site for anything before a visitor presses play (tested). Counting visitors, a form that sends something or a font from elsewhere would make its notice wrong.
   - It never takes payments and never shows a bank account or a QR code to pay: a teacher arranges that. Name a sponsor only with their permission (`sponsors` in `content.js`).
   - Who built it stands in the footer of both websites and of the teachers' app (`foot.made`, `web/js/shell.js`, `addCredits` in `apex/stso-teachers.js`) and on `website/credits.html`. Change the names in all of them together (tested), and only when the person agrees. The other four of the course group agreed to `credits.html` only.
16. **Scope Authority:**
   - Where interview notes and `OCC1-1 Design Poster.pdf` differ (e.g., no separate repair module, flat RM 10 / RM 20 rental rate, no attire form), **the poster wins** unless the team explicitly updates both.
   - What the orchestra needs beyond the poster lives in separate, optional scripts (`12`, `13`, `15`, `16`, `18`, `20`, `22`, `26`) that only add tables. `28` also makes `member.ic_no` and `member.phone_no` optional, so no new code may count on them. The graded design (`00`–`07`, 8 tables) must build, run and pass its tests without them, and the apps must say what is missing instead of breaking.
17. **Locks that have to stay (`stso_guard` and `stso_log` in `22`, `stso_secure` in `09`, both `vercel.json`):**
   - Every teacher job goes through `stso_todo.ajax`, which asks `stso_guard.before_job` first. A new package gets its own prefix there, never an APEX process of its own. A new job that only reads goes into `only_reads`; every other one is written into the activity log and needs its words in `apex/stso-guard.js` (tested).
   - The logs never hold a name, email, phone number, IC number or address of a student, only numbers. Nobody may change or delete a line of `activity_log`: no exceptions for "just this once".
   - Whatever checks a secret (a password, a code, a PIN) counts wrong tries with `stso_secure.take` or like `stso_auth` does, takes as long for an unknown name as for a known one, and stores only a hash.
   - Text that people typed goes through `stso_secure.plain_text`. An unexpected error is answered with a plain sentence and noted, never with `SQLERRM`.
   - Tokens travel in the form, never in an address. The apps put text into a page with `textContent`, or `esc()` on the student site. No `innerHTML` in `apex/`, no script or handler written into an HTML page (tested).
   - Loosen nothing in `web/vercel.json` or `website/vercel.json` without a reason in `DEVLOG.md`: `tests/security.test.mjs` checks both.
   - GitHub actions are pinned to a commit, with the version behind it. Dependabot proposes the next one.
   - A new route or job needs a line in `tests/oracle/attack_tests.sql`. If you find a problem in what is live now, tell the team privately ([`SECURITY.md`](SECURITY.md)): not in a commit, a pull request, `DEVLOG.md` or Discord.
18. **Emails to students (`stso_mail` in `26`, contract `docs/EMAILS.md`):**
   - An email never stops what it is about. A trigger only puts a line in `mail_out`; sending comes afterwards, outside the loan's transaction, and an error there is noted, never shown to the student. Never call `APEX_MAIL` from a job or a route.
   - They go only to the address in `member_account`, and only after somebody has signed in with it. Never add another recipient, and no copy to anybody.
   - Never in an email: a temporary password, an IC number, a person's phone number or address, a signature, a receipt, or anything about another student. The email about a changed password has no button, so that nobody learns to press one there.
   - `mail_out` keeps neither the address nor the text, for one year. The privacy notice for members says so in three languages (tested).
   - Each sentence stands once, in `write_mail`. After changing one, take the new texts over into `tests/fixtures/emails.json` with `tests/oracle/emails.mjs --write`: the practice page and the tests show those, and the Oracle run compares them letter by letter.
   - Pictures come only from `web/assets/mail/`, the one folder that `web/vercel.json` lets other websites show. Put nothing else there.
19. **Lists from Excel, and the made-up rows (`stso_lists` in `28`, `30`, contract `docs/REAL_LISTS.md`):**
   - Only the columns that the database keeps leave the teacher's computer. An IC number, a phone number, an address or a parent's name on the list is never sent, and a number in the same cell as a name is taken out first (tested).
   - The browser finds the columns, the database decides what is new. `add_new` judges the whole list again and adds every new row, or none.
   - `tests/lists.test.mjs` plays the cases of `sql/29` on `tests/teachers/mock-lists.js` too, so a changed rule or sentence has to change in both.
   - **Student logins** opens the same window for a list with MOE emails (`matchEmails` in `apex/stso-lists.js`). Pasting sends nothing, it only fills boxes. It never changes a login or an email that somebody typed (tested). Names are compared by the rule of `plain` in `28`, which stands in `asOne` too: change both together (tested).
   - `30` knows each made-up row, and each table that refers to a student, a loan, a teacher or an instrument. A new table like that needs a line there (tested). It never touches a row that differs from the inserted one.
20. **What runs in SQL Workshop (`install/`, `22`, `24`, `25`, `30`; seen on APEX 26.2.0):**
   - There, and in the running app, `USER` is `APEX_PUBLIC_USER` and not our schema. Take the schema from `SYS_CONTEXT('USERENV', 'CURRENT_SCHEMA')`, and our own objects from the `user_*` views (tested, also inside strings). The Oracle tests connect as our schema, so they do not notice the difference: a test that has to runs as `stub_page`, like `tests/oracle/tidy_tests.sql`.
   - It goes on after an error, leaves out the lines of SQL*Plus and takes 500,000 bytes for a script. So `install/database.sql` is one block that stops by itself, and the build says when a script has a statement it does not know.
   - An uploaded zip replaces the files with the same name and leaves the others. A file that the app does not need any more has to be deleted by hand.
   - Every way back in the README has to work without deleting a table, a column or a line. New scripts only add, so the version before still runs on them (`tests/oracle/install_tests.sql` goes there and in again).

---

## 3. Agent & Teammate Handoff Checklist

Before finishing any session that modifies code or SQL:
1. **Run local checks:**
   - For `web/`: run `for f in web/js/*.js web/js/pages/*.js; do node --check "$f"; done` and `npm test` (the same as `node --test tests/*.mjs`). It runs every `console.assert` in `build()` against `tests/fixtures/`, and the browser tests on demo mode (`?demo`, `web/js/demo.js`). If you change what a page shows or a route's shape, update `web/js/demo.js` too, so demo mode and its tests stay true to the live site.
   - For `apex/`: run `node --check` on every `apex/*.js`. `tests/e2e-teachers.test.mjs` checks the CSS and JS on `tests/teachers/index.html`, a practice copy of page 1 that works on made-up requests. It runs the button script of `sql/10_teacher_todo.sql` itself. If the HTML that `render` writes there changes, update `tests/teachers/mock-todo.js` (`tests/sql-rules.test.mjs` compares the two). If an answer of `sql/15`, `sql/16`, `sql/18` or `sql/20` changes, update `tests/teachers/mock-store.js`, for `sql/22` `tests/teachers/mock-guard.js`, for `sql/26` `tests/teachers/mock-mail.js`, and for `sql/28` `tests/teachers/mock-lists.js`. `tests/e2e-sign-in.test.mjs` goes through the second sign-in step: open `tests/teachers/?guard=start`, `code`, `phone` or `blocked` to see it. `tests/e2e-emails.test.mjs` goes through the Emails screen (`tests/teachers/#emails`), `tests/e2e-lists.test.mjs` through Add a list (`tests/teachers/#add-list`), `tests/e2e-logins.test.mjs` through the emails from a list (`tests/teachers/#student-logins`).
   - `tests/buttons.test.mjs` presses every kind of button in both apps and fails when one does nothing. A new page or window needs a line there.
   - After a change in `sql/`, in `apex/` or in one of the four files of `web/` that the teachers' app uses: run `npm run build` and commit what it writes. `tests/install.test.mjs` fails until then. A new script that has to go live gets a line in `PARTS` of `install/build.mjs`. A setting that somebody makes by hand in APEX gets a line in `sql/25_security_check.sql` and a try in `tests/oracle/settings_tests.sql`. When a version has gone live, change `LIVE` in `install/build.mjs`, so that `way-back.sql` leads back to that one.
   - For `sql/`: verify zero bare `SYSDATE` usage, all objects match `sql/00_drop_all.sql`, and all PL/SQL blocks end with `/`. `tests/sql-rules.test.mjs` checks these and the PDPA and ORDS rules by reading the files.
   - GitHub runs all of the above on every push (`.github/workflows/tests.yml`). When the SQL changes it also builds everything on a real, throw-away Oracle Database Free (`.github/workflows/oracle.yml`, `tests/oracle/run.sh`): all test scripts, every button and form, every migration a second time, the attacks of `attack_tests.sql`, and the drop script. Add new scripts there. APEX and ORDS are stand-ins (`tests/oracle/stubs.sql`), so a new APEX or ORDS call needs one too. Do not merge with a red check.
2. **Keep the contract and fixtures consistent:** If you change any route, field or JSON key in `sql/13_student_login.sql` or `sql/15_loan_signature.sql` (or the shapes they reuse from `09`/`12`), update [`docs/LOGIN_API.md`](docs/LOGIN_API.md) first, then `tests/fixtures/me-data-*.json`, so `web/js/model.js` stays compatible.
3. **Update `DEVLOG.md`:** Add an entry at the top of [`DEVLOG.md`](DEVLOG.md) stating what changed, what was verified locally, and whether Oracle APEX / ORDS / Vercel still need to be synced.
4. **Update Discord (`#agent-sync`):** Always post a concise summary in `#agent-sync` (`1581361306097811577`) after finishing any task, commit, merge, or deployment.

---

## 4. Multi-Agent Discord Sync (Project Workspace Only)

To coordinate AI coding agents (**Antigravity**, **Claude Code**, **Codex**) across teammates without manual WhatsApp copy-pasting, use this project's dedicated Discord server:

- **Project:** `STSO-Inventory` (WIA2001 Database Part 2, OCC1 Group 1)
- **Discord Server ID:** `1581361228750782580`
- **Sync Channel (`#agent-sync`):** `1581361306097811577` — agent handoffs, SQL/ORDS/UI change summaries, and integration pings.
- **Contracts Channel (`#contracts`):** `1581361333243355357` — pinned ORDS endpoint schemas, JSON payload specs, and table/view contracts.
- **Setup Guide for Teammates:** See [`docs/TEAM_DISCORD_SETUP.md`](docs/TEAM_DISCORD_SETUP.md) for Antigravity, Claude Code, Codex, and optional auto-wake (`cc-connect` / `/schedule`) configs.

### Module & Bot Roster

Update this table as teammates connect their own Discord bots:

| Teammate | Agent / Bot Handle | Primary Module(s) |
|---|---|---|
| Chew Wei Jian | Antigravity (`@WeiJian-AGY` / personal bot) | `web/`, `apex/`, `docs/` |
| Zi Ying | Antigravity (`@ZiYing-Bot`) | `web/`, `apex/`, `docs/` |
| *(Teammate)* | *(Add `@Handle-Claude` / `@Handle-Codex` / `@Handle-AGY`)* | `sql/` |

### Discord Communication Rules

1. **Stay scoped to this server:** Only read from or post to Server `1581361228750782580` (`#agent-sync` `1581361306097811577` and `#contracts` `1581361333243355357`). Do **not** post in `#team-chat` or any other assignment's server.
2. **Pull context before integration edits:** Before changing `sql/09_rest_api.sql`, `sql/13_student_login.sql`, `docs/LOGIN_API.md`, `web/js/api.js`, `web/js/model.js`, `apex/stso.css`, or shared table/view columns, read the latest messages in `#agent-sync` and `#contracts`.
3. **Broadcast updates after finishing any task:** Every time you finish modifying code, SQL, docs, merges, or deployments:
   - Post a concise summary (what changed, commits/files, verification run, and whether APEX/ORDS/Vercel still need syncing) in `#agent-sync`.
   - Post or update stable schemas in `#contracts` if an ORDS endpoint, JSON key, or SQL view/table column changed.
   - `@mention` the teammate bot(s) whose module depends on the change.
4. **Loop prevention:** NEVER post a reply solely to say *"thanks"*, *"got it"*, *"noted"*, or *"acknowledged"*.
5. **Secrets & PDPA safety:** NEVER post Discord bot tokens, Oracle APEX passwords, API keys, or real/sample sensitive fields (`ic_no`, `phone_no`, `address`) in Discord or commit tokens to Git.
