# Development & Progress Log (`DEVLOG.md`)

Chronological log of all schema, PL/SQL, ORDS REST API, Oracle APEX, and website changes in `STSO-Inventory`.

**Teammates and AI agents:** Please read [`AGENTS.md`](AGENTS.md) before editing code, and add a new entry at the **top** of this log whenever you make changes.

---

## Entry Template

```markdown
### YYYY-MM-DD HH:MM MYT — <Short Title>
- **Author / Agent:** <Your Name> (+ <AI tool if used>)
- **Commit / Status:** `<commit hash or branch>`
- **Deployment Sync:** Git [x/ ] · Oracle SQL 00–07 [x/ ] · ORDS 09 [x/ ] · APEX CSS [x/ ] · Vercel `web/` [x/ ]
- **Files Changed:** `path/to/file1`, `path/to/file2`
- **Summary & Rationale:**
  - What changed and why.
- **Verification:**
  - Commands/tests run and results.
```

---

## Current Deployment & Sync Status

| Component | Source in Repo | Live Target | Sync Status (Latest Local) |
|---|---|---|---|
| **Oracle Schema, Triggers, Views & Tests** | `sql/01`–`sql/07`, `sql/10_committee_tests.sql` | `oracleapex.com` SQL Workshop (`stso-inventory`) | All 40 core and 15 committee tests passed on 2026-12-14. All eight original table checksums matched. |
| **ORDS REST API (stso.api)** | `sql/09`, `12`, `13`, `15` | `https://oracleapex.com/ords/stso-inventory/api/` | Installed again with `fa443b7` on 2026-12-29, with the new `me/withdraw`. `summary` gives no store value and no fees any more. Legacy endpoints remain installed until `24`. |
| **Teachers' APEX theme** | `apex/`, `web/assets/fonts/archivo.woff2` | App `166554` | 18 files uploaded with `a6ebe87` in one zip on 2026-12-31 (PR #23), also `stso.min.css`. All 18 matched the repo. |
| **Teachers' To do list** | `sql/10_teacher_todo.sql`, `docs/TEACHERS_GUIDE.md` | App `166554` page 1 | Installed with `fa443b7`. The four lists, the stock report and **All Records** opened, in Light and in Dark. |
| **Student website** | `web/` | `https://stso-inventory.vercel.app` | All 61 public files matched `4b7480f` (PR #21) on 2026-12-30. On 2026-12-29 no member had a login yet, so no student had signed in. |
| **Signed loans, printed slip, label scanner, stock check** | `sql/15`, `sql/16`, `apex/stso-scan.js`, `apex/stso-slip.js`, `apex/stso-sign.js`, `apex/stso-records.js`, `docs/SCANNER.md` | APEX App `166554` and `web/` | Installed with `208b8b6`, and again with `fa443b7`. Camera and signature capture still need a real-device check. |
| **Club loans, and sections that stay at school** | `sql/18`, `sql/19`, `apex/stso-clubs.js`, `docs/CLUB_LOANS.md` | APEX App `166554` and `web/` | Installed with `fa443b7` (PR #8). The window opens. No club loan was made yet. |
| **Instrument record** | `sql/20`, `sql/21`, `apex/stso-assets.js`, `apex/stso-files.js`, `docs/INSTRUMENT_RECORD.md` | APEX App `166554` | Installed with `fa443b7` (PR #9). The window opens with every instrument. Nothing was printed or saved yet. |
| **Second sign-in step for teachers, activity log** | `sql/22`, `sql/23`, `apex/stso-guard.js`, `apex/stso-qr.js`, `docs/TEACHER_SIGN_IN.md` | APEX App `166554`, all pages | Not installed yet (PR #11). The app has its files, but `22` was not run, so **Teachers' sign-in** and **Activity** say that it is missing. #19, which corrects `22`, is merged. Needs a start code for every teacher at the same moment. |
| **Emails to students** | `sql/26`, `sql/27`, `apex/stso-mail.js`, `web/assets/mail/`, `docs/EMAILS.md` | APEX App `166554` page 1, and APEX's own mail function | Installed with `fa443b7` (PR #12), and switched off. Off until a teacher switches it on, after a test to a school mailbox. |
| **Withdrawing, who else asked, not collected** | `sql/10`, `13`, `15`, `22`, `26`, six files of `apex/`, `web/` | ORDS `stso.api`, APEX App `166554` page 1 and `web/` | Installed with `fa443b7` (PR #13), except its part in `22`. Not used with a real request yet. |
| **Real students and instruments, made-up ones out** | `sql/28`–`sql/30`, `apex/stso-lists.js`, `docs/REAL_LISTS.md` | APEX App `166554` page 1, and SQL Workshop by hand | `28` and **Add a list** installed with `fa443b7` (PR #14), not used yet. `30` was not run. It changes nothing until its first switch says TRUE. |
| **MOE emails for the logins, from a list** | `apex/stso-lists.js`, `apex/stso-teachers.js`, `docs/REAL_LISTS.md` | APEX App `166554` page 1 | Installed with `fa443b7` (PR #15), not used yet. Needs no SQL. |
| **Closing the first website's routes, security check** | `sql/24`, `sql/25` | ORDS `stso.api` | Not run yet. `24` when the first students have signed in, `25` at any time. |
| **One file, one zip, and a way back** | `install/`, made by `npm run build` | SQL Workshop and App `166554`, by hand | Used on 2026-12-29 for `fa443b7` (PR #16), for #8 to #15 together. The way back was not needed. |
| **Automated tests** | `tests/`, `.github/workflows/` | GitHub Actions on every push and pull request | 457 tests (both websites in a real browser, the student site on demo data, the teachers' CSS/JS on a practice copy of page 1, every kind of button in both apps, the second sign-in step, every email, lists from Excel, MOE emails from a list, the files for going live, the printed slip and labels, the browser rules, password and SQL rule checks). When the SQL changes, every script and test also runs on a real Oracle Database Free, with stand-ins for APEX and ORDS, and over 130 attacks are tried on it. CodeQL scans the code. |
| **Official STSO website** | `website/` | Not published | Five pages, a privacy notice and the credits, in three languages, tested locally on 2026-12-25. The committee still has to check the `?draft` list, a teacher the privacy notice and Support us, and the school has to agree to the photos. |
| **Privacy notice for members** | `web/js/pages/privacy.js` | `https://stso-inventory.vercel.app/#/privacy` | Live since 2026-12-29 (PR #10, changed again in PR #11, #12, #13 and #14). A teacher read it first. |
| **STSO Brand Toolkit & Assets** | `docs/BRAND_TOOLKIT.md`, `web/assets/*` | Used in `web/` and `apex/` | Seating-plan look, Archivo font (branch `feat/production-upgrade`) |

---

## Log Entries (Newest First)

### 2026-12-31 00:32 MYT — The teachers' app has the two display corrections: #23
- **Author / Agent:** MantouOP (+ Claude Code)
- **Commit / Status:** `install/app-files.zip` of `a6ebe87` is in app 166554. The database stays on `fa443b7`, the student website on `4b7480f` (nothing in `web/` changed since). This entry: branch `docs/app-files-a6ebe87`, no code changed.
- **Deployment Sync:** Git [x] · Oracle SQL / ORDS: nothing run · APEX files [x] · Vercel `web/`: nothing new
- **Files Changed:** `DEVLOG.md`, `README.md`
- **Summary & Rationale:**
  - #23 and #19 were merged on 2026-12-30. Only step 3 of the README was done again, after a new backup of the app.
  - The part of #19 in `22_teacher_sign_in.sql` goes in with step 4. In `28_real_lists.sql` only one word differs, so step 2 was not run again.
- **Verification:**
  - All checks on GitHub passed for `a6ebe87`. The 18 live files are the same as in the zip.
  - Signed in, reading only: a refresh keeps the **Emails** window open, it is no longer too wide (also at 390 px), **Back** works in **Emails** and **Student logins**, and the four lists open.
  - **Not tried:** a real phone, and the other windows.
- **Way back:** App Builder > Utilities > Manage Backups > the backup of 2026-12-31 > **Restore Application**.

### 2026-12-30 20:45 MYT — Fix APEX `<base>` hash URL bug and Emails 16 px list overflow
- **Author / Agent:** Zi Ying (+ Antigravity)
- **Commit / Status:** branch `fix/apex-display-bugs` on top of `main` (`a722da2`), PR #23. Merged and live: see the top entry.
- **Deployment Sync:** Git [x] · Oracle SQL / ORDS: `sql/25_security_check.sql` updated by build (no schema/package change) · APEX `install/app-files.zip` [x] · Vercel `web/`: nothing new
- **Files Changed:** `apex/stso-teachers.js`, `apex/stso.css`, `install/app-files.zip`, `sql/25_security_check.sql`, `tests/e2e-emails.test.mjs`, `AGENTS.md`, `DEVLOG.md`
- **Summary & Rationale:**
  - **APEX `<base>` URL fix:** Oracle APEX sets `<base href="/ords/">`, so relative `history.pushState(..., '', '#emails')` / `replaceState(..., '', '#club-loans')` rewrote the address to `/ords/#emails`, causing a refresh to leave the app. Added `pageUrl(hash = '') => location.pathname + location.search + hash` and used it for all screen and Student logins `pushState`/`replaceState` calls in `apex/stso-teachers.js`.
  - **Emails 16 px overflow fix:** Added `margin: 0;` to `.stso-signin-list`, `.stso-steps`, and `.stso-codes` in `apex/stso.css` so APEX Universal Theme's default `ul`/`ol` left margin (`16px`) no longer pushes `width: 100%` lists 16 px past the container.
  - **Install bundle & roster:** Rebuilt `install/app-files.zip` and `sql/25_security_check.sql` via `node install/build.mjs`, and added Zi Ying (`@ZiYing-Bot`) to the Module & Bot Roster in `AGENTS.md`.
- **Verification:**
  - `node --check` passed on every `apex/*.js`.
  - `node --test tests/*.mjs`: all 160 offline tests passed (`install.test.mjs`, `security.test.mjs`, `sql-rules.test.mjs` all green). Added a browser regression test in `tests/e2e-emails.test.mjs` covering `<base href="/ords/">` + Universal Theme `ul, ol { margin: 0 0 8px 16px; }` for GitHub Actions CI.

### 2026-12-30 16:58 MYT — The sign-in themes are live: #21
- **Author / Agent:** MantouOP (+ Claude Code)
- **Commit / Status:** `4b7480f` on `main` is live on the student website. The database and the teachers' app stay on `fa443b7`. This entry: branch `docs/release-4b7480f`, no code changed.
- **Deployment Sync:** Git [x] · Oracle SQL / ORDS: nothing new · APEX files: nothing new · Vercel `web/` [x]
- **Files Changed:** `DEVLOG.md`
- **Summary & Rationale:**
  - #21 was reviewed, merged and deployed. Of what is live, only the student website changed.
  - One fix went into #21 before the merge (`6cfd03a`). In Light, the focus ring of the crest link and of the **Display** button could hardly be seen on the red and green floors (about 1.4:1). It now has the floor's own text colour, at least 11:1. The test of the sign-in themes checks the ring with the Tab key.
- **Verification:**
  - All five checks on GitHub passed for `6cfd03a`, with the browser tests. `main` has the same files.
  - **Website:** all 61 files are the same as in `web/`. On the live sign-in page the three themes, the focus ring and the remembered choice work in Light and in Dark, on a computer and at phone size, without an error.
  - **Not tried:** a student's sign-in on the live website.
- **Way back:** in Vercel, **Instant Rollback** to the deployment of 29 December. Nothing else has to go back.

### 2026-12-30 14:35 MYT — Student sign-in colour theme options (Gold, Velvet, Emerald)
- **Author / Agent:** Zi Ying (+ Antigravity)
- **Commit / Status:** branch `feat/login-colour-themes` on top of `main` (`29fb28a`), PR #21 opened against `main`. Merged and live the same day: see the entry above.
- **Deployment Sync:** Git [x] · Oracle SQL / ORDS: nothing new · APEX files: nothing new · Vercel `web/` [x]
- **Files Changed:** `web/css/tokens.css`, `web/css/base.css`, `web/css/components.css`, `web/css/pages.css`, `web/js/shell.js`, `tests/e2e-demo.test.mjs`, `DEVLOG.md`
- **Summary & Rationale:**
  - Added a **Sign-in theme** picker (**Gold**, **Velvet**, **Emerald**) inside the **Display** menu on the student sign-in gate (`body.gate`), alongside Light / Dark / Auto.
  - Gold remains the default, and all signed-in pages stay on default STSO gold (`body:not(.gate)` hides the sign-in theme picker and keeps the standard palette).
  - Updated `--gold` button/control foreground rules to use `var(--on-gold)` and set `color: var(--ink)` on `.display-panel` so all three palettes maintain high contrast in both Light and Dark mode.
  - Choice is saved in `localStorage` (`stso-login-theme`) and synced across tabs; `web/stso-theme.js` and `install/` are untouched.
- **Verification:**
  - `node --check` passed on every `web/js/*.js` and `web/js/pages/*.js`.
  - `node --test tests/*.mjs`: 160/160 offline tests passed, 0 failed (`install.test.mjs`, `security.test.mjs`, `sql-rules.test.mjs`, service worker & website checks all green). Full Playwright E2E and `axe-core` WCAG 2.2 AA suite (including Velvet & Emerald in Light and Dark themes) verified on GitHub Actions CI.

### 2026-12-29 — Release fa443b7 is live: #8 to #16
- **Author / Agent:** MantouOP (+ Claude Code)
- **Commit / Status:** `fa443b7` on `main` is live. This entry: branch `docs/release-fa443b7`, no code changed.
- **Deployment Sync:** Git [x] · Oracle `install/database.sql` [x], `22`, `24`, `25` and `30` [ ] · ORDS [x] · APEX `install/app-files.zip` [x] · Vercel `web/` [x]
- **Files Changed:** `README.md`, `DEVLOG.md`
- **Summary & Rationale:**
  - Steps 1, 2, 3 and 5 of *Putting the new version live* are done. Before that, a teacher read the conditions for club loans and the privacy notice.
  - **Not done, because something is still missing:** 4 (second sign-in step: #19 first, then a start code for every teacher), 6 (emails: two tests), 7 (the school's own lists), 8 (old routes: when the first students have signed in).
- **Verification:**
  - **Copy:** a backup inside APEX, the app as a file, and the seven tables. The number of lines in each file was the same as in the database.
  - **Database:** both statements `processed`, no error, after 18.5 seconds. All ten parts are named, nothing is reported as invalid, and emails are off. The public counts were the same before and after.
  - **Teachers' app:** 23 files, 18 of them new. Looked at, signed in, in Light and in Dark: the four lists, **All Records** and the stock report. Store value and fees collected are the same as before. Loan slips, club loans, instrument record, add a list, student logins and emails open. No loan, login or payment was changed.
  - **Website:** all 61 files are the same as in `web/`. The first page and the privacy notice open without an error on a computer and at phone size. `me/data` and `me/withdraw` answer 401 without a sign-in.
  - 154 offline tests passed before the website went out. 32 browser tests were skipped on that computer, because Playwright is not installed there.
  - **Not tried:** a student's sign-in (no member has a login yet), a club loan, a list, an email, the camera, and the way back.
- **Good to know:** after about six pages in a short time, oracleapex.com answered *This site is experiencing technical difficulty* (403). Ten minutes later it was open again. A script that was already started had run to its end meanwhile: look at its results before running it again.
- **Small things to fix, no data is touched:**
  - While a window such as **Emails** is open, the address is `/ords/#emails` and not the one of the app, because APEX sets a base address and `pushState('#…')` follows it. Refreshing the page then would leave the app. Seen in the address and in the code, not tried. `208b8b6` had it too.
  - **Emails** is 16 px too wide and gets a scroll bar at the bottom (`.stso-signin-list`).
  - APEX's developer toolbar showed *JavaScript Errors* once. Opening the same windows again did not bring it back, so the cause is not known.

### 2026-12-28 — Old lines of the activity log go after two years, inside APEX too
- **Author / Agent:** Chew Wei Jian (+ Claude Code)
- **Commit / Status:** branch `fix/activity-clean-up`, PR #19. Merged on 2026-12-30. Its part in `22` is not in the database yet.
- **Deployment Sync:** Git [x] · Oracle [ ], with `22` in step 4 · APEX and Vercel: nothing new
- **Files Changed:** `sql/22_teacher_sign_in.sql`, `sql/28_real_lists.sql`, `install/database.sql` (built), `tests/oracle/tidy_tests.sql` (new), `tests/oracle/run.sh`, `tests/oracle/setup.sql`, `tests/sql-rules.test.mjs`, `AGENTS.md`, `docs/TEACHER_SIGN_IN.md`, `DEVLOG.md`
- **Summary & Rationale:**
  - The privacy notice says that a line of the activity log is deleted after two years. Inside APEX that would never have happened: `stso_log.tidy` in `22` named our schema with `USER`, and there `USER` is `APEX_PUBLIC_USER`. Oracle refused (ORA-00942), and the clean-up kept quiet. It takes the current schema now. No line was kept too long, because `22` is not live yet.
  - A clean-up that fails says so under **Activity > Errors**, and `25` counts it. The teacher still gets in.
  - `28` had the same word where it compiles what it changed. That fits the two views that stayed invalid in the trial on a real APEX. `install/database.sql` compiles everything at its end anyway, so it only matters when `28` is run alone.
- **Why no test saw it:** the Oracle tests connected only as our schema, where `USER` is right. `tidy_tests.sql` connects as another user, as APEX does. A new rule looks for `USER` in every script, also inside strings.
- **Verification:**
  - With the old word the new Oracle test fails with the ORA-00942 of the real APEX, and with the new one it passes. The rule names both places in the old scripts.
  - Every Oracle test on GitHub, and 452 browser and offline tests, one of them new. 457 with `main` of 30 December, which brought five new ones.
  - **Not tried:** that a line really goes. Oracle goes by the day it wrote the line, and lets go of none before 365 days.
- **For Mantou:** step 4 of *Putting the new version live* runs the corrected `22`, once this is in `main`. Step 2 ran on 29 December without this and does not have to run again: in `install/database.sql` only that one word of `28` is different, and the file compiled everything at its end.

### 2026-12-28 — Going live is one file, one zip and one list, and every step has a way back
- **Author / Agent:** Chew Wei Jian (+ Claude Code)
- **Commit / Status:** branch `feat/simple-install`, draft PR #16, on top of #15. Not merged, not deployed.
- **Deployment Sync:** Git [x] (branch only) · Oracle, APEX and Vercel: nothing new. It is another way to bring in what #8 to #15 have.
- **Files Changed:** `install/`, `tests/install.test.mjs`, `tests/oracle/install_tests.sql`, `settings_tests.sql` and `wrong_list_tests.sql` are new. `sql/25_security_check.sql`, one comment in `sql/30`, `tests/oracle/`, `package.json`, `.gitattributes`, `.github/workflows/oracle.yml`, `README.md`, `AGENTS.md`, `DEVLOG.md`, `docs/TEACHER_SIGN_IN.md`, `docs/EMAILS.md`, `docs/REAL_LISTS.md`
- **Summary & Rationale:**
  - **One file for the database.** `install/database.sql` has the ten scripts of step 2. It stops at the first error and names the script, its line and what Oracle says. SQL Workshop itself goes on after an error, so a mistake in the middle was easy to miss.
  - **One zip for the app.** `install/app-files.zip` has all 18 files, also `stso.min.css`. APEX unpacks it. Nothing is uploaded one by one or saved in the editor any more.
  - **One list for the rest.** `25_security_check.sql` now compares the settings of the README with the live app: the authorization scheme, the times, the files (missing, or another version), the pages, the accounts of the workspace, the routes. Its last lines are the list to work through. One setting no script can read, the lock after wrong passwords in the workspace: `25` only reminds of it.
  - **A way back for every step**, in the README. `install/way-back.sql` brings the packages and routes of `208b8b6` back. New tables and columns stay. A wrong list of students or instruments can go out again, and nothing that was there before goes with it.
  - `sql/`, `apex/` and `web/` stay the source. `npm run build` makes the three files, and a test fails when one of them is out of date.
- **Verification:**
  - **On a real APEX 26.2.0 with ORDS** that GitHub started for a few hours and threw away ([log](https://github.com/MantouOP/STSO-Inventory/actions/runs/52261816091)): a script clicked through steps 1 to 4, 7 and 8 and their ways back in a browser, on a small copy of the app with made-up people. The file takes 6 seconds, the zip 8. The backup is back in 8 seconds, the exported file in 4, `way-back.sql` takes 3. Then a teacher worked in the version before, and after going in again nobody needed a new start code. `25` named the scheme, the session times and the files that were not right, and called them right after they were.
  - **That trial found what the stand-ins could not:** two views stayed invalid after the scripts, so the file compiles everything at its end now. `USER` is `APEX_PUBLIC_USER` in SQL Workshop. It takes no second script with the same name, and **Unload Data** leaves the receipts out without saying so.
  - **Go-live rehearsal ([log](https://github.com/MantouOP/STSO-Inventory/actions/runs/52270850025)):** a database that was used like the live one went in, back, in again, was used with emails and a club loan, went back, in, got the school's own lists, closed the old routes, went back and in once more. Each time every table was compared: nothing lost. After each way back all 50 packages and routes were letter for letter those of `208b8b6`. At the end the database is the same as a new installation.
  - The trial and the rehearsal ran before #15 came in. #15 has no SQL, and its four files of the app go in with the zip like the others.
  - **On every push with new SQL:** 33 checks that make one setting wrong at a time, 16 on the one file, its errors and the way back, 12 on a wrong list. They run the statements out of the documents.
  - **The website's way back**, in a browser on a PC with a stand-in for the database: `208b8b6` shows at once at the same address, also without a signal, and the student stays signed in.
  - 451 browser and offline tests, 11 of them new.
  - **Not tried:** the live database and the live app with their own settings and limits, **Add a list**, **Paste emails from a list** and the emails to students inside a real APEX (only on the stand-ins), real emails, and Vercel's rollback button.
- **For Mantou:** follow *Putting the new version live* in [README.md](README.md#putting-the-new-version-live). It has 8 steps now. The four files that #15 names are in the zip. Step 4 ends with the list of what is left.

### 2026-12-28 — The MOE emails for the logins come from a list, too
- **Author / Agent:** Chew Wei Jian (+ Claude Code)
- **Commit / Status:** branch `feat/logins-from-list`, draft PR #15, on top of #14. Not merged, not deployed.
- **Deployment Sync:** Git [x] (branch only) · Oracle: nothing new · APEX files [ ] · Vercel `web/`: nothing new
- **Files Changed:** `apex/stso-lists.js`, `stso-teachers.js`, `stso-guard.js`, `stso.css`, `tests/e2e-logins.test.mjs` (new), `tests/lists.test.mjs`, `tests/e2e-lists.test.mjs`, `tests/buttons.test.mjs`, `docs/TEACHERS_GUIDE.md`, `docs/REAL_LISTS.md`, `docs/LOGIN_PLAN.md`, `README.md`, `AGENTS.md`, `DEVLOG.md`
- **Summary & Rationale:**
  - Every student needs a login with an MOE email, and teachers had to type about 160 of them. **Student logins** has a new button, **Paste emails from a list**. It opens the window of **Add a list** for a list with names, classes and MOE emails out of Excel or Word, of one class or of all.
  - Before anything is filled in, the teacher sees how many emails can be used, which names are not in the app or are in another class, which lines are not clear (two emails for one student, one email for two), which emails are not from MOE, and who has a login already.
  - Nothing is sent when a list is pasted: the emails only go into the boxes. An email that somebody typed and a student with a login are never changed. **Create logins for all filled rows** and everything after it are as they were, and `login_create` checks every email again. No new job, no new SQL.
  - Names and classes are compared by the rule of `plain` in `sql/28`, so that whoever came in with **Add a list** is found again. A test keeps the two the same.
- **Verification:**
  - 440 browser and offline tests, 22 of them new: column heads in three languages, a parent's email and a password beside the MOE email, merged cells, a table for each class out of Word, a list of one class, 1,500 lines, a better list after a wrong one, Esc and the Back button, 360 to 1280 px, light and dark, Bigger Text, and an axe scan.
  - The whole way in an installed Firefox 162, at 1280 px in light and at 390 px in dark, with a real Ctrl + V.
  - An older test, the empty list for Excel, failed twice on a busy computer: it looked for words that the button shows for 4 seconds only, after reading the file. It looks for both together now.
  - Not tried: the live app, and a list of the school itself.
- **For Mantou:** four files of `apex/` changed: `stso-lists.js`, `stso-teachers.js`, `stso-guard.js` and `stso.css`. Upload them to App 166554, and save `stso.css` once in the editor. No new file, no SQL, and the File URLs stay as they are. If #14 is not installed yet, step 3 of *Putting the new version live* takes them along.

### 2026-12-28 — The school's own lists come in, the made-up people go
- **Author / Agent:** Chew Wei Jian (+ Claude Code)
- **Commit / Status:** branch `feat/real-lists`, draft PR #14, on top of #13. Not merged, not deployed.
- **Deployment Sync:** Git [x] (branch only) · Oracle SQL `28` and `30` [ ] · APEX files [ ] · Vercel `web/` [ ] (privacy notice)
- **Files Changed:** `sql/28_real_lists.sql`, `sql/29_real_lists_tests.sql`, `sql/30_remove_samples.sql` and `apex/stso-lists.js` are new. `sql/00`, `10`, `22`, `25`, `apex/stso-teachers.js`, `stso-scan.js`, `stso-guard.js`, `stso-files.js` = `web/js/files.js`, `stso.css`, `web/js/model.js`, `web/js/pages/login.js` and `privacy.js`, `tests/`, `docs/`, `README.md`, `AGENTS.md`, `DEVLOG.md`
- **Summary & Rationale:**
  - **Add a list** (All Records): a teacher copies the students or the instruments in Excel and pastes them. The app finds the columns, shows which lines are new, which are there already and which it cannot read, and why. Only then a button saves them, all or none. Pasting the same list again adds nobody twice.
  - Only the columns that are needed leave the computer. IC numbers, phone numbers and addresses on a list are never sent. A number in the same cell as a name is taken out first.
  - The IC number and the phone number of a student are optional now: STSO's own form asks for a name and a class. The 8-table design and its tests are as they were. The privacy notice says so in three languages.
  - **`30_remove_samples.sql`** takes the course's made-up students, teachers, loans and, if wanted, instruments out. First it only lists them. It keeps every row that was changed or that something real depends on, and all or nothing goes. The list says who has a login that somebody used, because a real person may have tried the website with it.
  - **STSO's own stock check of 2023** was the first real list to go through it, on a PC and not in the live app. It is a Word document with a table for each section. It showed what an invented list had not: titles above the heads of a table, "Saxophone" as a title without being a section, notes between the tables, a second line in a cell, and an empty price column beside another one with numbers. All of that is right now, and tested with invented lines.
  - **The school's own numbers work as codes too**, for example `V7`, `A.Sax 1` or `STSO/V/12`: on the labels, in the scanner, on the page after a scan and in the order on the student website (V2 before V10).
- **Verification:**
  - 418 browser and offline tests, 41 of them new: what Excel, Google Sheets and Word copy, column heads in three languages, merged cells, a wrong paste, the same list twice, a broken connection, another teacher who was quicker, 360 to 1280 px and an axe scan. The practice page answers with the words of `sql/28` (tested).
  - The 16 tests of the screen also in an installed Firefox.
  - Every script and every test on a real Oracle in GitHub Actions, on the sample data and on the production-size data. `30` runs there in every way: as a list, with an error in the middle, after a run that was cut off, only the people, the instruments too, and once more.
  - The steps for going live again, on a throw-away Oracle that started as `208b8b6` and had been used ([log](https://github.com/MantouOP/STSO-Inventory/actions/runs/52191998097)): the live website and app kept working after every script, nothing was lost, a real teacher and a real student with a loan stayed when the made-up ones went, the lists came in, and the result is the same as a new installation.
  - Not tried: the live database, the live app, and a list of the school's students.
- **For Mantou:** step 2 of *Putting the new version live* has `28` at the end, and step 7 is new: [docs/REAL_LISTS.md](docs/REAL_LISTS.md#putting-it-live). *Check* and *Close the old routes* are steps 8 and 9 now. One more file for App 166554: `stso-lists.js`, not in the File URLs. On the APEX form of Members, switch **Value Required** off for the IC number and the phone number.

### 2026-12-28 — No empty page after the label sheets in Firefox
- **Author / Agent:** Chew Wei Jian (+ Claude Code)
- **Commit / Status:** branch `feat/request-care`, draft PR #13. Not merged, not deployed.
- **Deployment Sync:** Git [x] (branch only) · Oracle and APEX: nothing new · Vercel `web/` [ ]
- **Files Changed:** `web/css/print.css`, `tests/e2e-demo.test.mjs`, `DEVLOG.md`
- **Summary & Rationale:** printed from Firefox, the A4 sheets of labels came with an empty page at the end. Firefox starts a new page where the kind of page changes, and only the labels had a kind of their own. Now the whole page has it.
- **Verification:** 2 sheets give 2 pages and 1 sheet gives 1, in an installed Firefox and in Chromium. The teachers' login slips have a similar rule and were right already. The tests run in Chromium, which never had the fault, so they check the rule itself.
- **For Mantou:** nothing extra. It goes live with step 5 of *Putting the new version live*.

### 2026-12-28 — The keyboard keeps its place on the student website
- **Author / Agent:** Chew Wei Jian (+ Claude Code)
- **Commit / Status:** branch `feat/request-care`, draft PR #13. Not merged, not deployed.
- **Deployment Sync:** Git [x] (branch only) · Oracle and APEX: nothing new · Vercel `web/` [ ]
- **Files Changed:** `web/js/main.js`, `tests/e2e-demo.test.mjs`, `tests/labels.test.mjs`, `DEVLOG.md`
- **Summary & Rationale:** the website draws a page again when fresh data arrives. Whoever used the keyboard was then thrown back to the top, because only controls with an `id` got the keyboard back. Now every button and link does. **Earlier requests** and **Pay with DuitNow** stay open when they were open. On **Case labels**, typing 50, Tab, 30 gave a label of 50 x 100 mm, because the new number was added to the old one. Now it gives 50 x 30.
- **How it was found:** two browser tests failed now and then. They looked like a slow computer, but both were right.
- **Verification:** of 345 buttons, links and fields on 13 pages, 336 lost the keyboard before and none does now. 377 browser and offline tests, one of them new and one stricter. Both fail with the old code. The same steps also work in an installed Firefox.
- **For Mantou:** nothing extra. It goes live with step 5 of *Putting the new version live*.

### 2026-12-28 — The steps for going live start from the release that is live, and were rehearsed
- **Author / Agent:** Chew Wei Jian (+ Claude Code)
- **Commit / Status:** branch `feat/request-care`, draft PR #13. Not merged, not deployed.
- **Deployment Sync:** Git [x] (branch only) · Oracle, APEX and Vercel: nothing new
- **Files Changed:** `README.md`, `AGENTS.md`, `DEVLOG.md`, `docs/EMAILS.md`, `docs/LOGIN_API.md`, `docs/LOGIN_PLAN.md`
- **Summary & Rationale:** `main` with release `208b8b6` is merged into PRs #8 to #13. *Putting the new version live* in `README.md` now starts from that release and has 8 steps. No code and no SQL changed. The test fixes for January and for the hours before 8 in the morning were only in this branch. Now they are in #8 and #12 too, so the checks of every PR pass on those days.
- **Verification:**
  - **Go-live rehearsal ([log](https://github.com/MantouOP/STSO-Inventory/actions/runs/52150537927)):** a throw-away Oracle got the first version, then the six scripts of 27 December, then logins, signed requests, receipts, a damage report and an open stock check. After each script of step 2, the routes that the live website uses and the lists of the live teachers' app answered. After step 2 the live app still approved, handed over, took back and recorded payments. No row and no value was lost. A login slip from before worked afterwards, and whoever was signed in stayed signed in. Step 8 closed the old routes.
  - **Same result as a new installation:** tables, rules, packages, views and routes of the upgraded database are the same as those of a new one.
  - **SQL tests:** `14` and `17` expect the sample data and nothing else, so they ran on the new database. The others ran on the upgraded one. All passed.
  - **Browser and offline tests:** 376. On the first run on a computer three failed: one because of Windows line endings in the working copy, two because of the keyboard faults in the entry above.
  - **At night:** GitHub ran the database tests at a quarter past two in the morning, and they passed ([log](https://github.com/MantouOP/STSO-Inventory/actions/runs/52151005339)). The entry of 26 December could not say that yet.
  - **Not tried:** the real APEX, ORDS, live database and Vercel.
- **For Mantou:** follow the 8 steps of *Putting the new version live* once, after #13 is merged. They cover #8 to #13 together.

### 2026-12-28 — Club loans on top of the release that is live
- **Author / Agent:** Chew Wei Jian (+ Claude Code)
- **Commit / Status:** branch `feat/club-loans`, draft PR #8, with `main` (`2735542`) merged in. Not merged, not deployed.
- **Deployment Sync:** Git [x] (branch only) · Oracle, APEX and Vercel: nothing new
- **Files Changed:** `README.md`, `AGENTS.md`, `DEVLOG.md`, `tests/clubs.test.mjs`, `tests/e2e-teachers.test.mjs`, `tests/oracle/shapes.mjs`
- **Summary & Rationale:** release `208b8b6` went live on 27 December, so the steps in `README.md` now start from it: three scripts again, one new script, five files for App 166554, and the website. Three tests that would fail on certain days, such as every day in January, got the fix that was only in #13. The app was right on those days. No code and no SQL changed.
- **Verification:** all browser and offline tests on the merged branch.

### 2026-12-27 MYT — Inventory release 208b8b6

- Codex merged #4 (dffe9c3), #6 (a5e3459) and #7 (208b8b6) into main in order. The resulting tree matched ce4b717. GitHub marked #4 merged and closed #6 and #7 without merge badges.
- The 61 JavaScript syntax checks and all 220 local tests passed without skips. The [web workflow](https://github.com/MantouOP/STSO-Inventory/actions/runs/51628914309) and [Oracle workflow](https://github.com/MantouOP/STSO-Inventory/actions/runs/51628914425) passed on the merged commit. Oracle Free used a disposable schema with APEX and ORDS stand-ins.
- Live SQL Workshop ran 02, 10_teacher_todo, 12, 13, 15 and 16 only. All 31 statements succeeded. Counts and SHA-256 digests matched on all 11 pre-existing tables, including receipt content. Ten tables were added. No STSO objects were invalid. The built-in login benchmark measured 0.22 seconds.
- App 166554 received five JavaScript files, stso.css and archivo.woff2. APEX regenerated stso.min.css. The student login list, loan archive and payment panel loaded. No account was issued and no live loan, receipt or payment was changed.
- Vercel production serves the reviewed student site. The browser displayed the expected rejection for a synthetic unregistered login. A separate command-line request to me/data received a firewall page. SQL Workshop confirmed the package returned 401 for a missing session. A successful student login still requires a teacher-issued account.
- The separate public orchestra site remains unpublished. Review legacy routes after the transition period.

### 2026-12-26 — Tests that also pass in January, and a rehearsal of the go-live
- **Author / Agent:** Chew Wei Jian (+ Claude Code)
- **Commit / Status:** branch `feat/request-care`, draft PR #13. Not merged, not deployed.
- **Deployment Sync:** Git [x] (branch only) · Oracle, APEX and Vercel: nothing new
- **Files Changed:** `README.md`, `tests/clubs.test.mjs`, `tests/e2e-teachers.test.mjs`, `tests/oracle/mail_tests.sql`, `tests/oracle/shapes.mjs`
- **Summary & Rationale:** four tests failed on certain days: in January, on the 1st of a month, on 28 February 2027, and between midnight and 8 in the morning. The app was right each time, so only the tests changed. `README.md` has the current numbers of SQL tests.
- **Verification:**
  - **Other dates:** with the clock of GitHub's computer moved, all scripts, SQL tests and browser tests ran on days in 2027 and 2028. The small tests ran on 68 dates up to 1 March 2028. The fix for the hours before 8 has not been run at such an hour again.
  - **Go-live rehearsal ([log](https://github.com/MantouOP/STSO-Inventory/actions/runs/51928917080)):** a throw-away Oracle started as the version that is live (`7ac11a3`) and got the scripts in the order of `README.md`. The routes of the live website answered after every script of step 2 and after `22`, the ten tables checked kept every row, and `24` closed the old routes. The run is marked red because of the rehearsal's own checks: it expected one receipt first in a list, and did not count a request that it had sent itself.
  - **Real size:** with 193 instruments, 160 members and 160 loans, every answer took at most 0.2 seconds. The teachers' list was ready after 1.3 seconds on a phone slowed down four times. The student site was not tried at that size.
  - **Not tried:** the real APEX, ORDS and live database.

### 2026-12-25 — Withdraw a request, see who else wants it, and free what nobody collects
- **Author / Agent:** Chew Wei Jian (+ Claude Code)
- **Commit / Status:** branch `feat/request-care` on `feat/emails` (PR #12), draft PR #13. Not merged, not deployed.
- **Deployment Sync:** Git [x] (branch only) · Oracle changed `10`, `13`, `15`, `22`, `26` [ ] · APEX changed `stso-teachers.js`, `stso-guard.js`, `stso-records.js`, `stso-mail.js`, `stso-slip.js` and `stso.css` [ ] · Vercel `web/` [ ]
- **Files Changed:** `sql/10`, `13`, `15`, `22`, `26` and their tests `14`, `17`, `27`, `apex/stso-teachers.js`, `stso-guard.js`, `stso-records.js`, `stso-mail.js`, `stso.css`, `apex/stso-slip.js` = `web/js/slip.js`, `web/js/api.js`, `model.js`, `pieces.js`, `demo.js`, `demo-data.js`, `pages/borrow.js`, `status.js`, `instruments.js`, `instrument.js`, `committee.js`, `privacy.js`, `web/css/pages.css`, `components.css`, `print.css`, `tests/requests.test.mjs` (new), `tests/**`, `README.md`, `AGENTS.md`, `docs/*`
- **Summary & Rationale:**
  - **Withdraw a request:** a student who picked the wrong instrument was stuck until a teacher answered, because only one request at a time may wait. **My Request** now has **Withdraw this request**, as long as no teacher has answered it. It asks once, the request goes with its signatures, and the student can send another one at once. Five a day at most. If a teacher was quicker, the page says so and shows the answer.
  - **Two students, one instrument:** each request on the teachers' list names who else asked for the same instrument, who asked first, and when. The teacher decides. Students see how many others asked, before they pick and while they wait, but never who.
  - **Not collected:** an approved instrument that nobody came for was blocked for everybody. Under **Hand Over**, **Not collected** frees it at once. The request ends as *Not collected* everywhere (My Request, the committee's register, the slip), nothing has to be paid, and the student gets an email, the tenth one. If one of two instruments was collected, only the other one comes off. From the 14th day on, the card says how long an instrument has been waiting.
  - **An instrument that broke after the approval** can no longer be handed over. The app says that it stays here, and what to do.
  - **When a student withdraws while a teacher has the list open**, the teacher's button says that the request is not there any more, and the list refreshes itself.
  - **The committee's lists on a phone:** a second line, such as the class, a date or a signature, stood under the label. Now it stands beside it, with the rest.
  - **The slip of a request that is over** no longer asks the student to sign it.
  - **All ten emails keep their colours** in mail programs that take part of the design out. In a sample sent through Gmail, the white numbers of the steps had lost their black circles. That sample went from a private mailbox, not from APEX.
  - **The website after a change:** an answer from the database that was asked for before the change is thrown away and asked for again. It could show the old state for a moment.
  - **The privacy notice** says in all three languages that the log keeps withdrawn requests, that other members see how many asked, and that a withdrawn request is deleted with its signatures.
- **Verification:**
  - **Browser and offline tests:** 376 passed. New ones withdraw in every way (alone, a teacher who was quicker, no internet, an answer that got lost, the same request in two tabs, the sixth on one day), look at both new lists in the teachers' app, on a phone and in dark too, and check every number that students see.
  - **Oracle Database Free 23ai, in GitHub Actions ([log](https://github.com/MantouOP/STSO-Inventory/actions/runs/51787411510)):** all scripts, also on a database that still has the version before this one. 46 tests for the student sign-in and withdrawing, 34 for signatures, 53 for the emails, all passed, and so did every button, form, email and attack. What the demo and the practice page answer has the same shape as the real answers.
  - **Firefox:** in the one installed on a computer, every kind of button of both apps was pressed, and a request sent, signed and withdrawn.
  - **Not tried:** the live database and the live app. Nothing is deployed.
- **For Mantou:** no new script and no new file. The order in `README.md` > *Putting the new version live* stays as it is, only take the files from this branch. If one of `10`, `13`, `15`, `22` or `26` already ran anywhere, run all five again in that order: the tables get what they miss, and nothing is lost.
- **For a teacher:** read the tenth email (*Not collected*) and the three changed sentences of the privacy notice.

### 2026-12-25 — Emails to students: request received, approved, almost due, late
- **Author / Agent:** Chew Wei Jian (+ Claude Code)
- **Commit / Status:** branch `feat/emails` on `feat/security` (PR #11), draft PR #12. Not merged, not deployed.
- **Deployment Sync:** Git [x] (branch only) · Oracle **new** `26`, changed `10`, `13`, `15`, `22`, `25` [ ] · APEX **new** `stso-mail.js`, changed `stso-teachers.js`, `stso-guard.js` and `stso.css` [ ] · Vercel `web/` [ ] (the pictures of the emails, and one rule in `vercel.json`)
- **Files Changed:** `sql/26` and `sql/27` (new), `sql/00`, `10`, `13`, `15`, `22`, `25`, `apex/stso-mail.js` (new), `apex/stso-teachers.js`, `stso-guard.js`, `stso.css`, `web/assets/mail/*` (new), `web/vercel.json`, `web/js/api.js`, `demo.js`, `pages/borrow.js`, `home.js`, `status.js`, `privacy.js`, `web/css/pages.css`, `committee.css`, `tests/**`, `docs/EMAILS.md` (new), `docs/LOGIN_API.md`, `TEACHERS_GUIDE.md`, `BRAND_TOOLKIT.md`, `research/README.md`, `README.md`, `AGENTS.md`
- **Summary & Rationale:**
  - **Nine emails:** request received, approved (with the fee and what to do next), not approved, receipt not accepted, goes back soon (a week and a day before, counted to a school day), late (four times at most), returned, first password, new password. They look like STSO: the case label of the instrument on top, short sentences, one button to My Request. They work in light and dark, on a phone, and with pictures blocked.
  - **Nothing goes out until a teacher switches it on.** **All Records > Emails** shows each email as it arrives, sends a test, and lists what went out and why something did not.
  - **An email never stops a loan.** The database keeps an outbox and sends from there, after the loan is saved: at once, with the next use of either app, and every hour. It tries five times and never sends the same thing twice.
  - **They go only to the address a student has signed in with.** No password, IC number, phone number or address of a person is ever in one. The outbox keeps neither the address nor the text, and forgets a line after a year.
  - **The website** says that the answer comes by email, and where to, as long as emails are on (`me.emails`). The privacy notice covers emails in all three languages.
  - **`web/vercel.json`, the one rule that got looser:** other websites may show the pictures in `/assets/mail/`, and nothing else. Mail programs in a browser are other websites, and without this the crest stays empty. The folder has only the crest and three seating plans.
  - **My Request on a small phone:** the four steps no longer touch each other.
  - **In a low laptop window** (1366 × 625), the settings of **Case labels** stayed in place while the page scrolled, so **Save pictures**, **PDF** and **Excel list** only showed at the very end. They now scroll with the page. On **Instruments**, the lines under the stage were cut off in the same way, and now stay in sight.
  - **Teachers' guide:** new parts about Student logins and Emails.
- **Verification:**
  - **Browser and offline tests:** 350 passed. New ones read every email at 320 px in light and dark, compare its plain text with its design, go through the Emails screen (choose, test, switch on, find, try again), and check that only the pictures of the emails can be shown elsewhere.
  - **Oracle Database Free 23ai, in GitHub Actions ([log](https://github.com/MantouOP/STSO-Inventory/actions/runs/51752673281)):** all earlier tests, 48 new ones for the emails, and 111 that follow an email from the student's click to the mail server: refused addresses, a hosting that does not answer, a school mailbox that does not exist. All nine emails are the same letter by letter as those in the practice page. APEX and the mail server are stand-ins there.
  - **Safari and Firefox:** the browser tests ran once in the engines of both, on GitHub. In Safari's, which every iPhone uses, everything passes that the test tool can do there. It can't make a PDF, pretend to have a camera, or switch the internet off. In the Firefox installed on a computer, every kind of button of both apps was pressed as well.
  - **Speed:** on a slow phone with a slow connection (1.6 Mbit/s), the sign-in page is ready after 2.3 seconds and the official website after 1 second.
  - **Not tried:** a real email. Whether oracleapex.com sends it, and whether MOE mailboxes let it in, shows only the test in the step *Emails* of `README.md`.
- **For Mantou:** after everything of *Putting the new version live*, follow `docs/EMAILS.md` > *Putting it live*: run `26`, upload `stso-mail.js` (out of the File URLs), send a test to yourself, then one to a mailbox ending in `@moe-dl.edu.my`. Switch emails on only when both arrived.
- **For a teacher:** read the nine emails in the practice page or in the app before they are switched on. The reason you type when you turn something down stands in the email.

### 2026-12-25 — A second sign-in step for teachers, a log of who did what, and stronger sign-ins
- **Author / Agent:** Chew Wei Jian (+ Claude Code)
- **Commit / Status:** branch `feat/security` on `feat/official-site-support` (PR #10), draft PR #11. Not merged, not deployed.
- **Deployment Sync:** Git [x] (branch only) · Oracle **new** `22`, `24`, `25`, changed `09`, `10`, `12`, `13`, `15`, `16`, `18`, `20` [ ] · APEX **new** `stso-guard.js` and `stso-qr.js`, changed `stso-teachers.js` and `stso.css`, and an authorization scheme [ ] · Vercel `web/` [ ] · Vercel `website/` [ ] (`vercel.json`)
- **Files Changed:** `sql/00`, `09`, `10`, `12`–`16`, `18`, `20`, `22`–`25` (new), `apex/stso-guard.js` (new), `apex/stso-qr.js` (new) = `web/js/qr.js`, `apex/stso-teachers.js`, `apex/stso.css`, `web/js/idle.js` (new), `web/js/api.js`, `shell.js`, `demo.js`, `model.js`, `pages/home.js`, `pages/login.js`, `pages/privacy.js`, `web/sw.js`, both `vercel.json`, `.github/**`, `SECURITY.md` (new), `tests/**`, `README.md`, `AGENTS.md`, `docs/*`
- **Summary & Rationale:**
  - **Teachers type a code after their password**, from an app on their phone or from a printed page of 20 codes. A teacher can let the app remember a computer for 30 days. Without the code no list shows, no button works, and the database refuses every change from the app. A colleague who lost everything gets a new start code from another teacher.
  - **Activity**, a new screen: every sign-in, every action and every changed record, with the name and the time, kept for two years. Nobody can edit it. Unexpected errors have a list of their own, and the apps now show a number instead of what the database said.
  - **Teachers' sign-in**, a new screen: who has a second step, new start codes, remembered computers, and turning an account off.
  - **Students** see at the next sign-in when somebody typed wrong passwords for their login. The menu shows the last sign-in and how many devices are signed in, and can sign all of them out. A shared computer signs out after 30 minutes without use. A login has at most 10 sessions.
  - **`13` measures the database** and picks the number of password rounds by itself. Nobody has to run a benchmark any more.
  - **The website's routes:** the same answer and the same wait for an email without a login, at most as many tries as a person needs, plain text only, and prices only where the agreement needs them. The total worth and the fees are for the committee.
  - **Browser rules** (`vercel.json`): both websites run only their own files, and the students' one talks only to its own database address.
  - **`24` closes the routes of the first website** once students use the new one. **`25` checks the whole installation** and names what still has to be done, also settings that only an account owner can change.
  - **Documents:** the README has one list for putting everything live and a part about keeping it safe. `LOGIN_PLAN`, `AGENTS`, the research page and the smaller guides describe what is really built.
- **Verification:**
  - **Browser and offline tests:** 327 passed. New ones go through the second step in every way (first time, code, phone app, printed page, waiting, blocked), read both new screens in both themes, on a phone and with Bigger Text, and check the browser rules in a real browser.
  - **Oracle Database Free 23ai, in GitHub Actions ([log](https://github.com/MantouOP/STSO-Inventory/actions/runs/51746630881)):** core 40, committee 19, login 43, signature and stock check 33, club loans 19, instrument record 18, second step 82, all passed, also with the big data of `11`. 269 checks press every teacher button and send every website form, 79 do the same for the second step, and 133 try to get in. APEX and ORDS are stand-ins there.
  - **Not tried:** the window inside live APEX, a real phone with a code app, and how long a password hash takes on oracleapex.com (`13` prints it).
- **For Mantou:** the order is in `README.md` > *Putting the new version live*. Do `22`, the start codes and the authorization scheme in one go, at a moment when no teacher is working. Then make the settings under *Keeping it safe*: some are in APEX, some on GitHub, where only you as the owner can change them.
- **For a teacher:** read the part about signing in at the top of `docs/TEACHERS_GUIDE.md` before the day it goes live, and keep the printed page of codes where only you can open it.

### 2026-12-25 — Official website: Support us, a full footer, privacy notices and credits
- **Author / Agent:** Chew Wei Jian (+ Claude Code)
- **Commit / Status:** branch `feat/official-site-support` on `feat/instrument-record` (PR #9), draft PR #10. Not merged, not deployed.
- **Deployment Sync:** Git [x] (branch only) · Oracle — (no SQL changed) · APEX `stso-teachers.js` and `stso.css` [ ] · Vercel `web/` [ ] · Vercel `website/` [ ] (new project, not created yet)
- **Files Changed:** `website/support.html`, `privacy.html` and `credits.html` (new, with their CSS and JS), every other page of `website/` (menu and footer), `website/js/words.js`, `content.js`, `site.js`, `stage.js`, `web/js/pages/privacy.js` (new), `web/js/main.js`, `shell.js`, `signform.js`, `pages/login.js`, `web/css/base.css`, `pages.css`, `web/sw.js`, `apex/stso-teachers.js`, `apex/stso.css`, `tests/**`, `README.md`, `AGENTS.md`
- **Summary & Rationale:**
  - **Support us**, a new page of the official website, for people who want to sponsor or donate. Three switches show what support pays for: instruments fill the empty chairs, scores make the orchestra play, competition trips bring an audience. With all three on, the hall lights up.
  - Below it, a visitor says how they want to help (an advertisement, money, an instrument, something else) and gets the first message written for them, to send on Instagram or Facebook, or to call the school office. The site sends nothing, takes no payments and never shows a bank account: a teacher arranges that. Sponsors can be thanked by name once they agree (`sponsors` in `content.js`).
  - **The footer** of every page now has the address, all pages, contacts, the link for members, who built it, the copyright line and links to the privacy notice and the credits.
  - **Two privacy notices.** The official website's says that it keeps nothing but the chosen language. The loan website's (`#/privacy`, readable without signing in, English, Malay and Chinese) says what is kept about a member, why, who sees it, where, how long, and how to ask for a change. Links: the footer, the sign-in page and the place where a loan is signed.
  - **Credits** for the team on both websites and in the teachers' app. The Credits page also names the other four of the WIA2001 group, who agreed to it.
- **Verification:**
  - **Browser and offline tests:** 290 passed. New ones cover the three switches and their sound, the message for each way to help, copying, the sponsors' list, the footer and its year, both notices, and that the notices match the code: how long a sign-in lasts, what happens to a receipt that is turned down, and that the official website stores and sends nothing else. Every page is checked at 7 sizes in 3 languages.
  - The new pages were also looked at in a real Firefox 162.
  - One older test of the borrowing form could fail on a busy computer, because it measured the signature while the page was being drawn again. It now measures in one go.
  - **Not tried:** a real phone. Nothing is deployed.
- **For Mantou:** nothing to run in Oracle. Upload `stso-teachers.js` and `stso.css` again with PR #9's files, and deploy `web/`. Your full name is on the Credits page, in both footers and in the teachers' app: say so if you want it changed or removed.
- **For a teacher, before anything is published:** read both privacy notices (are the details, the reasons and the times right?) and the four ways to help on Support us (does the school give an official receipt, and who answers the messages?).

### 2026-12-25 — Instrument record: every instrument and the total worth, for the files of the school and the club
- **Author / Agent:** Chew Wei Jian (+ Claude Code)
- **Commit / Status:** branch `feat/instrument-record` on `feat/club-loans` (PR #8), draft PR #9. Not merged, not deployed.
- **Deployment Sync:** Git [x] (branch only) · Oracle **new** `20`, changed `10` [ ] · APEX **new** `stso-assets.js` and `stso-files.js`, changed `stso-teachers.js`, `stso-slip.js` and `stso.css` [ ] · Vercel `web/` [ ] (`slip.js` and `files.js` changed, students see no difference)
- **Files Changed:** `sql/00`, `sql/10`, `sql/20` and `sql/21` (new), `apex/stso-assets.js` (new), `apex/stso-files.js` (new) = `web/js/files.js`, `apex/stso-teachers.js`, `apex/stso-slip.js` = `web/js/slip.js`, `apex/stso.css`, `tests/**`, `docs/INSTRUMENT_RECORD.md` (new), `docs/TEACHERS_GUIDE.md`, `README.md`, `AGENTS.md`
- **Summary & Rationale:**
  - **Instrument record**, a new screen in the teachers' app (All Records, or the stock report), shows what STSO owns and what it is worth, by section.
  - **The full record** prints on STSO's letterhead: the totals with room for three signatures, then every instrument with its code, make, serial number, condition and price, in Malay and English.
  - **The school's form** is Lampiran 19 of its co-curriculum file, filled in: what there is and how many, without prices.
  - **The Excel file** has the same lists with real numbers and sums, so the totals follow when somebody changes a price. It is made in the browser and sent nowhere.
  - Teachers can note who paid (STSO, PIBG, the school, the government, a gift) and the year, for many instruments at once. It is not needed: the record works without it. The two values live in a table of their own, so the 8-table design is unchanged.
  - It is STSO's own record and not the government's asset register (KEW.PA). The screen says when to ask the school's asset officer.
- **Verification:**
  - **Browser and offline tests:** 252 passed. New ones check the sums, both papers, the Excel file, noting who paid, both themes, a phone and Bigger Text. Both papers were also printed in a real Firefox 162 (7 pages and 1 page), and the file was opened in a real Excel.
  - **Oracle Database Free 23ai, in GitHub Actions ([log](https://github.com/MantouOP/STSO-Inventory/actions/runs/51671951932)):** core 40, committee 15, login 39, signature and stock check 33, club loans 19, instrument record 18, all passed. 269 checks press every teacher button and send every website form. APEX and ORDS are stand-ins there.
  - **Not tried:** the screen inside live APEX, paper from a real printer.
- **For Mantou:** after `18`, run `20` (and `21` on a test schema only). Run `10` again. Upload `stso-assets.js` and `stso-files.js` too, and keep both out of the File URLs. The whole order is in `README.md`.
- **For a teacher:** check the prices before the first record is signed. They came with the data of the course project (`sql/11`), and nobody has compared them with STSO's receipts yet.

### 2026-12-25 — The big instruments stay at school, and other clubs can borrow
- **Author / Agent:** Chew Wei Jian (+ Claude Code)
- **Commit / Status:** branch `feat/club-loans` on `main` (`208b8b6`), draft PR #8. Not merged, not deployed. Mantou merged PRs #4, #6 and #7 into `main` earlier that day.
- **Deployment Sync:** Git [x] (branch only) · Oracle **new** `18`, changed `10`, `13`, `16` [ ] · APEX **new** `stso-clubs.js`, changed `stso-teachers.js`, `stso-scan.js`, `stso-slip.js` and `stso.css` [ ] · Vercel `web/` [ ]
- **Files Changed:** `sql/00`, `sql/10`, `sql/13`, `sql/16`, `sql/18` and `sql/19` (new), `apex/stso-clubs.js` (new), `apex/stso-teachers.js`, `apex/stso-scan.js`, `apex/stso-slip.js` = `web/js/slip.js`, `apex/stso.css`, `web/js/model.js`, `api.js`, `demo.js`, `demo-data.js`, `seating.js`, `stagebox.js`, `pages/*`, `web/css/*`, `tests/**`, `.github/workflows/tests.yml`, `README.md`, `AGENTS.md`, `docs/*`
- **Summary & Rationale:**
  - **Percussion, double basses and tubas stay at school.** Students still see them on the website, but cannot ask for them, and the database refuses such a request. Teachers change the list in the app, not in the code.
  - **Club loans**, a new screen in the teachers' app, records what another club takes, for example a bass drum for the brass band's concert: which instruments, who collects them, what for and until when. The teacher signs, and the other club signs on the same screen or on the printed slip. The slip is on STSO's letterhead, with the conditions on the back in Malay and English.
  - Instruments come back together or one by one, on that screen or with the scanner. Damage goes to Repairs by itself. The date can be moved. A signed slip cannot be changed or deleted.
  - Everything that counts instruments knows about clubs: the website, the dashboard, the To do list, the scanner and the stock check. The committee sees which club has something. Other students only see that it is on loan.
  - Clubs pay no fee, and no phone number is kept. The 8-table design is unchanged.
  - **Fixed: a slip could print every page twice.** Pressing its button twice while the file was still loading opened two windows, and both went to the printer. Now only the last one stays, only the pages made ready last are printed, and the file is loaded before somebody asks for it.
  - **Fixed: in Firefox the page said "No print window opened here" after every print,** because Firefox sends `afterprint` while its print window is still open.
- **Verification:**
  - **Browser and offline tests:** 241 passed. New ones lend, take back, move a date and choose the sections, and check both themes, a phone and Bigger Text. The slip was also opened and printed in a real Firefox 162.
  - **Oracle Database Free 23ai, in GitHub Actions ([log](https://github.com/MantouOP/STSO-Inventory/actions/runs/51638469143)):** core 40, committee 15, login 39, signature and stock check 33, club loans 19, all passed, also with the big data of `11`. 251 checks press every teacher button and send every website form. APEX and ORDS are stand-ins there.
  - **Not tried:** the screen inside live APEX, paper from a real printer.
- **For Mantou:** after `16`, run `18` (and `19` on a test schema only). Run `10`, `13` and `16` again if you ran them before this change. Upload `stso-clubs.js` too, and keep it out of the File URLs. The whole order is in `README.md`.
- **For a teacher:** read the conditions of a club loan (`C1` in `sql/18`) before the first slip is signed. Until then they can still be changed.

### 2026-12-25 — Teachers sign when they approve, and the payment receipt is part of the slip
- **Author / Agent:** Chew Wei Jian (+ Claude Code)
- **Commit / Status:** branch `feat/sign-and-scan`, draft PR #7. Not merged, not deployed.
- **Deployment Sync:** Git [x] (branch only) · Oracle `12`, `15` [ ] (changed; `12` is live in its older version, `15` was never live) · APEX **new** `stso-sign.js` and `stso-records.js`, changed `stso-teachers.js`, `stso-slip.js` and `stso.css` [ ] · Vercel `web/` [ ]
- **Files Changed:** `sql/00`, `sql/12`, `sql/15`, `sql/17`, `web/js/slip.js` = `apex/stso-slip.js`, `apex/stso-sign.js` (a copy of `web/js/sign.js`), `apex/stso-records.js`, `apex/stso-teachers.js`, `apex/stso.css`, `web/js/agreement.js`, `web/js/demo.js`, `web/js/pages/status.js`, `tests/**`, `README.md`, `AGENTS.md`, `docs/*`
- **Summary & Rationale:**
  - **Approve opens a window to sign in.** The teacher draws their signature, uses the one they drew a moment ago, or types their name. It fills the teacher's box on the slip and is kept permanently like the others (`loan_agreement_teacher`, job `sign_approve`). Students see who approved and when. They never get the drawing, so nobody can copy it. Without `15` the old question "Approve request …?" comes back.
  - **The payment is on the slip.** Paid in cash: the amount and the date. Paid by DuitNow: also the receipt on a page of its own behind the agreement, with the date it arrived and who checked it. Only a verified receipt is shown. That picture is kept permanently, a rejected one is still deleted.
  - **Loan slips**, a new screen under **More** in the teachers' app: type a name, a request number or an instrument and open the slip of any loan, also of one that ended years ago.
  - The agreement says that a teacher signs too. New words, so a new version: `2027-4`. Nobody had signed the one before.
  - `12`: receipts can also be checked under an account that is not on the Teachers list. The name chosen at the top of the To do list counts, as for every other job.
- **Verification:**
  - **Browser and offline tests:** 220 passed. The slip prints to three pages with a receipt and to two without.
  - **Oracle Database Free 23ai, in GitHub Actions ([log](https://github.com/MantouOP/STSO-Inventory/actions/runs/51623096019)):** core 40, committee 15, login 39, signature and stock check 33, all passed, also with the big data of `11`. 198 checks press every teacher button and send every website form, also with a receipt picture that is too long for a normal text field. APEX and ORDS are stand-ins there.
  - **Not tried:** signing with a finger inside live APEX, paper from a real printer.
- **For Mantou:** run `12` again, then `13`, `15`, `16`. Upload `stso-sign.js`, `stso-records.js` and `stso-slip.js` too (only upload them, only `stso-teachers.js` is in the File URLs). The order is in `README.md`.

### 2026-12-24 — Signed slips are kept for good
- **Author / Agent:** Chew Wei Jian (+ Claude Code)
- **Commit / Status:** branch `feat/sign-and-scan`, draft PR #7. Not merged, not deployed.
- **Deployment Sync:** Git [x] (branch only) · Oracle `15` [ ] (changed, nothing of it was live) · APEX **new** `stso-slip.js` [ ] · Vercel `web/` [ ]
- **Files Changed:** `sql/15`, `sql/17`, `web/js/agreement.js`, `web/js/signform.js`, `web/js/slip.js` = `apex/stso-slip.js`, `web/js/demo.js`, `tests/**`, `AGENTS.md`, `docs/LOGIN_API.md`
- **Summary & Rationale:**
  - The drawings of the signatures were deleted 90 days after a loan. The orchestra wants them as a permanent record, so that is gone.
  - Nobody can change or delete a signed slip any more, not even by hand in SQL Workshop (error `-20403`). Only a request that is withdrawn while it waits takes its slip with it.
  - The agreement and the borrowing form now say that the signed slip is kept permanently. New words, so a new version: `2027-3`. Nobody had signed the one before.
- **Verification:** `tests/sign`, `slip`, `sql-rules` and the browser tests pass. On Oracle: a slip of four years ago is still complete, and every change or deletion is refused (S07, S08).

### 2026-12-24 — A proper loan slip and agreement, a parent's signature, label printing, and every button checked
- **Author / Agent:** Chew Wei Jian (+ Claude Code)
- **Commit / Status:** branch `feat/sign-and-scan`, draft PR #7. Not merged, not deployed.
- **Deployment Sync:** Git [x] (branch only) · Oracle `10`, `13`, `15`, `16` [ ] (`15` changed since the entry below, nothing of it was live) · ORDS **new** `me/parent-signature`, made by `15` [ ] · APEX `stso.css`, `stso-teachers.js`, `stso-scan.js` and **new** `stso-slip.js` [ ] · Vercel `web/` [ ]
- **Files Changed:** `web/js/slip.js` = `apex/stso-slip.js`, `web/js/signform.js` (new), `web/js/promise.js` → `web/js/agreement.js`, `web/js/labels.js`, `ui.js`, `demo.js`, `pieces.js`, `pages/*.js`, `web/css/*`, `apex/stso-teachers.js`, `apex/stso-scan.js`, `apex/stso.css`, `sql/00`, `sql/10`, `sql/13`, `sql/15`, `sql/17`, `tests/**`, `.github/workflows/*`, `README.md`, `AGENTS.md`, `docs/LOGIN_API.md`, `docs/TEACHERS_GUIDE.md`
- **Summary & Rationale:**
  - **The slip** is now an official paper: STSO's letterhead with the crest and the office number, the request number, the borrower, the instruments with serial number, condition and price, the return date, the fee, places for the student, the parent or guardian and the teacher to sign, and a table to fill in when the instrument comes back. The agreement is on the back in Malay and English. Always two A4 pages, one sheet on both sides. Students open it from **My Request**, teachers from every card and from the scanner. The stock check report has the same letterhead.
  - **The loan agreement** has 13 numbered clauses instead of a few lines: ownership, use, care, reporting and repairs, loss and damage, rental fee, return, early return, late return, personal data, electronic signature, parent or guardian, law and language. What the student pays is limited to the price on the slip. It keeps every rule of the paper form (Borang Peminjaman Instrumen). The other clauses are proposals.
  - **A parent or guardian signs too** when the student is under 18: on the same screen, later in **My Request**, or on the printed slip. Students who are 18 say so. The teachers' cards show who has signed and what is still missing. Nothing is blocked: the teacher decides at the hand-over.
  - **Labels print.** **Print its label** on an instrument opened the labels page and nothing more. It now shows that label with its size, ready to print, save as a picture or save as PDF. On the labels page there was no print button for a roll of stickers at all. The small thermal printer still prints only from its own phone app.
  - **Buttons that did nothing.** In the teachers' app, Approve, Reject, Handed over and Record return stayed dead for 2.5 seconds after Cancel. The guard against double-clicks now lasts 0.6 seconds. In the scanner, **Try the camera again** gave no sign of trying, and neither did **Refresh** in the committee area and **Refresh list** in Student logins. If a browser opens no print window, both apps say so. The browser's Back button closes a slip or a label that is open, instead of leaving it on top of another page.
  - **The practice page really works.** `tests/teachers/` was a picture of the To do list: Mark paid and the others changed nothing there. It now runs the button script of `sql/10` on made-up requests, so a request moves from Approve to Hand over to Return, and **Start again** puts everything back.
- **Verification:**
  - **Browser and offline tests:** 210 passed. New: `tests/buttons.test.mjs` presses every kind of button in both apps (183 presses) and fails when one does nothing a person could notice. `tests/slip.test.mjs` prints the slip to PDF: always two pages, readable, also with very long names.
  - **Oracle Database Free 23ai, in GitHub Actions ([log](https://github.com/MantouOP/STSO-Inventory/actions/runs/51520162278)):** core 40, committee 15, login 39, signature and stock check 31, all passed, also with the big data of `11`. 171 checks that press every teacher button and send every website form passed, and the demo answers with the same fields as the real database. The first run found that `15` did not compile: SQL cannot call a function that only the package body knows. `tests/sql-rules.test.mjs` now finds that without an Oracle. APEX and ORDS are stand-ins there, so the real ones are **not** covered.
  - **Not tried:** paper from a real printer, a real phone's camera inside live APEX, a printed label from the thermal printer.
- **Before students use it:** a teacher has to approve the words of the agreement (`web/js/agreement.js`, the same in `sql/15`) and the rule that a parent signs before the instrument leaves. It was written with care, but not by a lawyer. Once somebody has signed, the words may only change under a new version.
- **For Mantou:** nothing extra to run if you follow **Deploying the student login** in `README.md`: `10`, `13`, `15`, `16` on Oracle, then upload `stso.css`, `stso-teachers.js`, `stso-scan.js` and `stso-slip.js` to App 166554 (the last two are only uploaded, not added to the File URLs), then `web/`.

### 2026-12-24 — Students sign for what they borrow. Teachers scan a case label. The SQL now runs on a real Oracle in GitHub
- **Author / Agent:** Chew Wei Jian (+ Claude Code)
- **Commit / Status:** branch `feat/sign-and-scan`, stacked on PR #6 (`feat/production-upgrade`). Not merged, not deployed.
- **Deployment Sync:** Git [x] (branch only) · Oracle **new** `15`, `16`, and `10` + `13` again [ ] · ORDS `me/request` (replaced) and `me/signature` (new), both made by `15` [ ] · APEX `stso.css`, `stso-teachers.js` and **new** `stso-scan.js` [ ] · Vercel `web/` [ ]
- **Files Changed:** `sql/15_loan_signature.sql`, `sql/16_store_checks.sql`, `sql/17_sign_and_store_tests.sql` (new), `sql/00`, `sql/10`, `sql/13`, `sql/14`, `web/js/promise.js`, `web/js/sign.js` (new), `web/js/pages/borrow.js`, `web/js/pages/status.js`, `web/js/demo.js`, `apex/stso-scan.js` (new), `apex/stso-teachers.js`, `apex/stso.css`, `tests/oracle/**`, `.github/workflows/oracle.yml` (new), `tests/**`, `README.md`, `AGENTS.md`, `docs/LOGIN_API.md`, `docs/SCANNER.md` (new), `docs/TEACHERS_GUIDE.md`
- **Summary & Rationale:**
  - **Students sign.** Borrowing has a third step, **Sign**: the instruments with their prices, the return date and the fee, the promise from the paper form (in plain English, or in Malay as printed), a box to sign in with a finger, and a tick to agree. Who can't draw types their full name. The student sees what they signed under **My Request**. The teacher sees the signature on the card and can print the slip. A change after signing is marked.
  - **What is kept:** the shape of the drawing, never how fast or hard it was drawn. It stays with the loan, like the words, the date, the instruments and the prices (first it was deleted 90 days after the loan, see the entry above).
  - **Scan a label.** Teachers point their phone at the QR code on a case (or type `violin 9`) and hand the instrument over, take it back, report damage, or record a repair and its cost. **Stock check** counts the store: every scan is a tick, and several teachers can count together. Without a signal the ticks wait on the phone. At the end there is a list of what was not found, by section, to print. The QR reader is our own code, and the camera's picture never leaves the phone.
  - **Outside the graded design.** `15` and `16` only add tables, like `12` and `13`. The 8-table design still builds and passes its tests without them, and the apps then work as before.
  - **The SQL is tested for real.** Until now the tests only read the SQL files. `tests/oracle/run.sh` builds everything in a throw-away Oracle Database Free, runs all test scripts, presses every teacher button and sends every website form, installs every migration a second time (nothing may be lost), drops everything (nothing may stay behind), and does it again with the big data of `11`. It takes about 3 minutes and runs by itself when `sql/` changes. It found one real fault before anybody could hit it: `16` did not compile, because SQL cannot call a private function of a package.
  - **Sample data written like the real thing.** The real answers write dates as `2026-12-24`. The samples used `2026-12-24T00:00:00Z`. Now a check compares every field of the sample data with the real database's answer.
  - **My Request** no longer says "No requests yet" while it is still fetching the request that was just sent.
- **Verification:**
  - **Oracle Database Free 23ai, in GitHub Actions:** core 40, committee 15, login 39, signature and stock check 28, all passed, also with the big data. 143 more checks for the buttons and forms passed. APEX and ORDS are simple stand-ins there, so the real ones are **not** covered.
  - **Browser and offline tests:** 187 passed (64 official website, 39 student site, 20 teachers' app, 64 offline), including axe WCAG 2.2 AA on the new screens in both themes.
  - **Not tried:** a real phone's camera inside live APEX, a printed label from the thermal printer, two real phones counting at once.
- **Before students use it:** a teacher should approve the words of the promise (`c_terms` in `sql/15`, `web/js/promise.js`). They are taken from the paper form. Most students are under 18, so the school should decide whether a parent signs too.
- **For Mantou:** follow **Deploying the student login** in `README.md`. It now includes `15` and `16`. In short: `10`, `13`, `15`, `16` on Oracle, then `stso.css`, `stso-teachers.js` and `stso-scan.js` to App 166554 (`stso-scan.js` is only uploaded, not added to the File URLs), then `web/`. If a student site without the Sign step is already in use, deploy `web/` before `15`.

### 2026-12-23 — Official website: four pages in three languages. Labels for the small label printer
- **Author / Agent:** Chew Wei Jian (+ Claude Code)
- **Commit / Status:** branch `feat/production-upgrade`, commits from `1eaaee1` on, in draft PR #6 (stacked on PR #4). Not merged, not deployed.
- **Deployment Sync:** Git [x] (branch only) · Oracle — (no SQL changed) · ORDS — · APEX — (nothing new since the entry below) · Vercel `web/` [ ] · Vercel `website/` [ ] (new project, once the committee and the school agree)
- **Files Changed:** `website/**`, `web/js/labels.js`, `qr.js`, `rules.js`, `pages/committee.js`, `pages/login.js`, new `web/js/roll.js`, `crest.js` and `files.js`, `web/css/committee.css`, `web/sw.js`, `tests/**`, `README.md`, `AGENTS.md`, `docs/BRAND_TOOLKIT.md`
- **Summary & Rationale:**
  - **Official website:** Home, Our story, Concerts and Join, in English, Chinese and Malay. Visitors conduct the orchestra and its lights fly off the stage to become a photo of the real one. The stage fills up year by year, every award since 2011 is a note they can play, the stage lights change to each concert's colours, and they can sit in any chair and hear the orchestra from there. A wrong address shows the stage with one empty chair.
  - **Before you come:** a map of the streets around the school at night, with the school lit like a stage, shows the four car parks the orchestra suggests. Each one links to directions. Next to it: when the doors open, what to wear and how to behave in the hall, all from the orchestra's own visitor guides. The map is drawn by the page from OpenStreetMap data, so nothing loads from a map company. The address and the hall's place in the school come from the school's own website. The guides say SMJK Yuk Choy by mistake. Wei Jian confirmed that the car park is the one beside SJK(C) Yuk Choy.
  - **From Instagram:** the Speranza concert (14 June 2025), eight results from three competitions in 2024 and 2025 (now 115 results, 45 of them gold), four pieces of news up to June 2026, and an invitation for new Form 1 students.
  - **The next concert** also tells search engines its date and place. A concert that isn't at the school hides the map and the car parks.
  - **Facts and photos** come from the orchestra's 2024 draft website, its public Instagram posts and articles in The Star. Facts that disagree, such as the award totals, are listed under `?draft`. This repository is public, so the players' faces in the photos are blurred, and no student is named.
  - **Founded in 2006, not 2004:** [Sin Chew Daily](https://perak.sinchew.com.my/news/20230525/perak/4703952) says so, in an article of 25 May 2023 that also calls the orchestra 17 years old. The school's own magazines, scanned by former students, fill in the rest. The Sixth Form Symphonic Band before it was set up in July 2003 (2004 magazine, page 178). The 2006 magazine is the first with younger students on its committee, and has a contest for a T-shirt and badge in April (page 209). The 2009 one is the first to say Symphony Orchestra (page 197). Slides of a committee meeting in March 2011 set the goal of a full orchestra by 2020. The home and story pages now say this in all three languages, and so does the information for search engines (`founded` in `content.js`).
  - **No more broken words:** on some screens a long heading was cut in two ("Speranz-a" in Malay) or ran into its neighbour. The page test now looks for both, also on a small laptop. The teachers' accessibility scan waits for the last frame, so it no longer fails by chance on a busy computer.
  - **Small label printer:** the committee has a small thermal printer that prints from its own phone app. **Case labels** now makes pictures for it (203 dots per inch, pure black and white, up to 48 mm wide), a PDF and an Excel list. A4 sticker sheets still work.
  - **Labels say STSO first:** a black plate with the crest and STSO, so cases are not mixed up with other orchestras' at competitions. **Only STSO** makes labels for stands and boxes.
  - **School office number** (05-254 5457, from the school's own website) on the labels, on the page a stranger sees after scanning one, and at the foot of the official website.
  - **On phones:** the stage fills the screen when the address bar shrinks (a black strip used to show), and the page asks an iPhone to play the music even when it is set to silent. Only visitors who press play hear anything.
  - **iPhones that save their battery** draw every page at 30 frames a second. The home page took that for a slow phone and drew the stage at half its sharpness for nothing. Now it goes back to sharp when fewer pixels don't help, and the opening and the stage at rest are always sharp, also on slow phones.
  - **Fixed:** the failing check on PR #6. After a choice on the labels form, the keyboard's place was lost.
- **Needs someone from the orchestra:** the `?draft` list on the official website, the school's yes to the photos, and a reader for the Chinese and Malay. The printer's model and roll size are not known, so print **one** label and scan it before printing the rest. `LABEL_SITE` must be the final address by then.
- **Verification:** 148 tests passed (64 open every page of the official website from 320 to 1600 px wide and in each language, 7 check its facts and words, 32 student site, 10 teachers' app, 35 offline), including axe WCAG 2.2 AA. The website was also opened in Firefox 162, at desktop and phone size. The links to the four car parks were opened in Google Maps. On a computer with a graphics card, the home and story pages scroll at 53 to 60 frames a second, also with the processor slowed four times to stand in for a cheap phone.
  - **Label scans, 23 December 2026:** all 312 labels with a code (12 sizes, 26 instruments) were read by zbar from the picture itself, and all 936 simulated phone photos of them (tilted, blurred, on a black case). A saved PDF gave 37 of 37 codes, and so did both A4 sizes. No label has grey, or ink within 1 mm of the edge.
  - **Not tested:** the real printer, paper, a real phone, Safari. Nobody has listened to the music: only its loudness was measured.
- **For Mantou:** nothing new to run on Oracle or APEX. The steps in the entry below still apply.

### 2026-12-23 — New look for all three apps, committee charts, case labels, installable app, official website
- **Author / Agent:** Chew Wei Jian (+ Claude Code)
- **Commit / Status:** branch `feat/production-upgrade`, stacked on PR #4 (`29638da`). Not merged, not deployed.
- **Deployment Sync:** Git [x] (branch only) · Oracle — (no SQL changed) · ORDS — · APEX `stso.css` + `stso-teachers.js` + **new** `archivo.woff2` [ ] · Vercel `web/` [ ] (after PR #4's Oracle steps) · Vercel `website/` [ ] (new project, once the committee agrees)
- **Files Changed:** `web/**` (all pages and styles; new `committee.css`, `plan.js`, `seating.js`, `stagebox.js`, `house.js`, `chart.js`, `qr.js`, `labels.js`, `app.js`, `pages/instrument.js`, `sw.js`, `manifest.webmanifest`, `vercel.json`, font and icons), `website/**` (new), `apex/stso.css`, `apex/stso-teachers.js`, `tests/**`, `.github/workflows/tests.yml`, `README.md`, `AGENTS.md`, `docs/BRAND_TOOLKIT.md`
- **Summary & Rationale:**
  - **Student site:** redesigned around the seating plan, with every instrument as a seat. Same routes, same rules, same API calls. Google Fonts is gone, so no visitor address goes to Google.
  - **Committee overview:** what needs attention now, overdue by class, how much of each section is out, requests in the last 12 months and returns due in the next 12.
  - **Case labels and `#/i/<code>`:** printable QR stickers, and a page for each instrument. Its borrowing history shows to committee members only and uses the register they already receive. The QR maker is our own code (`web/js/qr.js`), so nothing is sent to an outside service.
  - **Installable:** phones can add the site to the home screen and open it without a signal. `sw.js` keeps only the site's own files, never an API answer.
  - **Security headers** in `web/vercel.json`: scripts only from the site itself, connections only to `oracleapex.com`, no framing.
  - **Official website** in `website/`: visitors conduct the orchestra in "Ode to Joy". Past concerts are from The Star, with links. Unknown facts are left out and listed under `?draft`.
  - **Teachers' app:** same jobs and buttons. The four tasks are now tabs with large counts, and Student logins sits beside the title.
- **Not done:** photos and condition notes for each return need a new table and APEX screens. Loan remarks are shown until then.
- **Verification:** 80 tests passed (32 student site, 10 teachers' app, 12 official website, 26 offline), including axe WCAG 2.2 AA in both themes. 150 QR codes of every size used were read back correctly by a separate reader (jsQR). Label size checked at 63.5 × 38.1 mm in the browser's print layout, not on paper. Not tried on a real phone, on live APEX or with a real printer. Nobody has listened to the music: only its loudness was measured.
- **For Mantou:** after the PR #4 steps, upload `apex/stso.css`, `apex/stso-teachers.js` and `web/assets/fonts/archivo.woff2` to App 166554, then re-save `stso.css`. After deploying `web/`, check that sign-in still works (the new security headers would block a different API address).

### 2026-12-23 — Instrument search and return-date calendar reminders
- **Author / Agent:** Chew Wei Jian (+ Claude Code)
- **Commit / Status:** branch `feat/production-upgrade`, built on PR #4 (`29638da`). Not merged, not deployed.
- **Deployment Sync:** Git [ ] (local only) · Oracle — · ORDS — · APEX — · Vercel `web/` [ ] (goes out with PR #4)
- **Files Changed:** `web/js/pages/instruments.js`, `web/js/pages/status.js`, `web/js/rules.js`, `web/css/pages.css`, `tests/e2e-demo.test.mjs`, `tests/find-remind.test.mjs` (new)
- **Summary & Rationale:**
  - **Instruments** has one search box across every section (for example `free violin`), free instruments first. The full seed has 193 instruments, too many to browse section by section.
  - **My Request** has **Add return date to calendar** on approved and collected instruments. It downloads an `.ics` file with reminders 7 days and 1 day before. No server or email needed.
- **Verification:** all 53 tests passed (24 student site, 10 teachers' app, 19 offline). The calendar file was not opened on a real phone.

### 2026-12-19 02:50 MYT — Demo mode, automatic tests, calmer student site, readable teachers' app, stronger passwords
- **Author / Agent:** Chew Wei Jian (+ Claude Code)
- **Commit / Status:** branch `claude/ecstatic-turing-9kqcc9` (PR #4, not merged): `289fa35` demo mode and browser tests · `1677fe6` student site · `d462388` teachers' app · `4aee976` passwords and two database fixes · this commit (CI, SQL rule checks, docs)
- **Deployment Sync:** Git [x] · Oracle `02` re-run [ ] then `07` [ ] · Oracle `12` re-run [ ] · Oracle `13` first run with hash benchmark [ ] · `14` on a test schema [ ] · APEX `stso.css` + `stso-teachers.js` upload [ ] · Vercel `web/` [ ] (only once `13` is live and slips are handed out)
- **Files Changed:** `web/js/demo.js`, `web/js/demo-data.js`, `web/js/demo-flag.js`, `web/js/password.js` (all new), `web/js/{api,main,shell,stage,pieces}.js`, `web/js/pages/{home,status,borrow,login}.js`, `web/css/*.css`, `apex/stso.css`, `apex/stso-teachers.js`, `sql/02_triggers.sql`, `sql/12_payment_proofs.sql`, `sql/13_student_login.sql`, `sql/14_login_tests.sql`, `tests/*` (new browser, password and SQL rule tests; `tests/teachers/` copy of page 1; `tests/support/serve.mjs`), `.github/workflows/tests.yml`, `package.json`, `package-lock.json`, `.gitignore`, `README.md`, `AGENTS.md`, `docs/LOGIN_API.md`, `docs/LOGIN_PLAN.md`
- **Summary & Rationale:** Work that needs no Oracle access while the SQL teammate is away. Everything stays free (no Oracle Cloud account).
  - **Demo mode.** `?demo` runs the whole student site on made-up data kept in the browser, with sample accounts and a **Teacher's next step** button. It never turns on at `stso-inventory.vercel.app`. Use it for showing the project, testing and screenshots.
  - **Automatic tests.** `npm test` checks both sites in a real browser (text 16px or bigger, buttons 44px or taller, colours, an axe WCAG 2.2 AA scan, the full borrow → approve → collect → DuitNow receipt flow) and checks the SQL files against the `AGENTS.md` rules (MYT dates, no ORDS in tests, guarded ORDS modules, drop list, `/` after PL/SQL, no IC/phone/address returned). GitHub runs them on every push. Two timing races in the teachers' Back-button test were fixed so the check does not fail at random.
  - **Student site.** Calm by default: the curtain, spotlight and gold dust are off unless turned on under **Display → Effects**, and never with reduced motion. Home shows the student's own instruments first. My Request shows dates on the tracker, a **Save QR to Photos** button, a copyable `STSO<loan>` payment reference and a picture picker with a preview. The Borrow buttons stay on screen on phones. Gold text in light mode now passes contrast everywhere.
  - **Teachers' app.** No text under 16px, no button under 44px, the Approve button is clearly royal blue (darker on hover), **Student logins** opens full screen with **Back to Home**, and the browser Back button closes it. Errors are read out by screen readers.
  - **Passwords** (`13` is not deployed yet, so it was changed in place). Own passwords are 12–64 characters and not an easy guess (`password`, `orchestra2027`, `samtet`…, or containing the email name). Capitals and symbols are never required; the screen suggests three or four words. Temporary passwords last 7 days instead of 14. PBKDF2 uses 100 000 rounds on the DBMS_CRYPTO path. Students can sign in with just `m-1234`. The browser (`web/js/password.js`) and `sql/13` share the same rules, and a test keeps them matched.
  - **Database fix 1 (`02`).** Two teachers approving at the same moment could both pass the 2-instrument and one-loan-per-instrument checks (BR6/BR8). Approval now locks the member and the instruments first, in a fixed order.
  - **Database fix 2 (`12`).** Verifying a DuitNow receipt deleted the picture, so the teachers' archive showed blanks. Verified pictures are now kept; rejected ones are still dropped.
- **Verification:**
  - `npm test`: 51/51 locally with `CI=1` (browser tests fail instead of skipping). Teachers' tests passed 25 runs in a row and the student-site tests 6 runs in a row after the race fixes. `node --check` passes on every `web/` and `apex/` script.
  - The SQL tests were broken on purpose in a scratch copy (bare SYSDATE, an ORDS call in `07`, a missing drop, a missing `/`, `SELECT ic_no`); all five were caught.
  - **Not run on Oracle (untested):** `02`, `12`, `13`, `14`. Suggested order when someone has access: re-run `02`, then `07` (all 40 should pass); re-run `12`; for `13`, run the benchmark in its header first and lower `c_rounds_crypto` if one hash takes over about 0.5 s; then `14` on a test schema. The teachers' CSS/JS was checked only on the copy of page 1, not in live APEX.


### 2026-12-17 00:40 MYT — Research: lessons from production loan systems
- **Author / Agent:** Chew Wei Jian (+ Claude Code)
- **Commit / Status:** branch `claude/ecstatic-turing-9kqcc9` (docs only; no code changed)
- **Deployment Sync:** Git [x] · Oracle — · ORDS — · APEX — · Vercel — (nothing to deploy)
- **Files Changed:** `docs/research/README.md` (new, one-page team summary), `docs/research/LESSONS_FROM_PRODUCTION_SYSTEMS.md` (new, full report), `docs/research/notes/*.md` (new, six research notes), `README.md` (files table)
- **Summary & Rationale:**
  - Compared STSO with music-programme tools (CutTime, SOCS Music), checkout products (Cheqroom, Shelf, Booqable), open-source projects (Snipe-IT, Shelf.nu, Koha, leihs), UX and security standards (GOV.UK, WCAG 2.2, OWASP ASVS 5.0, NIST) and the Malaysian school context (DELIMa, KEW.PA-9, PDPA).
  - Main findings: the loan lifecycle is right; oracleapex.com terms forbid production use and sensitive data and it has no backups, so move to OCI Always Free before the login goes live; the UI gap is the stage effects, not the structure; raise PBKDF2 rounds, password length and temporary-password life in `sql/13` before slips are printed; teachers' app text is too small.
  - Roadmap of 29 items in Now / Next / Later. Team decisions needed are listed in `docs/research/README.md`.
- **Verification:**
  - Re-checked findings against the code: the verified-receipt image is still set to NULL on verify (`sql/12_payment_proofs.sql`), so the archive shows blanks. Some web sources were read from search summaries only (network limits); key quotes, especially Oracle's terms, should be checked before acting.

### 2026-12-15 04:46 MYT — Student login with MOE email and teacher-issued temporary passwords
- **Author / Agent:** Chew Wei Jian (+ Claude Code)
- **Commit / Status:** branch `claude/ecstatic-turing-9kqcc9` (not merged, not deployed)
- **Deployment Sync:** Git [x] · Oracle `10_teacher_todo` re-run [ ] · Oracle `13` [ ] · `14` tests on a test schema [ ] · hash benchmark [ ] · APEX JS/CSS [ ] · Vercel `web/` [ ] (only after `13` is live and slips are handed out)
- **Files Changed:** `sql/13_student_login.sql` (new), `sql/14_login_tests.sql` (new), `sql/00_drop_all.sql`, `sql/10_teacher_todo.sql` (`login_` dispatch only), `apex/stso-teachers.js`, `apex/stso.css`, `web/**` (new `web/js/pages/login.js`; `web/snapshot.json` removed), `tests/model.test.mjs` (new), `tests/receipt-status.mjs`, `tests/fixtures/*` (new), `docs/LOGIN_PLAN.md`, `docs/LOGIN_API.md` (new), `README.md`, `AGENTS.md`
- **Summary & Rationale:**
  - Every student now signs in before using the website. Accounts are MOE emails (`@moe-dl.edu.my`) only. Teachers create logins on a new **Student logins** panel on page 1, one by one or a whole class at once, and print cut-out slips with an 8-character temporary password that lasts 14 days. The first sign-in forces the student to choose their own password.
  - 5 wrong passwords lock the login for 15 minutes (60 for a second lock the same day), with an on-screen countdown. Teachers can unlock, reset or turn off a login.
  - Replaces the name + class form and the separate committee PIN. Committee members use the same login; the Committee page appears only while they hold a post.
  - Passwords use PBKDF2-HMAC-SHA256 (DBMS_CRYPTO when available, else a portable `STANDARD_HASH` HMAC with identical output). Only token hashes are stored. Sessions last 30 days with "Keep me signed in", otherwise 12 hours.
  - The website calls only `auth/*` and `me/*`. Borrow lost its "who are you" step; My Request shows the member's requests straight away. The offline saved copy was removed because every page needs a session.
  - The old routes stay installed until the cutover, so the live site keeps working.
- **Verification:**
  - Built by three parallel agents against the fixed contract `docs/LOGIN_API.md`, then cross-checked.
  - SQL, static only (no Oracle in this session):
    - no bare `SYSDATE`
    - every object dropped in `00`
    - `/` terminators and quoted JSON aliases
    - no `ic_no`/`phone_no`/`address` selects
    - PBKDF2 test vectors (including RFC 7914) recomputed with Python `hashlib`
    - 39 tests written, **not yet run**
  - Website: `node --check` on all 16 modules. 29 Playwright checks against a mocked API on iPhone 13 and desktop, covering:
    - wrong password, 423 countdown, 410 expired
    - first sign-in and choose password
    - remember vs session storage, deep links, 401/403 mid-session
    - borrow and receipt POST bodies (token only, no name/IC)
    - committee nav hidden or shown, sign out
    - no overflow at 320/390 px in both themes
  - `node --test tests/*.mjs`: 3/3 passed.
  - Teachers' panel: `node --check`, 74 Playwright checks on a mocked page 1, covering:
    - create, bulk create with bad and duplicate emails
    - reset, unlock, turn off
    - printed slips (8 per A4)
    - phone width in light and dark
- **To deploy:** follow README → "Deploying the student login". Test `13`/`14` on a test schema first, benchmark the hash, then live `10` + `13`, upload the APEX files, create logins and print slips, then deploy Vercel. Retire the old routes after a week.

### 2026-12-15 00:30 MYT — Keep verified DuitNow receipts viewable in Teacher APEX
- **Author / Agent:** Chew Wei Jian (+ Antigravity)
- **Commit / Status:** `main` (pending `12_payment_proofs.sql`, `10_teacher_todo.sql`, and APEX `166554` upload)
- **Deployment Sync:** Git [x] · Oracle SQL 10/12 [ ] · APEX CSS/JS [ ] · Vercel `web/` [x]
- **Files Changed:** `sql/12_payment_proofs.sql`, `sql/10_teacher_todo.sql`, `apex/stso-teachers.js`, `apex/stso.css`, `DEVLOG.md`
- **Summary & Rationale:**
  - Updated `proof_list` and `proof_image` in `sql/12_payment_proofs.sql` so authenticated teachers can view `Verified` DuitNow receipts in read-only mode (while `proof_verify` and `proof_reject` remain strictly locked to `Submitted`).
  - Added `data-loan` to `.todo-fee.is-paid` in `sql/10_teacher_todo.sql` so paid active loans on `Return Instrument` display a `DuitNow verified` badge + read-only `View receipt` button.
  - Added a collapsible `Verified DuitNow receipts (N)` archive inside `Record Payment` (`apex/stso-teachers.js`, `apex/stso.css`) so closed historical loans' receipts remain accessible too.
- **Verification:**
  - `node --check apex/stso-teachers.js`, `node tests/receipt-status.mjs`, `git diff --check`, and UTC+8/`SYSDATE` SQL checks passed.

### 2026-12-15 00:03 MYT — DuitNow receipt rollout verified

- Codex merged `b29c50d` with `896188c` in `161ee66` and shipped the student feedback fix in `7ac11a3`. Git, Oracle, App 166554 and Vercel are synced. No seed import or reset scripts ran.
- SQL Workshop processed 6/6 statements for the merged `10_teacher_todo.sql` and `12_payment_proofs.sql`. Both package specs and bodies were valid. The one new ORDS template handles student submissions. Signed-in page 1 uses `TODO_ACTION` for listing, viewing and deciding receipts. Verification records the fee and decision in one transaction with revision checks. Only the decision metadata remains after review.
- Nine checks using a temporary loan and a rollback covered ownership, fee, invalid and oversized input, submission, duplicate prevention, resubmission, payment rate and paid-loan protection. Counts and SHA-256 checksums matched for the eight core tables and `committee_access`. The original 55-test suite was not rerun for this release.
- Uploaded the teacher JS and CSS and regenerated minified CSS. Record Payment and Return Instrument loaded. No actual receipt or payment was submitted or reviewed in production.
- All 16 JS syntax checks, snapshot model assertions, nine student display cases and SQL object checks passed. A loopback browser fixture exercised upload, rejection, correction and paid states. It revealed stale success text on rejection. The offline regression test reproduced that issue and passed after the fix. The production alias served all 27 files with matching SHA-256 checksums.

### 2026-12-14 23:48 MYT — Move teacher receipt verification into authenticated APEX & add reference guide
- **Author / Agent:** Chew Wei Jian (+ Antigravity)
- **Commit / Status:** `main` (pending `11_prod_seed_data.sql`, `12_payment_proofs.sql`, `10_teacher_todo.sql`, APEX upload, and Vercel `web/` deploy)
- **Deployment Sync:** Git [x] · Oracle SQL 00–07 [x] · ORDS 09 [x] · ORDS 12 [ ] · APEX `10_teacher_todo.sql` [ ] · APEX CSS/JS [ ] · Vercel `web/` [ ]
- **Files Changed:** `sql/12_payment_proofs.sql`, `sql/10_teacher_todo.sql`, `apex/stso-teachers.js`, `web/js/pages/status.js`, `DEVLOG.md`
- **Summary & Rationale:**
  - Removed unauthenticated teacher routes (`payment-proofs`, `payment-proof-image`, `payment-proof-review`) from `sql/12_payment_proofs.sql`.
  - Moved teacher receipt viewing (`view-proof`), rejection (`reject-proof`), and atomic verification (`mark_paid` inserts `payment` + updates `payment_proof` to `Verified` in one transaction) into authenticated `stso_todo` (`sql/10_teacher_todo.sql`) and `apex.server.process('TODO_ACTION', ...)` in `apex/stso-teachers.js`.
  - Updated `web/js/pages/status.js` to instruct students to enter `[Your Name] [Instrument] [Date]` (e.g. `Haziq Trumpet-1 14/12`) as their transfer reference.
- **Verification:**
  - `node --check` on `apex/stso-teachers.js` and all `web/js/**/*.js`, `test_edge_cases.mjs`, `git diff --check`, and `10_teacher_todo.sql`/`12_payment_proofs.sql` UTC+8 checks all passed.

### 2026-12-14 23:42 MYT — Add STSO DuitNow QR Payment & Teacher Manual Verification
- **Author / Agent:** Chew Wei Jian (+ Antigravity)
- **Commit / Status:** `main` (pending `sql/12_payment_proofs.sql`, APEX upload, and Vercel `web/` deploy)
- **Deployment Sync:** Git [x] · Oracle SQL 00–07 [x] · ORDS 09 [x] · ORDS 12 [ ] · APEX CSS [ ] · Vercel `web/` [ ]
- **Files Changed:** `docs/STSO_DuitNow_QR.pdf`, `web/assets/stso-duitnow-qr.png`, `sql/12_payment_proofs.sql`, `sql/00_drop_all.sql`, `web/js/pages/status.js`, `web/css/pages.css`, `apex/stso-teachers.js`, `apex/stso.css`, `DEVLOG.md`
- **Summary & Rationale:**
  - Added the official STSO DuitNow QR (`docs/STSO_DuitNow_QR.pdf` + cropped `web/assets/stso-duitnow-qr.png`).
  - Added `sql/12_payment_proofs.sql` (`payment_proof` table + ORDS routes `payment-proof`, `payment-proofs`, `payment-proof-image`, `payment-proof-review`, and updated `status` to include `proof_status` & `proof_reject_reason`). Synced `sql/00_drop_all.sql`.
  - Updated My Request (`web/js/pages/status.js`, `web/css/pages.css`) so students with unpaid approved loans see the STSO DuitNow QR, exact fee, client-side `<canvas>` receipt compression (<= 28 KB, zero CORS preflight), and live verification status.
  - Updated APEX Teacher App (`apex/stso-teachers.js`, `apex/stso.css`) so `Record Payment` / `Return Instrument` show a `DuitNow receipt uploaded` badge + `View receipt` modal with `Verify & Mark paid` and `Reject receipt…`.
- **Verification:**
  - `node --check` on `apex/stso-teachers.js` and all `web/js/**/*.js`, `git diff --check`, `test_edge_cases.mjs`, and `12_payment_proofs.sql` UTC+8/SYSDATE check all passed.

### 2026-12-14 23:28 MYT — Teacher UX guardrails, search, overdue filter & print summary (`apex/`)
- **Author / Agent:** Chew Wei Jian (+ Antigravity)
- **Commit / Status:** `main` (pending APEX 166554 static file upload)
- **Deployment Sync:** Git [x] · Oracle SQL 00–07 [x] · ORDS 09 [x] · APEX CSS [ ] (needs upload + `stso.min.css`) · Vercel `web/` [x]
- **Files Changed:** `apex/stso-teachers.js`, `apex/stso.css`, `DEVLOG.md`
- **Summary & Rationale:**
  - Tailored the Teacher App for ~60-year-old non-technical teachers: disabled `Approve` on conflicted cards (`Cannot approve (conflict)`), persisted the selected teacher name in `localStorage` across all 4 tabs, added a confirmation prompt before `Mark paid…`, and renamed `More Settings` → `All Records` with short subtitles.
  - Added a one-tap `A+ Bigger Text` button in the top bar, `scroll-margin-top` / `scroll-padding-top` fixes for sticky header clipping, `nowrap` table headers, and visible `Start of page` button contrast.
  - Added live search filtering on `Approve Requests`, `Hand Over`, `Return Instrument`, and `Record Payment`; an `Overdue only` filter pill + `Copy WhatsApp reminder` button on overdue cards; and a `Print summary` button inside `Stock report`.
  - Hardened edge cases: blocked `Enter` key form submission inside search inputs, added `stopImmediatePropagation()` when teacher name is unset, added 2.5s double-click protection (`data-stso-busy`) on all action buttons, and made `payments()` / `.todo-panel` DOM lookups null-safe.
- **Verification:**
  - `node --check apex/stso-teachers.js`, `node --check` on all `web/js/**/*.js`, `git diff --check`, and simulated DOM edge-case tests (`test_edge_cases.mjs`) passed.

### 2026-12-14 23:12 MYT — Matched the teacher homepage to the student site

- Codex updated `apex/stso-teachers.js`, `apex/stso.css`, the README and the teachers' guide. The homepage uses the school crest, royal blue task cards, a stock shortcut and menus for More Settings and Display. Other pages retain APEX navigation.
- Uploaded both teacher assets to APEX 166554 and regenerated `stso.min.css`. Verified task counts and filtering, the stock report, navigation to Instruments and back, light and dark modes, and 320 px and 390 px layouts. Live checks were read-only.
- Local checks covered JavaScript syntax, whitespace, larger text, mobile and desktop layouts, and all five simulated actions with fictional loans. No changes to student files, ORDS, the snapshot or production records. The separate seed script was not run.

### 2026-12-14 23:00 MYT — Add production-scale seed dataset (`sql/11_prod_seed_data.sql`)
- **Author / Agent:** Chew Wei Jian (+ Antigravity)
- **Commit / Status:** `main` (pending Oracle SQL Workshop execution)
- **Deployment Sync:** Git [x] · Oracle SQL 00–07 [ ] (`11_prod_seed_data.sql` ready to run) · ORDS 09 [x] · APEX CSS [x] · Vercel `web/` [x]
- **Files Changed:** `sql/11_prod_seed_data.sql`, `DEVLOG.md`
- **Summary & Rationale:**
  - Added an additive production-scale seed script (`sql/11_prod_seed_data.sql`) grounded in the 2025 Logbook Photo (151 strings/woodwinds/brass), `Stock Check 2023 FULL.docx` (42 symphonic & auxiliary percussion), `STSO instruments borrowing form.pdf` official prices, and the ~160 member count.
  - Expands the database from 99 baseline rows to **20 sections** (all 19 borrowing-form instruments + Percussion), **5 teacher advisors**, **193 playable instruments** (~RM 954k+ total replacement value), **160 synthetic PDPA-safe student members**, **160 loans** (70+ Closed history, Active, Overdue, Pending, Rejected), and **116 payment records**.
  - Leaves `04_sample_data.sql` IDs (`1..15` / `900..902` and base 30 instruments) untouched so `07_tests.sql` (`T01`–`T40`) and `10_committee_tests.sql` (`C01`–`C15`) remain compatible.
- **Verification:**
  - Static Python validation verified all 145 new loans, 162 loan items, 109 payments, 144 synthetic members, and 163 new instruments against `01_create_tables.sql` CHECK constraints, `02_triggers.sql` (`BR1`–`BR11`), and zero bare `SYSDATE` usage.
  - Not yet executed on live `oracleapex.com` SQL Workshop (ready for team/APEX run).

### 2026-12-14 17:37 MYT — Published the four teacher tasks

- Codex uploaded `apex/stso-teachers.js` and `apex/stso.css` from `8d5b398` to APEX application 166554. App Builder confirmed that it saved and minified the stylesheet.
- Verified all four live lists and their counts, the empty handover list, More Settings, the stock report and the two-column phone layout at 390 px. Reloading restored the first task with work waiting.
- Verification was read-only. No loan or payment actions were submitted. No SQL, ORDS, snapshot or student site changes were needed.

### 2026-12-14 16:07 MYT — Simplified the teacher dashboard

- Codex updated `apex/stso-teachers.js`, `apex/stso.css`, the README and the teachers' guide. Four buttons filter the signed-in list. Unpaid active loans appear once per request. More Settings and Stock report keep the full pages accessible.
- Local checks passed with `node --check apex/stso-teachers.js` and `git diff --check`. Chrome preview used fictional data and the existing delegated action handler with simulated confirmations and saves. Checked approval, rejection, collection, return, payment, split loans, refreshed lists, theme and larger text at phone and desktop sizes.
- APEX 166554 still needs both static files and regenerated `stso.min.css`. No SQL, ORDS, snapshot or student deployment changes required. No production records edited.

### 2026-12-14 12:27 MYT — Deployed PR #3 to Oracle APEX, ORDS and Vercel
- Codex installed only the new committee tables and portal package from `09`, then updated the handlers in the existing module. The original borrowing procedure and teacher To do package remain valid. No reset or sample data scripts ran.
- SQL Workshop passed T01–T40 and C01–C15. Before installation, after the tests and after the route change, counts and SHA-256 digests matched across all 99 original rows in eight tables. The two new tables were empty after rollback.
- Verified all nine routes were registered. Public loans returned zero rows. Public instruments had no holder fields. All 30 instrument and 8 stock rows matched the refreshed snapshot.
- Promoted the gold student site. One initial timeout displayed the saved copy and retry loaded live counts. Verified My Request with the fictional test member, cleared the lookup and reached step 4 of the borrowing wizard without sending a request.
- Uploaded `apex/stso.css` and `apex/stso-teachers.js` to app 166554. Verified minification, the royal blue sign-in button and the four tile definitions with the To do refresh hook. The live dashboard required a separate teacher sign-in. Its navigation was checked on the local fixture.
- Committee sign-in passed package tests. No permanent PINs were issued and a successful committee browser session remains unverified.

### 2026-12-14 11:58 MYT — Integrated PR #3 with the teacher To do list
- Codex resolved the four conflicts between `bf822a9` and `f2f35c2`. Kept both packages in the clean-install script, both setup guides and both teams’ log entries.
- Kept the gold student site and applied royal blue to the teacher dashboard, header and controls. The tiles now refresh their counts after a To do action.
- Updated the public snapshot from the 11:54 MYT Oracle reads. All 8 stock and 30 instrument rows matched after removing private fields. There are no borrower details or loan rows in the saved copy.
- Moved private hash calls out of SQL, made cursor keys lowercase for the web client and guarded ORDS registration against an invalid portal package.
- Passed syntax checks on 16 scripts and 34 model assertions. Checked the student homepage and committee sign-in, teacher tiles and navigation on a local APEX fixture, theme switching and the SQL object list.
- Staged the Vercel release without changing the public domain. Pending Oracle workspace sign-in for the in-place migration, SQL tests, teacher static files and final promotion. No live writes at this step.

### 2026-12-14 01:19 MYT — Concert-stage overhaul, committee sign-in and private loan data
- **Author / Agent:** Chew Wei Jian (+ Claude Code)
- **Commit / Status:** branch `claude/ecstatic-turing-9kqcc9`
- **Deployment Sync:** Git [x] · Oracle SQL 00–07 [x] (unchanged) · ORDS 09 [ ] · Oracle 10 [ ] · APEX CSS/JS [ ] · Vercel `web/` [ ]
- **Files Changed:** `sql/09_rest_api.sql`, `sql/00_drop_all.sql`, `sql/10_committee_tests.sql` (new), `web/index.html`, `web/js/**` (new), `web/css/**` (new), `web/app.js` and `web/app.css` (removed), `web/snapshot.json`, `apex/stso.css`, `apex/stso-teachers.js`, `README.md`, `AGENTS.md`, `docs/BRAND_TOOLKIT.md`
- **Summary & Rationale:**
  - Users are Form 1–5 students and teachers who are not technical, so the student site now does three jobs only: **Borrow** (a 4-step wizard, one question per screen), **My Request** (name, class, IC4 → own requests with a tracker) and **Instruments** (free or back-by month, no names). Old routes such as `#/stock` and `#/form` redirect.
  - New **committee area** (`#/committee`): name + 6-digit PIN, read-only Overview, Requests, On loan, Loan register and Instruments, with search, CSV and print. Backed by `stso_portal`, `committee_access` and `committee_session` (salted SHA-256 PIN, hashed 8-hour tokens, 15-minute lockout after 5 wrong PINs).
  - **Privacy:** public `GET instruments` no longer returns holder names, and `GET loans` returns an empty list (template kept, invariant 4). The register and holders are only in `POST committee/data`. `snapshot.json` no longer holds any names.
  - New `POST status`, `committee/login`, `committee/data` and `committee/logout`, all form-encoded so there is no CORS preflight.
  - The single `app.js`/`app.css` was split into ES modules with no build step (`web/js/`, `web/css/`). The design tokens and shell are reusable for a future official STSO website.
  - **Concert stage** look on both apps: stage black, spotlight, gold foil, curtain rise (once per visit), gold dust, all off under reduced motion. Light mode is an ivory "daylight hall". 18px body text, 56px tap targets.
  - Teachers' app: royal blue retired for black and gold with a **Teachers** badge. The dashboard banner now has four task tiles (Approve requests, Hand over or return, Record a payment, Loan register) with live counts and an overdue flag.
  - Removed the "Official Site" links and the unconfirmed facts from the unpublished Google Sites draft (founding year, awards, concerts, hashtag, socials).
- **Verification:**
  - `node --check` passed on every `web/js` module and `apex/stso-teachers.js`. `snapshot.json` parses and all `build()` asserts pass on it and on a full committee-shaped copy.
  - Playwright against a mocked ORDS: borrow wizard end to end on iPhone 13 (POST body matched the existing `request` contract), keyboard-only borrow, My Request, committee wrong and right PIN, register search, CSV and print; no horizontal overflow at 320–1440px in both themes and both text sizes across 10 screens; offline shows the saved copy and disables Send.
  - APEX CSS/JS checked on a local mock page with Universal Theme class names in light, dark and phone widths. Tiles click the matching menu entry.
  - SQL checked statically: no bare `SYSDATE`, new tables and package dropped in `00`, `DEFINE_MODULE` still guarded, no `ic_no`/`phone_no`/`address` selected (`ic_no` only compared on its last 4 digits). **Not run on Oracle:** no database was available in this session.
- **To deploy, in this order:**
  1. APEX SQL Workshop: run `sql/09_rest_api.sql`, then `sql/10_committee_tests.sql` (expect `Result: 15 passed, 0 failed`).
  2. Set PINs for committee members: `EXEC stso_portal.set_committee_pin(<member_id>, '<6 digits>');`
  3. Upload `apex/stso.css` (save it to rebuild `stso.min.css`) and `apex/stso-teachers.js`, then check the dashboard tiles.
  4. `vercel deploy --prod` from `web/`.

### 2026-12-14 00:30 MYT — Added a To do list to the teachers' home page
- Claude Code added `sql/10_teacher_todo.sql` (package `stso_todo`), its styles in `apex/stso.css`, `docs/TEACHERS_GUIDE.md`, and the `stso_todo` drop in `sql/00_drop_all.sql`. Page 1 of APEX 166554 now lists requests to decide, instruments to hand over and instruments out on loan, with Approve, Reject…, Paid, Handed over and Returned… buttons. Teachers no longer need to edit records for these jobs.
- Each button runs the same UPDATE or INSERT as `05_daily_operations.sql`, so the triggers in `02` still check every rule. Trigger errors are shown without ORA- codes. Dates use Malaysia time. The four dashboard cards already show the store totals, so the list carries only a count beside each heading.
- A `zt_`-prefixed copy of `01`–`04` from `1d68f9b` plus the package ran 29 tests in SQL Workshop: **29 passed, 0 failed**. The copy was dropped afterwards. The check found no `ZT_` objects, no invalid objects, and the live counts unchanged (15 loans, 3 pending, 17 items, 8 payments).
- Live: installed the package (spec and body VALID). On page 1, added Dynamic Content region "To do" (Static ID and HTML DOM ID `todo`) above the stock report and Ajax Callback `TODO_ACTION`, and updated the hero text. Uploaded `apex/stso.css`, which was identical to `1d68f9b` before the change, and regenerated `stso.min.css`.
- Checked the signed-in page at 1280 and 375 pixels. The 3 pending requests showed their warnings, hand-over was empty, and the 7 loans out (1 overdue) matched the dashboard cards. No horizontal overflow on the phone. One Returned… panel opened and closed without saving. The only console error, "An unknown error occurred when fetching the script.", also appears on the sign-in page.
- Not yet verified: no button has been pressed on live data, so approve, reject, hand-over, payment and return are tested only on the `zt_` copy. No ORDS, website or Vercel change.

### 2026-12-13 23:56 MYT — Updated Oracle and ORDS without rebuilding tables
- Codex used APEX SQL Workshop to apply eight statements. Updated the request and payment date defaults to Malaysia time, installed `stso_trg_ctx`, replaced the two loan triggers, updated `v_loan_register`, recompiled `v_committee_loans` and updated `submit_request`. The existing constraints and indexes already matched. All 11 checked objects were valid.
- SQL Workshop script `STSO_20261213_Tests` ran the block from `sql/07_tests.sql` inside an additional savepoint. Oracle reported **40 passed, 0 failed** and confirmed the outer rollback. The baseline, post-test and final checks agreed on all 99 rows across eight tables using a row count and SHA-256 digest per table. Rollbacks can consume identity values.
- Oracle rejected a duplicate `summary` template with ORA-00060 and ORA-00001. Updated `sql/09_rest_api.sql` to create templates only when absent. The retry reused the module and templates, updated `summary`, `instruments`, `loans` and `request`, and left the unchanged `stock` handler in place.
- Verified all five routes in Oracle metadata. The student site loaded live data from the four GET endpoints. The deployed POST handler specifies 201 on success and 400 on validation failure. Separate command-line probes of GET summary and an empty POST both returned HTTP 403 HTML, so the POST status codes remain unverified over HTTP. No valid borrowing request was submitted.
- Updated `README.md` and this log. The live database and API are in sync. The website, offline snapshot and teacher interface were unchanged.

### 2026-12-13 23:11 MYT — Updated the README for the two live apps
- Codex updated `README.md` with student and teacher workflows, dashboard counts, theme controls, saved-copy behavior and separate setup steps for the database, API and apps. The README now distinguishes the expected SQL test result from the pending Oracle run.
- Verified local file and section links, four student routes, five API endpoints and the eight build scripts against the source. The Python preview served the page and six assets. JavaScript syntax, 18 snapshot assertions and static SQL checks passed. No Oracle tests were run.
- Documentation only. No APEX, ORDS, SQL or Vercel deployment needed for this change.

### 2026-12-13 18:45 MYT — Published the royal blue teacher palette
- Codex uploaded `apex/stso.css` from `d0d37cd` to APEX 166554 and regenerated `stso.min.css`.
- Confirmed the live teacher header and primary action use `#2563EB` in Light mode. Dark mode uses navy with sky blue links. Auto followed the system theme. Restored Light after testing.
- The teacher dashboard loaded its stock totals and retained the green, amber and red status colors. The live student borrowing button remains gold (`#F5C518`). No Vercel, SQL or ORDS deployment was needed.

### 2026-12-13 18:40 MYT — Distinguish the teacher app from the gold student site
- Codex updated `apex/stso.css` and `README.md`. The teacher header, actions, navigation, banner and controls now use royal blue, with sky blue and navy in Dark mode. The shared crest and stock status colors remain intact.
- Local Chrome checks passed in both themes at 320, 390, 768, 1024 and 1440 pixels, including the header and button colors, shortcuts, larger text and summary retry. Syntax, theme integration and 18 snapshot assertions passed.
- APEX 166554 needs the new stylesheet and regenerated minified CSS. No Vercel, SQL or ORDS changes.

### 2026-12-13 16:34 MYT — Published the teacher dashboard
- Codex deployed `cb48989` to APEX 166554, regenerated `stso.min.css` and linked `stso-teachers.js` after `stso-theme.js`.
- Verified the live school banner, four summary counts, refresh, stock report, Loan Requests shortcut, Larger Text and Light, Dark and Auto. Auto matched the device's dark theme. Restored Light and the default text size.
- No database, ORDS or student website deployment was needed for this UI change.

### 2026-12-13 16:28 MYT — Match the teacher dashboard to the student site
- Codex on `main` updated `apex/stso.css`, added `apex/stso-teachers.js` and documented static file setup in `README.md`. The dashboard uses the student crest, school photo, typography and colors. Teacher shortcuts use the existing menu. Four cards read the public stock summary and hide on failure. Larger Text sits below Light, Dark and Auto.
- Local Chrome checks with Universal Theme and snapshot data passed at 320, 390, 768, 1024 and 1440 pixels in both color schemes. Tested navigation, larger text persistence, failed summary and retry. JavaScript syntax, theme integration and 18 snapshot assertions passed.
- Pending deployment to APEX 166554 and live review. No student site, SQL or ORDS changes in this update.

### 2026-12-13 09:55 MYT — Restored the theme selector after the website merge
- Codex checked all remote branches and open pull requests. Merge `296db0b` kept the redesigned header but disconnected the shared selector. The header now loads `stso-theme.js`, uses the existing saved preference and exposes Auto alongside Light and Dark.
- Removed the competing two-way toggle and duplicate dark palette. Adjusted the header and narrow stock filters for larger text. The teachers' app and database require no changes.
- The missing selector check failed before the fix and passed afterward. Chrome verified the five routes on mobile and desktop, saved and automatic themes, form input preservation, instrument history and light printing. The home page fit at 18 widths from 320 to 1440 pixels with standard and larger text. All 18 snapshot assertions passed.

### 2026-12-13 01:08 MYT — Concert Hall Editorial UI Overhaul (Fraunces + Warm Ivory / Velvet Dark + Theme Toggle)
- **Author / Agent:** Chew Wei Jian (+ Antigravity)
- **Commit / Status:** `feat/apple-ui-overhaul` merged into `main`
- **Deployment Sync:** Git [x] (`main`) · Oracle SQL 00–07 [ ] · ORDS 09 [ ] · APEX CSS [N/A] · Vercel `web/` [ ]
- **Files Changed:** `web/index.html`, `web/app.css`, `web/app.js`, `AGENTS.md`, `docs/TEAM_DISCORD_SETUP.md`, `.gitignore`, `DEVLOG.md`
- **Summary & Rationale:**
  1. **Editorial Typography & Dual Theme Switcher (`web/index.html`, `web/app.css`, `web/app.js`):**
     - Added **`Fraunces`** concert-program serif headlines paired with **`Plus Jakarta Sans`** tabular UI/forms.
     - Designed Warm Gallery Ivory (`#F6F3EC`) light mode and Velvet Concert Hall (`#0D0E12`) dark mode (automatic via `prefers-color-scheme: dark` plus instant manual `#theme-btn` toggle persisted in `localStorage`, preserving typed form inputs without reloading), keeping `@media print` strictly light on paper.
     - Kept **`A+ Larger Text`** (`html.text-lg`) and clear semantic colors (Deep Forest Emerald = Free, Royal Indigo = To collect, Crimson = Overdue, Amber = Damaged).
  2. **Cinematic Masthead Hero & KPI Pedestal Ribbon (`web/app.css`, `web/app.js`):**
     - Full-bleed dark velvet hero featuring `web/sam-tet.webp` with directional vignette, subtle 5-line golden musical stave overlay, glowing STSO crest medallion (`assets/stso-mark.png`), Champagne Gold `Borrow an Instrument` CTA, live store availability meter (`% free`), `Store Value`, and `Fees Collected`, with 4 floating KPI pedestal cards overlapping below.
  3. **Orchestra Section Vault & Embossed Digital Loan Slip (`web/app.css`, `web/app.js`):**
     - Added bespoke fine-line SVGs (`SEC_ICON`) and mini availability meters for all 8 orchestra sections, 3-way vault filter (`All` / `Free only` / `Out & Overdue`), Steinway gold-trimmed catalog inspector, and an embossed STSO Digital Loan Slip (`#form-sum`) with dashed tear-line and `Fraunces` fee stamp.
- **Verification:**
  - `node --check web/app.js` & `verify_web.cjs` (Node DOM/fetch harness on `snapshot.json` + synthetic edge cases): **Passed** (`0` `console.assert` failures).
  - Live browser audit (`http://localhost:8765`) across Desktop (`1440×900`) in **both Light and Dark modes** (`A+ Larger Text`, Stock + Instrument Drawer, Borrowing Form quick-picks + Digital Loan Slip, theme-switch input preservation) and Mobile (`390×844`): **Passed** (`0` console errors, `0` failed local asset requests, and mobile header/`.card-link` wrapping tightened to eliminate minor horizontal overflow).

### 2026-12-13 00:51 MYT — Teachers' theme selector deployed
- Codex uploaded the shared selector and stylesheet to APEX app 166554 and linked `#APP_FILES#stso-theme.js`. After updating `stso.css`, use Save Changes in its APEX source editor to regenerate `stso.min.css` for the existing `#APP_FILES#stso#MIN#.css` reference.
- Adjusted the Iris navigation tree height in `apex/stso.css` so the control appears directly below Rental Rates. Verified all three modes, a saved Light selection after reload, and the final Auto placement on the live Stock Dashboard.
- The deployed files matched the local sources. The shared script passed syntax checks and all 18 website snapshot assertions passed. No SQL or ORDS changes were made.

### 2026-12-13 00:42 MYT — Apple Daylight & Dark Mode Web UI/UX Overhaul & STSO Brand Assets
- **Author / Agent:** Chew Wei Jian (+ Antigravity)
- **Commit / Status:** Branch `feat/apple-ui-overhaul` (`cbacfe9`)
- **Deployment Sync:** Git [x] · Oracle SQL 00–07 [ ] · ORDS 09 [ ] · APEX CSS [N/A] · Vercel `web/` [ ]
- **Files Changed:** `web/index.html`, `web/app.css`, `web/app.js`, `web/assets/stso-mark.png`, `web/assets/favicon.png`, `web/assets/stso-crest-mono.png`, `docs/BRAND_TOOLKIT.md`, `DEVLOG.md`
- **Summary & Rationale:**
  1. **Official STSO Brand Extraction (`web/assets/`, `docs/BRAND_TOOLKIT.md`):**
     - Harvested official STSO palette, milestones (`Est. 2006 · 10 Major Concerts · 61 Gold · 50 Silver · 44 Bronze · #STSOFOREVER`), trilingual club identity, address (`5, Jalan Gereja, 30300 Ipoh`), and official links from the STSO official Google Site and letterhead.
     - Generated centered local PNG assets (`stso-mark.png` 192×192, `favicon.png` 64×64 rounded icon, and `stso-crest-mono.png` 128×232 transparent print crest) while leaving `Assets/channels4_banner.jpg` untracked.
  2. **Apple Frosted Shell, Automatic Dark Mode & Senior Accessibility (`web/index.html`, `web/app.css`):**
     - Replaced sidebar shell with a sticky frosted top bar (`backdrop-filter: blur(20px)`), centered pill navigation with pending badge, and a fixed iOS-style bottom tab bar (`env(safe-area-inset-bottom)`) on mobile (`≤ 860px`).
     - Added **`A+ Larger Text`** toggle (`html.text-lg`, persisted in `localStorage`) scaling all `rem` typography and controls for ~60-year-old teachers, high-contrast `#0055D4` / `#6EA8FE` accents, and full `@media screen and (prefers-color-scheme: dark)` support (keeping `@media print` light on paper, matching `c9aa776`).
     - Added official STSO obsidian-and-gold heritage footer and an official print-only letterhead (`stso-crest-mono.png`).
  3. **Apple Bento Home, Store Map, Guided Form & History Drawer (`web/app.js`):**
     - Built Home Hero Showcase combining `web/sam-tet.webp` + STSO crest pill + 4 clickable KPI bento tiles (`Free to Borrow`, `Out on Loan`, `Waiting Approval`, `Overdue Loans`) + Store Value & `fees_collected_rm` live bar + 3-step guide strip.
     - Added `Due Soon (60 Days)` to `Needs a Teacher`, `.cell.collect` state on the Instrument Store Map, and section filter dropdown (`#stock-sec`) + RFC-4180 UTF-8 CSV export on `Instruments` and `Loan Record`.
     - Rebuilt Borrowing Form into 3 numbered step cards with 48px inputs, quick-pick duration chips (`Short · RM10`, `3+ mo`, `6 mo`, `1 year · RM20`), pending-request conflict alert, live rental fee summary card, and privacy reassurance box.
     - Added accessible Slide-Over History Drawer (`openDrawer('instrument'|'member', key)`) triggered by clicking any instrument code or member name across views.
- **Verification:**
  - `node --check web/app.js` & `verify_web.cjs` (Node DOM/fetch harness on `snapshot.json` + synthetic edge cases): **Passed** (0 `console.assert` failures).
  - Light Mode live browser audit (`http://localhost:8765`, Desktop `1440×900` & Mobile `390×844`, `A+ Larger Text`, section filter, Instrument & Member drawers, quick-pick chips, and visual polish pass): **Passed** (0 console errors, 0 failed asset requests, 0 horizontal overflow); Dark Mode (`@media screen and (prefers-color-scheme: dark)` + light `@media print`) verified structurally via CSS/Node checks (manual browser preview on `localhost:8765`).

### 2026-12-13 00:40 MYT — Light, Dark and Auto sidebar controls
- Codex added a shared picker in `web/stso-theme.js` below Database source on the website and after the teachers' navigation tree in APEX. Each site remembers its own choice. Auto follows system changes.
- Chrome checks passed for manual overrides, reloads, live Auto changes, arrow keys and light print styles on the website and a local Universal Theme sample. The mobile menu and 18 website snapshot assertions passed.
- Deploy `web/` to Vercel. APEX requires both updated static files and a JavaScript file URL. No SQL or ORDS updates are needed for the picker.

### 2026-12-13 00:30 MYT — Automatic light and dark themes
- Codex updated `web/index.html`, `web/app.css` and `apex/stso.css` to follow the system colour scheme. The screen-only dark palette keeps printed records light.
- Chrome checks covered all five website screens at 390, 768 and 1440 pixels. Switching themes preserved form input. Stock and loan record print previews retained white backgrounds. All 18 snapshot assertions passed.
- Checked a local Oracle Universal Theme sample with the updated stylesheet. The live Iris theme still needs verification after upload. No database changes are required for this update.

### 2026-12-13 00:20 MYT — PR #2 merge and Oracle trigger correction
- Codex replaced the early `RETURN` in `sql/02_triggers.sql` with an `ELSE` branch to avoid [PLS-00678](https://docs.oracle.com/en/error-help/db/pls-00678/). Deletes clear the cascade context and skip the validation loop.
- `node --check web/app.js` and 18 snapshot assertions passed. Static SQL checks confirmed both compound triggers have no early returns, all 16 object drops match, all PL/SQL blocks have terminators, and no active `SYSDATE` remains.
- All 40 test IDs are present. The Oracle run and ORDS sync are pending. Vercel deployment is unverified.

### 2026-12-13 00:05 MYT — UTC+8 Timezone Fix, Cascade Trigger Guard, Item Immutability, API Hardening & Docs
- **Author / Agent:** Chew Wei Jian (+ Antigravity)
- **Commit / Status:** Branch `fix/utc8-trigger-hardening-and-docs` (rebased cleanly on `f3d1318`)
- **Deployment Sync:** Git [x] (PR branch) · Oracle SQL 00–07 [ ] · ORDS 09 [ ] · APEX CSS [N/A] · Vercel `web/` [ ]
- **Files Changed:** `sql/00_drop_all.sql`, `sql/01_create_tables.sql`, `sql/02_triggers.sql`, `sql/03_views.sql`, `sql/06_queries.sql`, `sql/07_tests.sql`, `sql/09_rest_api.sql`, `web/app.js`, `web/snapshot.json`, `README.md`, `DEVLOG.md`, `AGENTS.md`, `CLAUDE.md`
- **Summary & Rationale:**
  1. **`ORA-04091` Cascade Mutating-Table Fix (`sql/02_triggers.sql`, `sql/00_drop_all.sql`):**
     - Added spec-only package `stso_trg_ctx` (`g_deleting_loan_ids`) so `trg_loan_rules` tracks `Pending` loans being deleted by `DELETE FROM loan`. When `ON DELETE CASCADE` fires `trg_loan_item_rules`, it skips re-checking those deleting loans so `check_loan_rules` does not query the mutating `loan` table. Added `DROP PACKAGE stso_trg_ctx` to `00_drop_all.sql`.
  2. **`Closed` / `Rejected` Loan Item Immutability (`sql/02_triggers.sql`):**
     - Guarded `trg_loan_item_rules` with `g_mutated_ids` to block deleting or changing structural fields (`instrument_code`, `borrow_date`, `borrow_sign`, `return_date`, `return_sign`, `loan_id`) on `Closed` or `Rejected` loans (`-20008`), while preserving `remark`-only updates (`05_daily_operations.sql` step 7) and historical `INSERT`s (`04_sample_data.sql`).
  3. **Malaysia Timezone (`UTC+8`) Standardization (`sql/01`, `02`, `03`, `06`, `09`):**
     - Replaced remaining `SYSDATE` expressions with `TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24)` across DDL defaults (`loan.request_date`, `payment.paid_date`), `trg_loan_rules` default `decision_date`, `v_loan_register`, `06_queries.sql` (Q6/Q7), and `09_rest_api.sql` (`submit_request` + `summary`/`instruments`/`loans` GET handlers, with `as_of` formatted as `+08:00`). Prevents midnight–07:59 AM MYT off-by-one-day drift on UTC `oracleapex.com`.
     - Added `AND li.return_date IS NULL` to the `'Approved'` branch in `v_loan_register`.
  4. **ORDS `submit_request` Hardening & HTTP Status Codes (`sql/09_rest_api.sql`, `web/app.js`):**
     - Added explicit `NULL` checks for `p_name`, `p_class`, `p_ic4`, and `p_due` (`TRIM(p_due)`), widened `v_code1`/`v_code2` to `VARCHAR2(100)` to prevent `ORA-06502` on oversized input, and added `FOR UPDATE` on the `member` lookup to serialize concurrent double-submit requests.
     - Set `:status_code` to `201` on success and `400` on validation errors in `POST /api/request`; updated `web/app.js` `send()` to read JSON error payloads on HTTP `400`.
  5. **Web UI Polish (`web/app.js`, `web/snapshot.json`):**
     - `instState()` now renders `"To collect"` when `!i.borrow`, `cellLabel()` distinguishes `(to collect)`, `cell()` escapes `i.no`, `requestNote()` warns on self-duplicate requests too, `build()` tightens the `slip` assertion to `handedOut`, and `load()` parses timezone-aware `as_of` timestamps without double-appending `Z`.
     - Updated `web/snapshot.json` `as_of` and `note` to `2026-12-09T23:18:13+08:00`.
  6. **Tests & Contributor Docs (`sql/07_tests.sql`, `README.md`, `DEVLOG.md`, `AGENTS.md`, `CLAUDE.md`):**
     - Added `T37`–`T40` (40 tests total) covering `Closed` item immutability, pending cascade withdrawal without `ORA-04091`, rejected remark updates, and `v_loan_register` `'Approved'` state.
     - Created `DEVLOG.md`, `AGENTS.md`, and `CLAUDE.md`, and linked them in `README.md`.
- **Verification:**
  - `node --check web/app.js` & JSON parse on `web/snapshot.json`: **Passed**.
  - Node.js DOM/fetch harness: **Passed** both `snapshot.json` fallback across all 5 routes (zero `console.assert` failures) and synthetic edge cases (uncollected `Approved` item, `Violin-3A`/`Timpani-29in`, `0` written-off, HTTP `400`/`201` form posts, `sam-tet.webp` banner).
  - Python static audit across `sql/*.sql`: **Passed** (`0` active `SYSDATE` references, all 16 created objects matched in `00_drop_all.sql`, 40 tests `T01`–`T40` verified).
  - Markdown link & commit-hash check across `DEVLOG.md`, `AGENTS.md`, `CLAUDE.md`, `README.md`: **Passed**.
  - Live Oracle execution (`run_all.sql` + `09_rest_api.sql`) and Vercel deploy: **Pending** (no local Oracle client installed).

---

### 2026-12-12 22:42 MYT — PR #1: SQL Trigger/View Edge Cases, REST API & Web UI Fixes
- **Author / Agent:** Ku Jian Cheng (`926ddba`, merged into `main` by `f3d1318`)
- **Commit / Status:** `926ddba` / `f3d1318`
- **Files Changed:** `README.md`, `apex/stso.css`, `sql/00_drop_all.sql`, `sql/01_create_tables.sql`, `sql/02_triggers.sql`, `sql/03_views.sql`, `sql/06_queries.sql`, `sql/07_tests.sql`, `sql/08_roles_dba_only.sql`, `sql/09_rest_api.sql`, `web/app.css`, `web/app.js`
- **Summary & Rationale:**
  - Added `ck_teacher_phone`, `ck_loan_decision_date` (`decision_date <= due_date`), and FK indexes (`ix_loan_teacher`, `ix_payment_rate`) in `01_create_tables.sql`.
  - Added `check_loan_rules` checks for `borrow_date < v_decision` and payment-rate consistency on approved/closed loans, added `DELETE` handling to `trg_loan_rules` / `trg_loan_item_rules`, and deduplicated trigger `g_ids` sets in `02_triggers.sql`.
  - Fixed `v_stock_dashboard` damaged count to exclude damaged instruments currently out on loan (`o.instrument_code IS NULL`) and distinguished `'Approved'` vs `'Out'`/`'Overdue'` in `v_loan_register` (`03_views.sql`) and `09_rest_api.sql`.
  - Fixed Q11 (included zero-borrow sections via `LEFT JOIN`) and Q13 (`NOT EXISTS` instead of `NOT IN`) in `06_queries.sql`; added `T33`–`T36` in `07_tests.sql`; added `DROP PROCEDURE submit_request` to `00_drop_all.sql`; added `ALTER SESSION` hint to `08_roles_dba_only.sql`; switched `submit_request` remark truncation to `SUBSTRB` and strict `p_due` regex.
  - Updated `web/app.js` and `web/app.css` for non-numeric code sorting, safe `initials()`, `Math.max(1, ...)`, escaping `err`, `<select>` `change` listeners, keyboard arrow navigation on tabs, and updated `README.md` (`36 tests`).

---

### 2026-12-12 00:38 MYT — SMJK Sam Tet School Photo Banner (Website & APEX)
- **Author / Agent:** MantouOP
- **Commit / Status:** `537bbba`, `3fa16b5`
- **Files Changed:** `web/sam-tet.webp`, `web/app.css`, `web/app.js`, `apex/stso.css`
- **Summary & Rationale:**
  - Added `web/sam-tet.webp` (819x244 WebP) edge-to-edge across the top of the website home banner (`web/app.js`, `web/app.css`) and matching `.stso-hero-photo` styling for the teachers' APEX app (`apex/stso.css`).

---

### 2026-12-09 23:50 MYT — APEX Theme, Website Rebuild & Borrowing Form (`POST /api/request`)
- **Author / Agent:** MantouOP
- **Commit / Status:** `ba068a1`, `3c6c544`, `8a29dae`
- **Files Changed:** `apex/stso.css`, `sql/09_rest_api.sql`, `web/app.css`, `web/app.js`, `web/index.html`, `web/snapshot.json`, `README.md`
- **Summary & Rationale:**
  - Rebuilt `web/` from interview notes (`Notes About Web`): Sam Tet banner, stock shelf beside form responses, borrowing form (`#/form`), and loan record (`#/record`) matching paper slip columns.
  - Added `submit_request` PL/SQL procedure and `POST /api/request` in `sql/09_rest_api.sql`, verifying member name, class, and last 4 digits of IC before creating a `Pending` loan.
  - Updated `09_rest_api.sql` to create the `stso.api` ORDS module only when missing (`user_ords_modules`) to avoid `ORA-00060` deadlocks on `oracleapex.com`.
  - Created `apex/stso.css` styling Oracle APEX Universal Theme (Iris) to match `web/app.css` (DM Sans, blue accent, light sidebar/header, view transitions).
  - Updated `README.md` with website and APEX app links and recaptured `web/snapshot.json`.

---

### 2026-12-09 22:46 MYT — Initial Public Website & Read-Only ORDS API
- **Author / Agent:** MantouOP (+ Claude Opus 5.5)
- **Commit / Status:** `8497503`
- **Files Changed:** `sql/09_rest_api.sql`, `web/*`, `README.md`
- **Summary & Rationale:**
  - Added ORDS GET endpoints (`summary`, `stock`, `instruments`, `loans`) with personal contact fields (`ic_no`, `phone_no`, `address`) excluded.
  - Built static site in `web/` deployed on Vercel with `web/snapshot.json` offline fallback.

---

### 2026-12-09 21:34 MYT — Fix Test `T07` & Link Live APEX Demo
- **Author / Agent:** MantouOP (+ Claude Opus 5.5)
- **Commit / Status:** `50e12b7`
- **Files Changed:** `sql/07_tests.sql`, `README.md`
- **Summary & Rationale:**
  - Changed `T07` test value from `'XXXL'` (4 chars, triggered `ORA-12899` before `CHECK`) to `'XXS'` (3 chars, properly triggers `-2290` `ck_member_attire`).
  - Confirmed all 32 tests passed on `oracleapex.com` and linked the live APEX app in `README.md`.

---

### 2026-12-09 20:55 MYT — Initial Oracle 3NF Build
- **Author / Agent:** MantouOP (+ Claude Opus 5.5)
- **Commit / Status:** `a2f3d2f`
- **Files Changed:** `sql/00_drop_all.sql` – `sql/08_roles_dba_only.sql`, `run_all.sql`, `README.md`
- **Summary & Rationale:**
  - Implemented the 8-table 3NF schema from the Part 1 poster (`SECTION`, `INSTRUMENT`, `MEMBER`, `TEACHER`, `LOAN`, `LOAN_ITEM`, `RENTAL_RATE`, `PAYMENT`), compound triggers for cross-row business rules (`BR6`–`BR11`), read-only committee views, 2026 sample data, daily operation scripts, 13 reporting queries, 32 rule-breaking tests, and DBA role grants.

---

## Backlog / Next Planned Improvements

- [x] **Oracle and ORDS update** — Applied the 2026-12-13 changes in place and verified T01–T40.
- [ ] **Offline copy** — Refresh `web/snapshot.json` from approved sample data and publish it with the next website release.
- [ ] **STSO Branding Overhaul:** Optimize and integrate `Assets/channels4_banner.jpg` (gold treble-clef `S` emblem + dark banner) into `web/` and `apex/stso.css` if desired alongside `web/sam-tet.webp`.
- [ ] **Poster Requirements (`R5`, `R6`, `R10`):** Add "Due soon" panel, expose payment status/fees on the web UI, and add student self-service request withdrawal (`POST /api/request/withdraw`) + profile/attire-size update.
- [ ] **Interactive UX & Exports:** Instrument/member history drawer, printable paper-slip view (`No · Kod · Kelas · Tarikh · Tandatangan`), CSV export, and QR labels linking to `#/form?code=...`.
- [ ] **PL/SQL Workflow Package & Security:** Add `pkg_stso_loans` for APEX teacher actions and rate-limit failed `ic4` attempts in `submit_request`.
- [ ] **Repo Backup & 2027 Rollout (`R13`):** Export APEX app `166554` to `apex/f166554.sql`, add bulk CSV/SQL import for real 193 instruments & ~160 members, and confirm the 5-vs-6 team member list before the Part 2 report submission.
