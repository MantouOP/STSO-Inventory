# STSO Inventory & Loan Database

An inventory and loan system for Sam Tet Symphony Orchestra (STSO) at SMJK Sam Tet, Ipoh. The student website and the teachers' app share one Oracle database for instruments, members, loans and rental payments.

| Open the app | What you can do |
|---|---|
| [Student website](https://stso-inventory.vercel.app/) | See which instruments are free, ask to borrow one, check your own requests and upload a DuitNow receipt. Sign in with your MOE email and password. |
| [Committee area](https://stso-inventory.vercel.app/#/committee) | Committee members read the full loan register, who has what, and overdue items. Same sign-in; the page appears only for members with a committee post. Read only. |
| [Teachers' app](https://oracleapex.com/ords/r/stso-inventory/stso-inventory/home) | Review requests, record hand-overs and returns, manage stock and record payments. Oracle APEX sign-in required. |

The student site is built around the orchestra's seating plan: every instrument is a seat, filled when it is free. Students see gold on white or black, teachers see royal blue. The borrowing form asks one question per screen.

The orchestra's official website for the public is a separate site in [`website/`](#the-official-stso-website). It is not published yet.

This is Part 2 of the WIA2001 Database group project (OCC1, Group 1). It implements the eight-table, third normal form (3NF) design from our Part 1 poster. The sample records are fictional.

[Deployment status](#deployment-status) · [Putting the new version live](#putting-the-new-version-live) · [Keeping it safe](#keeping-it-safe) · [Database design](#design) · [How to run](#how-to-run) · [Business rules](#where-each-business-rule-is-enforced)

## Sign in

Every student signs in before using the website, with their MOE (DELIMa) email ending in `@moe-dl.edu.my`.

1. A teacher creates the login in the teachers' app (**Student logins**) and hands the student a printed slip with a temporary password such as `KM7Q-4RTP`. It works for 7 days, and case, spaces and hyphens do not matter.
2. The first sign-in asks the student to choose their own password: at least 12 characters, not the temporary password, not their email, and not an easy guess such as `orchestra2027`. Three or four words is the advice; capitals and symbols are not needed. Students can sign in with just the part before `@moe-dl.edu.my`.
3. **Keep me signed in on this phone** keeps them signed in for 30 days. Without it, the site signs them out when the tab closes, when nobody has used the page for 30 minutes, and after 12 hours at most.
4. **Display** in the header has **Sign out** and **Change password**, and says when they last signed in. When they are signed in on more than one device, **Sign out on every device** is there too. Changing a password signs out every other device.
5. Five wrong passwords in a row lock the login for 15 minutes, with a countdown on screen. A second lock on the same day lasts 1 hour. If somebody else typed wrong passwords, the first page says so at the next sign-in. Teachers can **Unlock** or **Reset password** at any time.
6. Forgot the password? Ask an orchestra teacher for a new temporary password.

Why it works this way is in [docs/LOGIN_PLAN.md](docs/LOGIN_PLAN.md), the exact API in [docs/LOGIN_API.md](docs/LOGIN_API.md).

**Teachers** sign in to their app with their own Oracle APEX account. Then they type a code from an app on their phone or from a printed page. A computer can be remembered for 30 days. See the [teachers' guide](docs/TEACHERS_GUIDE.md) and [docs/TEACHER_SIGN_IN.md](docs/TEACHER_SIGN_IN.md).

## Borrow an instrument

1. Open [Instruments](https://stso-inventory.vercel.app/#/instruments), pick a section and tap **Borrow this** on a free instrument.
2. [Borrow](https://stso-inventory.vercel.app/#/borrow) asks one thing per screen: one or two instruments, the month you will return them (with the fee shown on each month), then the slip and the loan agreement to read and sign. If you are under 18, a parent or guardian signs too: on the same screen, later in **My Request**, or on the printed slip. Tap **Sign and send**.
3. Open [My Request](https://stso-inventory.vercel.app/#/my-request) to see your own requests straight away: from **Waiting for a teacher** and **Approved! Go and collect it** to **Returned**, with a four-step tracker (Sent, Approved, Collected, Returned). Sent by mistake? **Withdraw this request** takes it back as long as no teacher has answered it. When the teachers have switched emails on, the answer comes by email too, and a reminder before the instrument goes back ([docs/EMAILS.md](docs/EMAILS.md)).
4. Collect the instrument from a teacher and pay the fee. **See or print the slip** in My Request opens the slip on STSO's letterhead, with the agreement on the back. Once a teacher has checked your DuitNow receipt, the receipt is its last page.

One request can wait for a teacher at a time. When other students want the same instrument, the pages say how many, never who. An instrument that was approved and that nobody collected goes back to the others: the request then says **Not collected**, and nothing has to be paid.

Percussion, double basses and tubas stay at school: students see them, but cannot borrow them. Teachers can change which sections that are.

A student can only create a pending request for themselves. Students see stock and free instruments only, never who is borrowing what: that is in the committee area and the teachers' app. Old links such as `#/stock` and `#/form` still open the matching new page.

## Committee area

Members with a `committee_post` see **Committee** in the menu after signing in, at [#/committee](https://stso-inventory.vercel.app/#/committee). They get read-only tabs for Overview (what needs attention, overdue by class, how much of each section is out, requests and returns by month), Requests, On loan, the Loan register and Instruments, each with search, CSV export and print. The post is checked on every request, so removing it takes the page away at once.

### Case labels

**Case labels** makes stickers for the instrument cases. Each has the STSO crest on a black plate, the case number, the school office's phone number and a QR code that opens the instrument, for example `#/i/Violin-7`. At a competition, anyone can see whose case it is. Members who scan it see whether the instrument is free and can borrow it. Committee members also see who has had it. Someone who is not signed in sees that it belongs to the orchestra and where to hand it in. **Only STSO** makes a label without an instrument, for stands and boxes.

- **On a roll of stickers:** choose the size printed on the roll. **Print** opens the print window with one label on each page, at its true size, for a label printer that is connected to the computer. The small thermal printer prints only from its own phone app: save the labels as pictures there. The pictures are pure black and white, at 203 dots per inch and up to 48 mm wide. A PDF and an Excel list are there for apps that prefer them.
- **On A4 sticker sheets:** 21 or 8 on a sheet, from the browser's print window.
- **Only one:** open the instrument and press **Print its label**.

**Decide the final web address first** (`LABEL_SITE` in [web/js/labels.js](web/js/labels.js)): printed stickers cannot be changed. The phone number is `OFFICE` in [web/js/rules.js](web/js/rules.js). Print one label and scan it with a phone before printing the rest.

The committee PINs of the first website are not needed any more: they are deleted when its [old routes are closed](#putting-the-new-version-live).

## Manage loans as a teacher

On **Stock Dashboard**, select **Approve Requests**, **Hand Over**, **Return Instrument** or **Record Payment**. Each button shows its count and opens one list on the same page. **Approve** opens a window where the teacher signs for STSO. When several students want the same instrument, each request says who the others are and who asked first. **Not collected**, under **Hand Over**, frees an instrument that nobody came for. A partially collected request has only one fee. The existing APEX callback still applies the database rules. **Loan slips** finds the slip of any loan again, with its signatures and its payment receipt. **Club loans** records what another club borrows, for example a bass drum for the brass band's concert, with a signed slip for that club. **Instrument record** prints every instrument and the total worth for the files of the school and the club, or saves them as an Excel file. **Teachers' sign-in** is for phones, printed codes and start codes for colleagues, and **Activity** shows who did what, and when. **Emails** shows what students get by email, switches it on, and lists what went out. See the [teachers' guide](docs/TEACHERS_GUIDE.md).

Open **All Records** at the top left of the teacher dashboard for the full pages, including **Loan Register** and **Payments**. Select the availability count under **Manage instrument loans** or expand **Stock report** below the list for stock, store value and fees collected.

| Dashboard metric | What it counts |
|---|---|
| Free to Borrow | Instruments in Good or Fair condition with no open loan |
| Out on Loan | Approved instruments awaiting collection or return, including overdue items |
| Waiting Approval | Pending requests, each for one or two instruments |
| Overdue Loans | Instruments handed over and still out past their due date |

### Display and data freshness

- Choose **Light**, **Dark** or **Auto** and toggle **Larger Text** under **Display** on either homepage. Other teacher pages keep these controls in the expanded side menu. Auto follows the device theme. Each site remembers its own preferences. Committee tables print black on white.
- The teachers' app has a **Teachers** badge on its royal blue header. The student site uses gold buttons.
- If the database does not answer, the student site says **We can't reach the school's system right now** with a button to try again. No data is kept for reading offline, because every page needs a signed-in student. On the teachers' dashboard, **Refresh** asks for the stock report again. The task counts come with the To do list and work without it.

## DuitNow receipts

Sign in, open [My Request](https://stso-inventory.vercel.app/#/my-request) and find your approved unpaid request. Check the fee and confirm **SAM TET SYMPHONY** in your banking app before paying. Use your name, instrument and date as the transfer reference. Pay once per request. Upload a JPG or PNG showing the amount, date and reference, with account numbers and balances cropped out.

Use **Refresh status** to check the result. While a receipt is pending, wait for a teacher. If it is rejected, follow the teacher’s explanation and resubmit the corrected image. Check with a teacher before making any further payment.

In the [teachers’ app](https://oracleapex.com/ords/r/stso-inventory/stso-inventory/home), open **Record Payment** or **Return Instrument**, then **View receipt**. Match the transfer to the STSO bank statement before choosing **Verify & Mark paid**. If it does not match, choose **Reject receipt** and give a short reason without banking details. Review records the signed-in APEX account. A verified image is kept permanently and becomes the last page of the loan slip. A rejected one is deleted. A submitted receipt blocks the dashboard cash action for the same request.

## Deployment status

**Live since 29 December 2026:** release [fa443b7](https://github.com/MantouOP/STSO-Inventory/commit/fa443b7), with the sign-in colour themes on the student website since 30 December and two display corrections in the teachers' app since 31 December. The student website with the student login, signed loans, their printed slip, DuitNow receipts and the privacy notice, and the teachers' app with **Student logins**, the label scanner, damage reports and stock checks. New in this release: club loans, the instrument record, withdrawing a request, freeing what nobody collected, adding students and instruments from an Excel list, and filling in the MOE emails for their logins from a list. Emails to students are installed and switched off.

**Teachers must issue the first logins.** Nobody can use the student website without one. Before the first student signs a loan, a teacher reads the loan agreement (the last step of **Borrow** in the [demo](#try-it-without-oracle-demo-mode)): once somebody has signed, its words can only change as a new version. Then open **Student logins**, type each member's MOE email, press **Create logins for all filled rows**, print the slips and give each student only their own. A temporary password works for seven days. See [Sign in](#sign-in).

**Built and tested, not live yet:** the teachers' second sign-in step with the activity log, taking the made-up people out, and the official website with its own privacy notice. Until the second step is in, **Teachers' sign-in** and **Activity** in the teachers' app say that `22_teacher_sign_in.sql` is missing. [Putting the new version live](#putting-the-new-version-live) has the steps that are left.

The table at the top of [DEVLOG.md](DEVLOG.md#current-deployment--sync-status) says for each part what is where.

**Never run `run_all.sql` or `00_drop_all.sql` on the live database.** They delete every table with everything in it.

## Design

A loan belongs to one member. Each instrument on that loan has its own hand-over and return record in `LOAN_ITEM`. A single payment covers the loan.

```mermaid
erDiagram
    SECTION     ||--o{ INSTRUMENT : groups
    SECTION     ||--o{ MEMBER     : "belongs to"
    MEMBER      ||--o{ LOAN       : submits
    TEACHER     |o--o{ LOAN       : approves
    LOAN        ||--|{ LOAN_ITEM  : contains
    INSTRUMENT  ||--o{ LOAN_ITEM  : "lent in"
    LOAN        ||--o| PAYMENT    : "paid by"
    RENTAL_RATE ||--o{ PAYMENT    : prices

    SECTION {
        NUMBER section_id PK
        VARCHAR2 section_name UK
    }
    INSTRUMENT {
        VARCHAR2 instrument_code PK "e.g. Violin-1"
        NUMBER section_id FK
        VARCHAR2 brand
        VARCHAR2 serial_no UK
        NUMBER price_rm
        VARCHAR2 condition_grade "Good, Fair, Damaged, Written Off"
        VARCHAR2 remark
    }
    MEMBER {
        NUMBER member_id PK
        VARCHAR2 ic_no UK
        VARCHAR2 full_name
        VARCHAR2 class_name
        VARCHAR2 phone_no
        VARCHAR2 address
        VARCHAR2 attire_size "XS to XXL"
        VARCHAR2 committee_post "NULL = ordinary member"
        NUMBER section_id FK
    }
    TEACHER {
        NUMBER teacher_id PK
        VARCHAR2 full_name
        VARCHAR2 username UK
        VARCHAR2 email UK
        VARCHAR2 phone_no
    }
    LOAN {
        NUMBER loan_id PK
        NUMBER member_id FK
        NUMBER teacher_id FK "NULL while Pending"
        DATE request_date
        VARCHAR2 status "Pending, Approved, Rejected, Closed"
        DATE decision_date
        DATE due_date "last day of a month"
    }
    LOAN_ITEM {
        NUMBER loan_id PK, FK
        VARCHAR2 instrument_code PK, FK
        DATE borrow_date
        VARCHAR2 borrow_sign
        DATE return_date
        VARCHAR2 return_sign
        VARCHAR2 remark
    }
    PAYMENT {
        NUMBER payment_id PK
        NUMBER loan_id FK, UK
        VARCHAR2 rate_code FK
        DATE paid_date
    }
    RENTAL_RATE {
        VARCHAR2 rate_code PK
        NUMBER min_months
        NUMBER max_months
        NUMBER fee_rm
    }
```

## Files

See [How to run](#how-to-run) before executing any SQL. The database build, optional roles, REST API and interface deployments are separate steps.

| File | What it does | SQL type |
|---|---|---|
| `sql/00_drop_all.sql` | Drops STSO tables, views, procedures and package, permanently removing table data | DDL: DROP |
| `sql/01_create_tables.sql` | The 8 tables with primary, unique, CHECK and foreign keys | DDL: CREATE, ALTER |
| `sql/02_triggers.sql` | Business rules that need to look at other rows | PL/SQL triggers |
| `sql/03_views.sql` | Stock dashboard, loan register and read-only committee views | DDL: CREATE VIEW |
| `sql/04_sample_data.sql` | Sample sections, instruments, members, teachers, loans and payments | DML: INSERT; DDL: ALTER |
| `sql/05_daily_operations.sql` | Everyday jobs: register, request, approve, hand over, pay, return, close, reject, withdraw | DML: INSERT, UPDATE, DELETE |
| `sql/06_queries.sql` | 13 reports and searches for the user requirements | SELECT: joins, aggregates, nested queries |
| `sql/07_tests.sql` | 40 positive and negative tests with PASS/FAIL output | Testing |
| `sql/08_roles_dba_only.sql` | Teacher and committee roles and grants (needs DBA rights) | DCL: GRANT |
| `sql/09_rest_api.sql` | Package `stso_secure` (limits on wrong tries, random values, clean text), and the REST API of the first website: summary, stock, instruments, the borrowing form (`submit_request`), the My Request lookup and the committee sign-in (`stso_portal`). `24` closes those routes later | PL/SQL, ORDS |
| `sql/10_committee_tests.sql` | 19 tests for the committee sign-in, the member lookup and the limits on wrong tries. Optional, run after `09` | Testing |
| `sql/10_teacher_todo.sql` | Package `stso_todo` behind the To do list on the teachers' home page: approve, reject, hand over, not collected, mark paid and return, with plain error messages | PL/SQL package |
| `sql/12_payment_proofs.sql` | Receipt storage, fee checks, teacher review, student submission and status handlers | SQL / PL/SQL / ORDS |
| `sql/13_student_login.sql` | Student sign-in: `member_account`, `member_session`, `hash_setting`, package `stso_auth` (PBKDF2 passwords, lockouts, teacher actions) and the `auth/*` and `me/*` routes | SQL / PL/SQL / ORDS |
| `sql/14_login_tests.sql` | 46 tests for the student sign-in, and for withdrawing a request. Optional, run after `13` on sample data | Testing |
| `sql/15_loan_signature.sql` | Students, and a parent or guardian, sign the loan agreement on the website, and the teacher when approving: `loan_terms` (its words), `loan_agreement`, `loan_agreement_item`, `loan_agreement_parent`, `loan_agreement_teacher`, package `stso_sign`, and the `me/signature` and `me/parent-signature` routes. Optional, outside the 8-table design | SQL / PL/SQL / ORDS |
| `sql/16_store_checks.sql` | Damage reports, repairs and stock checks for the label scanner: `damage_report`, `stock_check`, `stock_check_item`, trigger `trg_damage_log`, package `stso_store`. Optional, outside the 8-table design | SQL / PL/SQL |
| `sql/17_sign_and_store_tests.sql` | 34 tests for `15` and `16`. Optional, run after both on sample data | Testing |
| `sql/18_club_loans.sql` | The sections that stay at school, and loans to other clubs: `school_only_section`, `club_terms`, `club_loan`, `club_loan_item`, triggers, package `stso_clubs`, and the view `v_open_items` again with what clubs have. Optional, outside the 8-table design. Run it again whenever `03` is run again | SQL / PL/SQL |
| `sql/19_club_tests.sql` | 19 tests for `18`. Optional, run after `16` and `18` on sample data | Testing |
| `sql/20_instrument_record.sql` | Who paid for an instrument and the year it came, for the instrument record: `instrument_origin`, package `stso_assets`. Optional, outside the 8-table design | SQL / PL/SQL |
| `sql/21_instrument_record_tests.sql` | 18 tests for `20`. Optional, run after `20` on sample data | Testing |
| `sql/22_teacher_sign_in.sql` | The teachers' second sign-in step and the logs: `teacher_access`, `teacher_code`, `teacher_start`, `teacher_device`, `teacher_pass`, `activity_log`, `error_log`, packages `stso_guard` and `stso_log`, and triggers on the 8 tables that ask for the step and write down every change. Optional, outside the 8-table design | SQL / PL/SQL |
| `sql/23_teacher_sign_in_tests.sql` | 82 tests for `22`. Optional, run after `22` on sample data | Testing |
| `sql/24_close_old_routes.sql` | Closes the ten routes of the first website, deletes the committee PINs, and lets browsers call the API only from the student website. Run it when the first students have signed in with their new login | ORDS |
| `sql/25_security_check.sql` | Looks at the live database, the app's settings, its files and its pages, and ends with a list of what is not right yet. Changes nothing | Report |
| `sql/26_emails.sql` | Emails to students about their loans and their login: `mail_setting`, `mail_out`, package `stso_mail` with every email in it, two triggers and an hourly job. Off until a teacher switches it on. Optional, outside the 8-table design | SQL / PL/SQL |
| `sql/27_email_tests.sql` | 53 tests for `26`. Optional, run after `26` on sample data | Testing |
| `sql/28_real_lists.sql` | Students and instruments from a list that a teacher pastes: package `stso_lists`. The IC number and the phone number of a member become optional. Optional, outside the 8-table design | SQL / PL/SQL |
| `sql/29_real_lists_tests.sql` | 45 tests for `28`. Optional, run after `28` on sample data | Testing |
| `sql/30_remove_samples.sql` | Takes the made-up people, their loans and, if wanted, the made-up instruments out of the database, and nothing else. Changes nothing until its first switch says TRUE. See [docs/REAL_LISTS.md](docs/REAL_LISTS.md#putting-it-live) | SQL / PL/SQL |
| `tests/` | Offline tests, run with `npm test` (see [Run the tests](#run-the-tests)): `model.test.mjs` (the `build()` checks on `fixtures/`), `receipt-status.mjs` (My Request receipts), `requests.test.mjs` (withdrawn, wanted by others, never collected), `password.test.mjs` (browser and `sql/13` password rules match), `sql-rules.test.mjs` (the SQL rules in `AGENTS.md`, and that the privacy notice tells the truth), `security.test.mjs` (the browser rules of both websites, code that slips into a page, pinned GitHub actions, no secret in the repository), `sign.test.mjs` (the signature pad and the words of the agreement), `slip.test.mjs` (the printed slips: two A4 pages, more with a payment receipt or many instruments, and readable), `clubs.test.mjs` (Club loans: the practice database refuses with the words of `sql/18`), `assets.test.mjs` (the instrument record: its sums, its pages and its Excel file), `buttons.test.mjs` (presses every kind of button in both apps; none may do nothing), `scan.test.mjs` (the scanner's QR reader, on simulated photos), `stage-labels.test.mjs` (seating plan, charts, QR codes, offline file list), `labels.test.mjs` (labels for the small printer), `find-remind.test.mjs` (the return date for a phone's calendar, with its two reminders), `website.test.mjs` (the official website's words, facts and files), `website-pages.test.mjs` (every page of the official website in a real browser, in each language, from 320 to 1600 px wide), `e2e-demo.test.mjs` (the student site in a real browser, on demo data), `e2e-teachers.test.mjs` (the teachers' CSS and JS on `teachers/`, a practice copy of APEX page 1), `e2e-sign-in.test.mjs` (the teachers' second sign-in step, Teachers' sign-in and Activity), `emails.test.mjs` and `e2e-emails.test.mjs` (every email, and the Emails screen), `lists.test.mjs`, `e2e-lists.test.mjs` and `e2e-logins.test.mjs` (how a list from Excel is read, the screen Add a list, and MOE emails from a list), and `install.test.mjs` (the files in `install/` are made from what the repository has now) | Testing |
| `tests/oracle/` | `run.sh` builds the whole database on a real, throw-away Oracle and runs every SQL test. It presses every button, sends every form, follows every email from the click to the mail server (`mail_tests.sql`), and plays the attacker on every route and every teacher job (`attack_tests.sql`). APEX, ORDS and the mail server are stand-ins (`stubs.sql`) | Testing |
| `.github/workflows/tests.yml` | Runs every test on GitHub for each push and pull request (free) | Testing |
| `.github/workflows/oracle.yml` | Runs `tests/oracle/run.sh` on GitHub whenever the SQL changes (free, no password needed, cannot reach the live database) | Testing |
| `.github/workflows/codeql.yml`, `.github/dependabot.yml` | GitHub's own code scanning, on every push and every Monday, and a monthly reminder when a test tool or a GitHub action has an update | Testing |
| `SECURITY.md` | How to report a security problem privately | Docs |
| `run_all.sql` | Runs 00 to 07 in one go | |
| `install/database.sql` | The scripts `09` to `28` that a new version needs, in one file for SQL Workshop. It stops at the first error and says where. Made by `npm run build` | SQL / PL/SQL / ORDS |
| `install/app-files.zip` | Every file for Static Application Files, also `stso.min.css`. APEX unpacks it. Made by `npm run build` | |
| `install/way-back.sql` | The packages and routes of the version that is live now, to undo `database.sql`. Made by `npm run build`, with `install/way-back-first.sql` in front | SQL / PL/SQL / ORDS |
| `install/build.mjs` | Makes those three (see [How the teachers' app is put together](#how-the-teachers-app-is-put-together)) | |
| `apex/stso-teachers.js` | Teacher dashboard task tiles, live counts, receipts, signatures on the request cards, the window to sign in when approving, the **Student logins** panel and Larger Text control | |
| `apex/stso-scan.js` | The label scanner for teachers: reads the QR with the camera, then hands over, takes back, reports damage, records repairs and counts the store. Loaded only when somebody presses **Scan a label**. See [docs/SCANNER.md](docs/SCANNER.md) | |
| `apex/stso-slip.js` | The loan slip and the reports on STSO's letterhead, ready to print. The same file as `web/js/slip.js`: copy it after every change (a test checks it) | |
| `apex/stso-sign.js` | The box to sign in. The same file as `web/js/sign.js`, copied the same way | |
| `apex/stso-records.js` | **Loan slips**: finds the slip of any loan again. Loaded only when somebody opens it | |
| `apex/stso-clubs.js` | **Club loans**: lends to other clubs, takes back, and chooses which sections stay at school. Loaded only when somebody opens it. See [docs/CLUB_LOANS.md](docs/CLUB_LOANS.md) | |
| `apex/stso-assets.js` | **Instrument record**: every instrument and the total worth, on paper or as an Excel file, and who paid for what. Loaded only when somebody opens it. See [docs/INSTRUMENT_RECORD.md](docs/INSTRUMENT_RECORD.md) | |
| `apex/stso-files.js` | Writes the Excel file in the browser. The same file as `web/js/files.js`, copied the same way | |
| `apex/stso-guard.js` | The window for the second sign-in step, **Teachers' sign-in** and **Activity**. Loaded only when it is needed. See [docs/TEACHER_SIGN_IN.md](docs/TEACHER_SIGN_IN.md) | |
| `apex/stso-mail.js` | **Emails**: what students get and when, each email as it arrives, a test, and what went out. Loaded only when somebody opens it. See [docs/EMAILS.md](docs/EMAILS.md) | |
| `apex/stso-lists.js` | **Add a list**: many students or instruments at once, pasted from Excel. **Student logins** uses it for a list with MOE emails. Loaded only when somebody opens it. See [docs/REAL_LISTS.md](docs/REAL_LISTS.md) | |
| `apex/stso-qr.js` | Draws the square that connects a phone. The same file as `web/js/qr.js`, copied the same way | |
| `apex/stso.css` | The teachers' app styles for the Universal Theme, including the theme picker and page transitions. The app loads the shorter `stso.min.css`, which `npm run build` makes from it | |
| `web/stso-theme.js` | Shared Light, Dark and Auto control for the student site and teacher app | |
| `web/` | The public website: plain HTML, CSS and JavaScript modules with no build step, deployed on Vercel. Every page needs a signed-in student | |
| `website/` | The official STSO website in English, Chinese and Malay: a stage the visitor can conduct, the orchestra's story, its awards as music, past concerts, a map for concert visitors, how to join and how to support the orchestra. No database and no build step. The committee edits `content.js`, `shows.js` and `awards.js` in `website/js/` | |
| `web/js/` | `main.js` (router), `shell.js` (header, footer, tab bar), `api.js` (session, sign-in and `me/data`), `idle.js` (signs out a page that nobody uses), `model.js` (loan states and checks), `rules.js` (fees and return months), `password.js` (the student password rules, same as `sql/13`), `agreement.js` (the loan agreement, same words as `sql/15`), `signform.js` and `sign.js` (signing it, and the signature pad), `slip.js` (the printed slip, same as `apex/stso-slip.js`), `stage.js` (curtain, spotlight, gold dust; off unless turned on under Display), `plan.js`, `seating.js` and `stagebox.js` (the seating plan), `chart.js` (committee charts), `labels.js` and `qr.js` (case labels), `files.js` (Excel files, same as `apex/stso-files.js`), `app.js` (installing and the no-internet notice), `demo.js` and `demo-data.js` (demo mode, see below), `pages/*.js` (one file per page, including `login.js`) | |
| `web/css/` | `tokens.css` (colours, fonts, sizes for both themes), `base.css`, `components.css`, `pages.css`, `committee.css`, `print.css` | |
| `web/sw.js`, `web/manifest.webmanifest`, `web/vercel.json` | Let phones install the site and open it without a signal (only the site's own files are kept, never data), and the security headers Vercel sends | |
| `DEVLOG.md` | Progress log, deployment sync status across Git / Oracle APEX / Vercel, and detailed changelogs | Docs |
| `AGENTS.md` | Shared invariants, Oracle/ORDS gotchas, and handoff checklist for teammates and AI agents (also referenced by `CLAUDE.md`) | Docs |
| `docs/TEACHERS_GUIDE.md` | Guide for teachers: signing in, each button on the To do list, and the label scanner | Docs |
| `docs/TEACHER_SIGN_IN.md` | The teachers' second sign-in step and the logs: how to put them live, the rules, and their contract with the database | Docs |
| `docs/LOGIN_API.md`, `docs/LOGIN_PLAN.md` | The student login: its contract with the database, and why it works this way | Docs |
| `docs/BRAND_TOOLKIT.md` | Colours, type, words and pictures of both websites and the teachers' app | Docs |
| `docs/TEAM_DISCORD_SETUP.md` | How teammates connect their AI agents to the project's Discord | Docs |
| `docs/SCANNER.md` | How the label scanner works, and its contract with the database | Docs |
| `docs/CLUB_LOANS.md` | What stays at school, how loans to other clubs work, and their contract with the database | Docs |
| `docs/INSTRUMENT_RECORD.md` | What the instrument record counts, its two papers, and its contract with the database | Docs |
| `docs/EMAILS.md` | Emails to students: which ones, how to try them and put them live, the rules, how to change the words, and their contract with the database | Docs |
| `docs/REAL_LISTS.md` | How the school's own lists come in and the made-up people go: the steps, how a list is read, the rules, and their contract with the database | Docs |
| `docs/research/` | Research on production loan systems (CutTime, Cheqroom, Shelf, Snipe-IT, Koha and others) and a prioritised roadmap for STSO. Start with [`docs/research/README.md`](docs/research/README.md) | Docs |

## How to run

### Preview the student website

From the repository root, serve the static files with Python 3.7 or later. No build step is required.

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory web
```

Open [the local preview](http://127.0.0.1:8000/). If Python is installed as `python3` or `py -3`, use that command in place of `python`.

**The local preview uses the live API by default.** You need a real login to get past the sign-in screen, and sending a request creates a real pending request. For isolated testing, set `API` in [web/js/api.js](web/js/api.js) to your test ORDS base URL, including the trailing slash.

To publish the student site, run `vercel deploy --prod` from `web/` with the STSO Vercel project linked. When you add, rename or remove a file in `web/js/` or `web/css/`, update the list in `web/sw.js` too (a test checks it).

### The official STSO website

`website/` is its own site with its own address: Home, Our story, Concerts, Join and Support us, in English, Chinese and Malay, with a privacy notice and the credits. Run `npm run demo` and open <http://localhost:8082/>, or add `?draft` to see what is still missing and which facts need checking.

| To change | Edit |
|---|---|
| The next concert, news, where to park, how to join, practice times, contact details, sponsors to thank, recordings, photos | [website/js/content.js](website/js/content.js) |
| Past concerts and the colours of their stage lights | [website/js/shows.js](website/js/shows.js) |
| Competition results | [website/js/awards.js](website/js/awards.js) |
| Chinese and Malay words (the English is in the pages) | [website/js/words.js](website/js/words.js) |
| The bar at the top and the footer | Every page in `website/`: they are the same on all of them (a test checks it) |

Anything left as `null` is hidden or described honestly ("The date isn't set yet"). After a change, run `npm test`: it finds missing translations, missing photos and text that no longer fits.

- **Where the facts come from:** the orchestra's 2024 draft website, its public Instagram posts and articles in The Star, linked on the page. The founding year, 2006, is in [Sin Chew Daily](https://perak.sinchew.com.my/news/20230525/perak/4703952) of 25 May 2023. What came before and after it is also in the school's magazines of 2004 to 2010, which former students keep at [sam-tet-alumni.com](http://sam-tet-alumni.com/), and in slides the orchestra shared in 2011. Some facts still disagree, such as the award totals. `?draft` lists those.
- **Before you come:** the advice on parking, doors, dress and tickets on the Concerts page comes from the orchestra's own guides for its 2025 and 2026 concerts. When the next concert is filled in, the page gives the time its doors open, and leaves the map out if the concert isn't at the school.
- **Support us** shows what sponsors and donors pay for, and helps a visitor to write the first message, which they send themselves on Instagram, Facebook or by email. The site takes no payments and asks for no bank details. Sponsors who agree to be named go in `sponsors` in `content.js`; until then that part of the page stays hidden. With an `email` in `content.js`, a button for it appears by itself, with the message filled in.
- **The map** is drawn by the page itself from [OpenStreetMap](https://www.openstreetmap.org/copyright) data saved in `website/js/streets.js`, so no map company sees who visits. The hall's place in the school comes from the [school's own plan](https://sites.google.com/moe-dl.edu.my/smjk-sam-tet/profil-sekolah/pelan-sekolah). The data's licence (ODbL) asks for the credit under the map: keep it.
- **Photos:** they come from the draft website and the orchestra's Instagram. This repository is public, so the players' faces are blurred. Clear faces need the school's and the parents' permission first.
- **Music:** Beethoven's "Ode to Joy", played by the browser, so there is no recording to license. The concert recordings are the orchestra's own YouTube videos, which load only after a visitor presses play.
- **Privacy:** there are two notices, one for visitors ([website/privacy.html](website/privacy.html)) and one for members who borrow ([web/js/pages/privacy.js](web/js/pages/privacy.js), at `#/privacy` on the loan website, open to everybody). When something changes in what is kept about a person, who sees it or for how long, change the notice in all its languages, and its date.
- **Before publishing:** the committee checks the `?draft` list, a teacher reads both privacy notices and the Support us page, the school agrees to the photos, and someone who speaks each language reads the Chinese and Malay. Then create a second Vercel project with `website/` as its folder. For link previews on WhatsApp and Facebook, change `og:image` in every page to the full address.

### Try it without Oracle (demo mode)

Add `?demo` to the address, for example `http://127.0.0.1:8000/?demo`. The whole site then runs on made-up members and loans kept in your browser. Nothing is sent to the school's database, so anyone can try every screen without an account:

- Sign in with one of the **Try a demo account** buttons: a student with an overdue trumpet, a committee member, or a new student with a temporary password.
- The yellow bar at the top has **Teacher's next step**, which plays the teacher's part for the signed-in student's newest request, one step per press (approve and sign, check the DuitNow receipt, hand over, take the instrument back), and **Reset demo**.
- Demo mode never turns on at `stso-inventory.vercel.app`, so a shared link cannot confuse students.

With Node installed, `npm run demo` starts three local servers: the student site at <http://127.0.0.1:8080/?demo>, the official website at <http://localhost:8082/> and a practice copy of the teachers' home page at <http://localhost:8081/tests/teachers/>. It has the real `apex/stso.css`, `apex/stso-teachers.js` and button script of `sql/10`, on made-up requests kept in the page: approve, hand over, mark paid and take back really change the list, and **Start again** puts everything back. Its **Scan a label** button works too: allow the camera, then hold up a label from **Committee → Case labels** in the student demo, on another phone or on paper. Browsers allow the camera only on `https` and on `localhost`.

### Run the tests

The tests need Node 22 and no network or Oracle account. Once per computer:

```sh
npm install
npx playwright install chromium
```

Then, from the repository root:

```sh
npm test
```

This checks the loan logic, the password rules, the SQL rules in `AGENTS.md`, the security rules, and all three sites in a real browser (text sizes, tap sizes, colours and an accessibility scan with axe). It takes a few minutes. Without Playwright, the browser tests are skipped with a note. GitHub runs the same tests on every push (the **Actions** tab).

After a change in `sql/`, in `apex/` or in one of the files of `web/` that the teachers' app uses, run `npm run build` first. It makes the files in `install/` again.

The SQL tests need a real Oracle, so GitHub starts an empty one, builds everything in it, tests it and throws it away (**Database tests** in the same tab, about 3 minutes). With Docker you can do the same on your own computer:

```sh
bash tests/oracle/run.sh
```

### Build and test the sample database

> **Warning**
>
> Use a disposable Oracle schema. [run_all.sql](run_all.sql) starts with [00_drop_all.sql](sql/00_drop_all.sql), which drops and purges the STSO tables and their data. Do not run a full rebuild on the live inventory.

- **SQL Developer** — Open `run_all.sql` and press **F5** (Run Script).
- **SQLcl or SQL*Plus** — Run `@run_all.sql` from the repository root.
- **APEX SQL Workshop or FreeSQL** — Run scripts `00` through `07` from [sql/](sql/) individually in numeric order.

[07_tests.sql](sql/07_tests.sql) expects the sample data and operations from scripts `04` and `05`. Each test rolls its changes back to a savepoint. Oracle can still consume identity values during rolled-back inserts. Check the server output for each PASS or FAIL and the final totals. A successful run ends with `Result: 40 passed, 0 failed`.

### Optional roles and REST API

- [08_roles_dba_only.sql](sql/08_roles_dba_only.sql) creates teacher and committee roles. It requires DBA privileges on Oracle XE. Skip it in APEX and FreeSQL.
- [09_rest_api.sql](sql/09_rest_api.sql) requires a REST-enabled schema with the tables, triggers and views from scripts `01` through `03`. Run it separately after the sample build to install the API. Its tables are made only if they are missing, so running it again loses nothing.
- The scripts from `10_teacher_todo.sql` on build on each other in the order of their numbers. None of `08` to `30` is part of `run_all.sql`. On a **test schema** with the sample data, each one that adds something has a script with its tests:

  | Run | then the tests | which end with |
  |---|---|---|
  | `09` | `10_committee_tests.sql` | `Result: 19 passed, 0 failed` |
  | `10_teacher_todo.sql`, `12`, `13` | `14` | `Result: 46 passed, 0 failed` |
  | `15`, `16` | `17` | `Result: 34 passed, 0 failed` |
  | `18` | `19` | `Result: 19 passed, 0 failed` |
  | `20` | `21` | `Result: 18 passed, 0 failed` |
  | `22` | `23` | `Result: 82 passed, 0 failed` |
  | `26` | `27` | `Result: 53 passed, 0 failed` |
  | `28` | `29` | `Result: 45 passed, 0 failed` |

  GitHub does all of this by itself on every change (**Database tests**). Never run the test scripts on the live database.

The live Oracle REST Data Services (ORDS) base URL is `https://oracleapex.com/ords/stso-inventory/api/`.

The website uses these routes. Every POST is a URL-encoded form, so browsers send no CORS preflight. Exact fields and answers are in [docs/LOGIN_API.md](docs/LOGIN_API.md).

| Endpoint | Purpose |
|---|---|
| `POST auth/login` | `email`, `password`, `remember` → a session token, or 401 / 410 expired / 423 locked with `locked_seconds` |
| `POST auth/change-password` | `token`, `old`, `new` → a new token; other sessions end |
| `POST auth/logout` | `token` → ends the session, or with `everywhere=1` every session of this member |
| `POST me/data` | `token` → the member, summary, stock, instruments and their own requests; holders, prices and the loan register for committee members |
| `POST me/request` | `token`, `codes` (one or two comma-separated codes), `due_month` (YYYY-MM), `remark`, and with `15` installed the signed agreement (`terms`, `agree`, `signature` or `typed_name`, and the `parent` fields) → a pending request |
| `POST me/withdraw` | `token`, `loan_id` → takes back a request that no teacher has answered yet |
| `POST me/signature` | `token`, `loan_id` → everything on the slip of the student's own request (`15`) |
| `POST me/parent-signature` | `token`, `loan_id`, `terms`, `parent_name`, `parent_relation`, `parent_signature`, `parent_agree` → a parent or guardian signs later (`15`) |
| `POST me/payment-proof` | `token`, `loan_id`, `amount_rm`, `reference_note`, `receipt_data` → a DuitNow receipt for review |

`GET summary`, `GET stock`, `GET instruments`, `GET loans`, `POST request`, `POST status`, `POST payment-proof` and `committee/*` belong to the first website. Nothing new uses them, and [24_close_old_routes.sql](sql/24_close_old_routes.sql) closes them.

No endpoint returns IC numbers, phone numbers or addresses.

### How the teachers' app is put together

The [apex/](apex/) directory has the styling and the scripts for Oracle APEX app **166554**. Its pages and navigation are managed in App Builder, and this repository has no export of them.

**Its files come as one zip**, [install/app-files.zip](install/app-files.zip): every file of [apex/](apex/), and [stso-theme.js](web/stso-theme.js), [sam-tet.webp](web/sam-tet.webp), [stso-mark.png](web/assets/stso-mark.png) and [archivo.woff2](web/assets/fonts/archivo.woff2) from `web/`. `npm run build` makes it, and with it `stso.min.css`, which is `stso.css` without its comments and line breaks. So nobody has to save `stso.css` in the editor of APEX any more. After a change in `apex/`, in one of those four files or in `sql/`, run `npm run build` and commit what it writes: a test fails until then.

The app itself needs this once. It is done on the live app:

1. **Shared Components → Static Application Files** holds the files of the zip, all at the root.
2. **User Interface Attributes → CSS → File URLs** has `#APP_FILES#stso#MIN#.css`, which loads `stso.min.css`.
3. **JavaScript → File URLs** has these two lines, in this order. `stso-teachers.js` loads every other script when somebody needs it, so none of them belongs here.

   ```text
   #APP_FILES#stso-theme.js
   #APP_FILES#stso-teachers.js
   ```

4. The hero of the Stock Dashboard has the class `stso-hero-photo`. The script replaces it when the To do list is ready.
5. Above the stock report there is a **Dynamic Content** region named `To do`, with Static ID and HTML DOM ID `todo` and the PL/SQL Function Body `RETURN stso_todo.render;`, and an **Ajax Callback** process named `TODO_ACTION` with the code `stso_todo.ajax;`. Everything the app does goes through these two: a new screen needs no new page and no new process.

A teacher's name appears by itself: from their start code with the [second sign-in step](docs/TEACHER_SIGN_IN.md), and without it when their APEX username is the email on the Teachers page.

## Putting the new version live

**Done on 29 December 2026 with `fa443b7`:** steps 1, 2, 3 and 5. **Left, in this order:** 4, 6, 7 and 8. Make a new copy before you go on, as in step 1: the earlier ones have the data from before. [#19](https://github.com/MantouOP/STSO-Inventory/pull/19), which corrects `22`, is merged. Step 3 was done again on 31 December for [#23](https://github.com/MantouOP/STSO-Inventory/pull/23).

The steps start from release `208b8b6`, which was live before. Do them in this order, and go on only when a step has worked. The website and the teachers' app keep working in between, and no login, loan or signature is lost. If something goes wrong, there is [a way back](#the-way-back) for each step.

**Student logins do not have to wait for this.** Logins, passwords and slips that teachers hand out before it stay good.

**Before step 2, a teacher reads** the conditions for club loans (`C1` in [18_club_loans.sql](sql/18_club_loans.sql)) and the privacy notice (`#/privacy`). Once a club has signed, its conditions can only change as a new version.

1. **Keep a copy.** Keep the files where only the people in charge can open them, never in this repository.
   - App Builder > application 166554 > Utilities > Manage Backups > **Create Backup**. With this one the app is back in a minute.
   - App Builder > application 166554 > Export / Import > **Export**: the same as a file.
   - SQL Workshop > Utilities > Data Workshop > **Unload Data**, one table after the other: mark all its columns, tick **Include Column Names**. `MEMBER`, `MEMBER_ACCOUNT`, `TEACHER`, `INSTRUMENT`, `LOAN`, `LOAN_ITEM` and `PAYMENT` matter most. APEX leaves the DuitNow receipts out of these files.
2. **Database.** SQL Workshop > SQL Scripts > **Upload** > [install/database.sql](install/database.sql), then **Run** in its line and **Run** again. After about 10 seconds the page of results says `Statement processed.` in both lines.
   - It is ten scripts in one, and it stops at the first error. The line then says `STOPPED`, in which script, and what Oracle says. Copy that, and go [back](#the-way-back). The file can be run again at any time.
   - Until step 3 is done, the teachers' app does not show the store value and the fees collected.
   - SQL Workshop takes no second script with the same name: delete the old one in its list first.
   - If oracleapex.com says *This site is experiencing technical difficulty* after **Run**, wait ten minutes and look at the results of the script before you run it again. It goes on without the page.
   - If the file is too big for the workspace, run the ten scripts one by one. Its first lines name them in their order.
3. **Teachers' app.** App Builder > application 166554 > Shared Components > Static Application Files > **Create File** > [install/app-files.zip](install/app-files.zip) > **Create**. Leave **Unzip File** on. The 18 files take the place of the old ones, and nothing has to be saved in the editor any more. Look at the four lists, **All Records** and the stock report, in Light and in Dark.
4. **Second sign-in step.** Choose a moment when no teacher is working, and follow [docs/TEACHER_SIGN_IN.md](docs/TEACHER_SIGN_IN.md#putting-it-live): `22_teacher_sign_in.sql`, the start codes, the authorization scheme. Then run [25_security_check.sql](sql/25_security_check.sql), choose **Detail** on the page of results and press **Go**. The last lines are **the one list** of everything in the app and the workspace that is not right yet, and where it is. Work through it and run it again, until only these are left: the made-up students (step 7), the old routes and who may call them (step 8), and teachers who have not used their start code.
5. **Website.** Deploy `web/` to Vercel ([how](#preview-the-student-website)). Open the privacy notice, then sign in as a student.
6. **Emails.** Follow [docs/EMAILS.md](docs/EMAILS.md#putting-it-live): two tests, then switch them on. This can wait, everything else works without it.
7. **Real students and instruments.** Follow [docs/REAL_LISTS.md](docs/REAL_LISTS.md#putting-it-live): `30_remove_samples.sql` takes the made-up people out, and the school's lists come in, also the one with the MOE emails for the logins. Real students who were added by hand before stay, with their logins and loans.
8. **Close the old routes** when the first students have signed in. Run `24_close_old_routes.sql`, then `25` again: now nothing should be left. Neither the website nor the teachers' app uses those routes any more. If the website has a new address by then, add it to `c_websites` in `24` first.

### The way back

Take back what was done last first, and only as much as you need. **For all of `208b8b6` again:** the lines 5, 3 and 2, in this order. No loan, login or signature is lost, and the new tables and columns can stay. Never use `run_all.sql` or `00_drop_all.sql` for this.

| Step | How to go back | What stays |
|---|---|---|
| 8 | Not needed: `208b8b6` does not use the old routes either | The committee PINs are gone |
| 7 | [A wrong list](docs/REAL_LISTS.md#the-way-back) can go out again. What `30` took out is only in the copy of step 1 | Everything else |
| 6 | In the teachers' app: **All Records > Emails > Switch emails off** | The list of what went out |
| 5 | Vercel > the project > **Instant Rollback** on the tile Production Deployment > the deployment before > **Continue** > **Confirm Rollback**. The next deployment then goes live only through **Manage** on the same tile. Or deploy `web/` of `208b8b6` again | Everybody stays signed in |
| 4 | Shared Components > Security Attributes > Authorization Scheme > **- No application authorization required -** > **Apply Changes**. Then in SQL Workshop > SQL Commands: `DROP PACKAGE stso_guard;` | Phones, codes and both logs |
| 3 | Utilities > Manage Backups > the menu at the end of the line from step 1 > **Restore** > **Restore Application**. Or with the file: Export / Import > **Import** > the file > **Reuse Application ID 166554** > **Import Application** > **Replace Application**. Both take back step 4 in the app too. If `22` was run, go on with line 2 at once: until then no list opens | Every teacher's password |
| 2 | Run [install/way-back.sql](install/way-back.sql) like `database.sql`. It refuses while the app still asks for the second step. If `24` was run, run it once more afterwards | Every table, column and line |

**In again later:** steps 2 and 3, then `22` and the scheme. Nobody needs a new start code.

## Keeping it safe

No system is impossible to break into. This one has several locks, one behind the other, so that one mistake is not enough. The settings below and the monthly look keep it that way.

### What protects what

| Where | What |
|---|---|
| Students | A password of their own of at least 12 characters, kept only as a slow hash. A wait after 5 wrong tries, the same for an email without a login. Each sees only their own requests. Every device can be signed out at once |
| Teachers | The APEX password, then a code from a phone or a printed page. Without the code no list shows, no button works and no record can be changed |
| What was done | A log of every sign-in, every action and every changed record, with the name and the time. Nobody can edit it, also not in SQL Workshop |
| The open routes | Each checks the session at every call. None returns an IC number, a phone number or an address. Text from people is cleaned, wrong tries are limited, and an error never shows the words of the database |
| Emails | They go only to the address that a student has signed in with, and never contain a password, an IC number or a phone number of a person. A student hears by email when their password was changed |
| In the browser | Only the site's own files run, the student website talks only to its own database address, and no other page can put ours in a frame ([web/vercel.json](web/vercel.json)) |
| Every change to the code | GitHub builds the database, then tries over 130 attacks on every route and every teacher job, scans the code, and refuses secrets ([tests/oracle/attack_tests.sql](tests/oracle/attack_tests.sql), [tests/security.test.mjs](tests/security.test.mjs)) |

### Accounts

| Account | Who has it | How |
|---|---|---|
| Oracle workspace `stso-inventory` (App Builder, SQL Workshop) | Two people at most | It can change everything, so it needs a long password that is used nowhere else, in a password manager |
| Teachers' app | Every teacher has their own, never a shared one | In **Manage Users and Groups**, an account that is neither administrator nor developer |
| GitHub, Vercel, Discord, and the email behind each | Whoever works on the project | With two-factor sign-in switched on |

When somebody leaves: **Teachers' sign-in > Turn off** in the teachers' app, delete the APEX account, and take them off GitHub and Vercel.

### Settings in Oracle APEX, once

[25_security_check.sql](sql/25_security_check.sql) compares all of these with the live app and lists the ones that are not right, so nobody has to go through the table by hand.

App Builder > application 166554 > Shared Components > **Security Attributes**:

| Setting | Value |
|---|---|
| Authorization Scheme | `Second sign-in step` ([how to make it](docs/TEACHER_SIGN_IN.md#putting-it-live)), with **Run on Public Pages** off |
| Rejoin Sessions, Deep Linking | Disabled |
| Maximum Session Length in Seconds | `28800` (8 hours) |
| Maximum Session Idle Time in Seconds | `3600` (1 hour) |
| Session State Protection | Enabled |
| Cache (Browser Security) | Disabled, so that the Back button shows nothing after signing out |
| Embed in Frames | Deny |
| HTML Escaping Mode | Extended |
| Runtime API Usage | Nothing ticked |

In the workspace: **Administration > Manage Service > Set Workspace Preferences > Account Login Control**: switch on locking, with at most 5 wrong tries. In **SQL Workshop > RESTful Services**, *Enabled Objects* has to be empty: a table that is listed there is open to everybody.

### Settings on GitHub, once, by the owner of the repository

- **Settings > Rules > Rulesets**, for the default branch: require a pull request and the check `test` (of the workflow Tests), block force pushes and restrict deletions. Leave `Database tests` out of the required checks: it only runs when the SQL changes, but never merge while it is red.
- **Settings > Advanced Security** (it was called Code security): switch on private vulnerability reporting, Dependabot alerts, secret scanning and push protection. The code scanning starts by itself.

### Once a month, about 10 minutes

1. Run `sql/25_security_check.sql` and do what the list at its end says.
2. In the teachers' app, open **All Records > Activity**. Is there something nobody remembers doing? Look at **Errors** too.
3. On GitHub, look at the **Security** tab and at the pull requests of Dependabot.
4. Keep a copy, as in step 1 of [Putting the new version live](#putting-the-new-version-live).

### When something happened

| What | Do this |
|---|---|
| A phone with the codes is lost | Sign in with a spare code, then **Teachers' sign-in** connects the new phone. No spare code left: another teacher gives a new start code |
| Somebody knows a student's password | **Student logins > Reset password**. That ends every session too |
| Somebody may know a teacher's password or codes | Another teacher presses **Teachers' sign-in > Turn off**. Change the APEX password, give a new start code, and look at **Activity** |
| The workspace password got out | Change it at once. Run `25`, look at who has an account, and run `02_triggers.sql`, `install/database.sql` and `22_teacher_sign_in.sql` again: that puts every package and rule back as it was |
| Something strange that does not stop | App Builder > application 166554 > Shared Components > Application Definition, under Availability: Status **Unavailable**. SQL Workshop > RESTful Services > the module `stso.api`: **Is Published** off. Nobody gets in or reads anything until both are back on |
| Data of students got out | Close both as above. Write down what, when and how you noticed. Tell the school's principal the same day: the school decides who has to be told, and how fast. Under the PDPA that can be within 72 hours |

## Where each business rule is enforced

| Rule | Enforced by |
|---|---|
| BR1 unique code, one section | `pk_instrument`, `fk_instrument_section` |
| BR2 each instrument has its own price | `price_rm NOT NULL`, `ck_instrument_price` |
| BR3 brand and condition, optional remark | `brand NOT NULL`, `ck_instrument_cond` |
| BR4 one profile per member | `uq_member_ic`, `ck_member_ic`, `ck_member_attire` |
| BR5 teachers change data, committee views only | `03_views.sql` (`WITH READ ONLY`), `08_roles_dba_only.sql` |
| BR6 1–2 instruments per request, at most 2 held | `check_loan_rules` (errors -20001, -20003, -20005) |
| BR7 one teacher approves or rejects; Pending until then | `ck_loan_decision`, `trg_loan_rules` (error -20008) |
| BR8 one open loan per instrument, usable condition only | `check_loan_rules` (errors -20002, -20004) |
| BR9 up to 1 year, due on the last day of a month | `ck_loan_due_last_day`, `ck_loan_due_range` |
| BR10 borrow and return date with signature | `ck_item_borrow_signed`, `ck_item_return_signed`, `ck_item_return_after`, `check_loan_rules` (errors -20006, -20007) |
| BR11 rent once, pay once: RM 10 under 3 months, RM 20 up to 1 year | `uq_payment_loan`, `trg_payment_rules` (errors -20009 to -20011) |

An instrument is **open** when it is on an `Approved` loan and has no return date. The triggers use compound triggers to avoid Oracle's "mutating table" error (ORA-04091).

## Error codes from the triggers

| Code | Meaning |
|---|---|
| -20001 | More than 2 instruments on one request |
| -20002 | Instrument is not in usable condition |
| -20003 | Approving a request with no instruments |
| -20004 | Instrument is already on another open loan |
| -20005 | Member would hold more than 2 instruments |
| -20006 | Instrument handed over before approval or before decision date |
| -20007 | Closing a loan while an instrument is still out |
| -20008 | Invalid status change, deletion of a non-pending loan, or a prohibited edit to a closed or rejected loan item. Remark-only edits are allowed. |
| -20009 | Payment for a loan that is not approved |
| -20010 | Payment rate does not match the loan length |
| -20011 | No rate band covers the loan length |

With the optional `18_club_loans.sql` there are two more: -20601 (the instrument stays at school) and -20602 (another club has it). With `22_teacher_sign_in.sql`, a change on the record pages without a sign-in code is refused with -20801, and a change to the activity log with -20820.

## Sample data

All names, IC numbers, phone numbers and e-mails in `04_sample_data.sql` are made up. The dates follow the 2026 school year. Results that depend on today's date, such as overdue loans, change depending on when you run the queries. [30_remove_samples.sql](sql/30_remove_samples.sql) takes these rows out again when the school's own lists come in.

## Credits

Built free of charge by a team of Universiti Malaya undergraduates. Chew Wei Jian, a former member of the orchestra, started the project, and Emmanuel Heng Zi Teng built it together with Wei Jian. It is the team's own volunteer work and not a project of the university. The same words are in the footer of both websites and of the teachers' app, and on [website/credits.html](website/credits.html) (a test checks the names).

The name, crest, photos, posters and recordings belong to the orchestra, to SMJK Sam Tet or to the people who made them. The typeface is Archivo by Omnibus-Type, under the SIL Open Font License. The map uses data © OpenStreetMap contributors.

### The course project

It began as the WIA2001 Database project of this group. The Credits page names all six (a test compares the two lists):

- Emmanuel Heng Zi Teng
- Chew Wei Jian
- Ku Jian Cheng
- Lee Zi Ying
- Ammar Rusyaidi
- Samio Ayman
