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

[Database design](#design) · [How to run](#how-to-run) · [Business rules](#where-each-business-rule-is-enforced) · [Deployment status](#deployment-status)

## Sign in

Every student signs in before using the website, with their MOE (DELIMa) email ending in `@moe-dl.edu.my`.

1. A teacher creates the login in the teachers' app (**Student logins**) and hands the student a printed slip with a temporary password such as `KM7Q-4RTP`. It works for 7 days, and case, spaces and hyphens do not matter.
2. The first sign-in asks the student to choose their own password: at least 12 characters, not the temporary password, not their email, and not an easy guess such as `orchestra2027`. Three or four words is the advice; capitals and symbols are not needed. Students can sign in with just the part before `@moe-dl.edu.my`.
3. **Keep me signed in on this phone** keeps them signed in for 30 days; otherwise until 12 hours or the tab closes. **Display → Sign out** and **Display → Change password** are in the header. Changing a password signs out every other device.
4. Five wrong passwords in a row lock the login for 15 minutes, with a countdown on screen. A second lock on the same day lasts 1 hour. Teachers can **Unlock** or **Reset password** at any time.
5. Forgot the password? Ask an orchestra teacher for a new temporary password.

The full design is in [docs/LOGIN_PLAN.md](docs/LOGIN_PLAN.md) and the exact API in [docs/LOGIN_API.md](docs/LOGIN_API.md).

## Borrow an instrument

1. Open [Instruments](https://stso-inventory.vercel.app/#/instruments), pick a section and tap **Borrow this** on a free instrument.
2. [Borrow](https://stso-inventory.vercel.app/#/borrow) asks one thing per screen: one or two instruments, the month you will return them (with the fee shown on each month), then the slip and the loan agreement to read and sign. If you are under 18, a parent or guardian signs too: on the same screen, later in **My Request**, or on the printed slip. Tap **Sign and send**.
3. Open [My Request](https://stso-inventory.vercel.app/#/my-request) to see your own requests straight away: from **Waiting for a teacher** and **Approved! Go and collect it** to **Returned**, with a four-step tracker (Sent, Approved, Collected, Returned).
4. Collect the instrument from a teacher and pay the fee. **See or print the slip** in My Request opens the slip on STSO's letterhead, with the agreement on the back. Once a teacher has checked your DuitNow receipt, the receipt is its last page.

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

The live site uses the same MOE account for students and committee members. The legacy committee endpoints remain installed during the [transition](#updating-what-is-live).

## Manage loans as a teacher

On **Stock Dashboard**, select **Approve Requests**, **Hand Over**, **Return Instrument** or **Record Payment**. Each button shows its count and opens one list on the same page. **Approve** opens a window where the teacher signs for STSO. A partially collected request has only one fee. The existing APEX callback still applies the database rules. **Loan slips** finds the slip of any loan again, with its signatures and its payment receipt. **Club loans** records what another club borrows, for example a bass drum for the brass band's concert, with a signed slip for that club. **Instrument record** prints every instrument and the total worth for the files of the school and the club, or saves them as an Excel file. See the [teachers' guide](docs/TEACHERS_GUIDE.md).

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
- If the database does not answer, the student site says **The system is resting. Try again later.** with a Retry button. There is no offline copy, because every page needs a signed-in student. On the teacher dashboard, **Refresh** retries the summary. The task counts come from the signed-in list and work independently of the stock summary.

## DuitNow receipts

Sign in, open [My Request](https://stso-inventory.vercel.app/#/my-request) and find your approved unpaid request. Check the fee and confirm **SAM TET SYMPHONY** in your banking app before paying. Use your name, instrument and date as the transfer reference. Pay once per request. Upload a JPG or PNG showing the amount, date and reference, with account numbers and balances cropped out.

Use **Refresh status** to check the result. While a receipt is pending, wait for a teacher. If it is rejected, follow the teacher’s explanation and resubmit the corrected image. Check with a teacher before making any further payment.

In the [teachers’ app](https://oracleapex.com/ords/r/stso-inventory/stso-inventory/home), open **Record Payment** or **Return Instrument**, then **View receipt**. Match the transfer to the STSO bank statement before choosing **Verify & Mark paid**. If it does not match, choose **Reject receipt** and give a short reason without banking details. Review records the signed-in APEX account. A verified image is kept permanently and becomes the last page of the loan slip. A rejected one is deleted. A submitted receipt blocks the dashboard cash action for the same request.

## Deployment status

The [student site](https://stso-inventory.vercel.app/) and [teachers’ app](https://oracleapex.com/ords/r/stso-inventory/stso-inventory/home) run release [208b8b6](https://github.com/MantouOP/STSO-Inventory/commit/208b8b6). It includes MOE sign-in, digital signatures, loan slips, verified DuitNow receipts, QR scanning and stock checks.

**Teachers must issue the first logins.** Open **Student logins**, enter each member’s MOE email, create the logins for the completed rows and give each student their own printed slip privately. Temporary passwords expire after seven days. See [Sign in](#sign-in).

All 220 local tests and the isolated Oracle test workflow passed. The in-place upgrade preserved counts and checksums for all 11 existing tables. See the [deployment log](DEVLOG.md#current-deployment--sync-status).

**Built and tested, not live yet:** club loans, the sections that stay at school, the instrument record, and the privacy notice for members (`#/privacy`). [Updating what is live](#updating-what-is-live) has the steps in order.

**Never run `run_all.sql` or `00_drop_all.sql` to upgrade an existing database.** They delete every table with everything in it. Keep seed scripts and test data in disposable schemas.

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
| `sql/09_rest_api.sql` | REST API for the website: public reads (summary, stock, instruments), the borrowing form (`submit_request`), the My Request lookup, and the committee sign-in (`stso_portal` package, `committee_access` and `committee_session` tables) | PL/SQL, ORDS |
| `sql/10_committee_tests.sql` | 15 tests for the committee sign-in and member lookup. Optional, run after `09` | Testing |
| `sql/10_teacher_todo.sql` | Package `stso_todo` behind the To do list on the teachers' home page: approve, reject, hand over, mark paid and return, with plain error messages | PL/SQL package |
| `sql/12_payment_proofs.sql` | Receipt storage, fee checks, teacher review, student submission and status handlers | SQL / PL/SQL / ORDS |
| `sql/13_student_login.sql` | Student sign-in: `member_account`, `member_session`, package `stso_auth` (PBKDF2 passwords, lockouts, teacher actions) and the `auth/*` and `me/*` routes | SQL / PL/SQL / ORDS |
| `sql/14_login_tests.sql` | 39 tests for the student sign-in (`L01`–`L39`). Optional, run after `13` on sample data | Testing |
| `sql/15_loan_signature.sql` | Students, and a parent or guardian, sign the loan agreement on the website, and the teacher when approving: `loan_terms` (its words), `loan_agreement`, `loan_agreement_item`, `loan_agreement_parent`, `loan_agreement_teacher`, package `stso_sign`, and the `me/signature` and `me/parent-signature` routes. Optional, outside the 8-table design | SQL / PL/SQL / ORDS |
| `sql/16_store_checks.sql` | Damage reports, repairs and stock checks for the label scanner: `damage_report`, `stock_check`, `stock_check_item`, trigger `trg_damage_log`, package `stso_store`. Optional, outside the 8-table design | SQL / PL/SQL |
| `sql/17_sign_and_store_tests.sql` | 33 tests for `15` and `16`. Optional, run after both on sample data | Testing |
| `sql/18_club_loans.sql` | The sections that stay at school, and loans to other clubs: `school_only_section`, `club_terms`, `club_loan`, `club_loan_item`, triggers, package `stso_clubs`, and the view `v_open_items` again with what clubs have. Optional, outside the 8-table design. Run it again whenever `03` is run again | SQL / PL/SQL |
| `sql/19_club_tests.sql` | 19 tests for `18`. Optional, run after `16` and `18` on sample data | Testing |
| `sql/20_instrument_record.sql` | Who paid for an instrument and the year it came, for the instrument record: `instrument_origin`, package `stso_assets`. Optional, outside the 8-table design | SQL / PL/SQL |
| `sql/21_instrument_record_tests.sql` | 18 tests for `20`. Optional, run after `20` on sample data | Testing |
| `tests/` | Offline tests, run with `npm test` (see [Run the tests](#run-the-tests)): `model.test.mjs` (the `build()` checks on `fixtures/`), `receipt-status.mjs` (My Request receipts), `password.test.mjs` (browser and `sql/13` password rules match), `sql-rules.test.mjs` (the SQL rules in `AGENTS.md`), `sign.test.mjs` (the signature pad and the words of the agreement), `slip.test.mjs` (the printed slips: two A4 pages, more with a payment receipt or many instruments, and readable), `clubs.test.mjs` (Club loans: the practice database refuses with the words of `sql/18`), `assets.test.mjs` (the instrument record: its sums, its pages and its Excel file), `buttons.test.mjs` (presses every kind of button in both apps; none may do nothing), `scan.test.mjs` (the scanner's QR reader, on simulated photos), `stage-labels.test.mjs` (seating plan, charts, QR codes, offline file list), `labels.test.mjs` (labels for the small printer), `website.test.mjs` (the official website's words, facts and files), `website-pages.test.mjs` (every page of the official website in a real browser, in each language, from 320 to 1600 px wide), `e2e-demo.test.mjs` (the student site in a real browser, on demo data) and `e2e-teachers.test.mjs` (the teachers' CSS and JS on `teachers/`, a practice copy of APEX page 1) | Testing |
| `tests/oracle/` | `run.sh` builds the whole database on a real, throw-away Oracle and runs every SQL test, then presses every button and sends every form. APEX and ORDS are stand-ins (`stubs.sql`) | Testing |
| `.github/workflows/tests.yml` | Runs every test on GitHub for each push and pull request (free) | Testing |
| `.github/workflows/oracle.yml` | Runs `tests/oracle/run.sh` on GitHub whenever the SQL changes (free, no password needed, cannot reach the live database) | Testing |
| `run_all.sql` | Runs 00 to 07 in one go | |
| `apex/stso-teachers.js` | Teacher dashboard task tiles, live counts, receipts, signatures on the request cards, the window to sign in when approving, the **Student logins** panel and Larger Text control | |
| `apex/stso-scan.js` | The label scanner for teachers: reads the QR with the camera, then hands over, takes back, reports damage, records repairs and counts the store. Loaded only when somebody presses **Scan a label**. See [docs/SCANNER.md](docs/SCANNER.md) | |
| `apex/stso-slip.js` | The loan slip and the reports on STSO's letterhead, ready to print. The same file as `web/js/slip.js`: copy it after every change (a test checks it) | |
| `apex/stso-sign.js` | The box to sign in. The same file as `web/js/sign.js`, copied the same way | |
| `apex/stso-records.js` | **Loan slips**: finds the slip of any loan again. Loaded only when somebody opens it | |
| `apex/stso-clubs.js` | **Club loans**: lends to other clubs, takes back, and chooses which sections stay at school. Loaded only when somebody opens it. See [docs/CLUB_LOANS.md](docs/CLUB_LOANS.md) | |
| `apex/stso-assets.js` | **Instrument record**: every instrument and the total worth, on paper or as an Excel file, and who paid for what. Loaded only when somebody opens it. See [docs/INSTRUMENT_RECORD.md](docs/INSTRUMENT_RECORD.md) | |
| `apex/stso-files.js` | Writes the Excel file in the browser. The same file as `web/js/files.js`, copied the same way | |
| `apex/stso.css` | The teachers' app styles for the Universal Theme, including the theme picker and page transitions. Uploaded as a static application file and linked under User Interface Attributes > CSS | |
| `web/stso-theme.js` | Shared Light, Dark and Auto control for the student site and teacher app | |
| `web/` | The public website: plain HTML, CSS and JavaScript modules with no build step, deployed on Vercel. Every page needs a signed-in student | |
| `website/` | The official STSO website in English, Chinese and Malay: a stage the visitor can conduct, the orchestra's story, its awards as music, past concerts, a map for concert visitors, how to join and how to support the orchestra. No database and no build step. The committee edits `content.js`, `shows.js` and `awards.js` in `website/js/` | |
| `web/js/` | `main.js` (router), `shell.js` (header, footer, tab bar), `api.js` (session, sign-in and `me/data`), `model.js` (loan states and checks), `rules.js` (fees and return months), `password.js` (the student password rules, same as `sql/13`), `agreement.js` (the loan agreement, same words as `sql/15`), `signform.js` and `sign.js` (signing it, and the signature pad), `slip.js` (the printed slip, same as `apex/stso-slip.js`), `stage.js` (curtain, spotlight, gold dust; off unless turned on under Display), `plan.js`, `seating.js` and `stagebox.js` (the seating plan), `chart.js` (committee charts), `labels.js` and `qr.js` (case labels), `files.js` (Excel files, same as `apex/stso-files.js`), `app.js` (installing and the no-internet notice), `demo.js` and `demo-data.js` (demo mode, see below), `pages/*.js` (one file per page, including `login.js`) | |
| `web/css/` | `tokens.css` (colours, fonts, sizes for both themes), `base.css`, `components.css`, `pages.css`, `committee.css`, `print.css` | |
| `web/sw.js`, `web/manifest.webmanifest`, `web/vercel.json` | Let phones install the site and open it without a signal (only the site's own files are kept, never data), and the security headers Vercel sends | |
| `DEVLOG.md` | Progress log, deployment sync status across Git / Oracle APEX / Vercel, and detailed changelogs | Docs |
| `AGENTS.md` | Shared invariants, Oracle/ORDS gotchas, and handoff checklist for teammates and AI agents (also referenced by `CLAUDE.md`) | Docs |
| `docs/TEACHERS_GUIDE.md` | Guide for teachers: signing in, each button on the To do list, and the label scanner | Docs |
| `docs/SCANNER.md` | How the label scanner works, and its contract with the database | Docs |
| `docs/CLUB_LOANS.md` | What stays at school, how loans to other clubs work, and their contract with the database | Docs |
| `docs/INSTRUMENT_RECORD.md` | What the instrument record counts, its two papers, and its contract with the database | Docs |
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

This checks the loan logic, the password rules, the SQL rules in `AGENTS.md`, and both sites in a real browser (text sizes, tap sizes, colours and an accessibility scan with axe). Without Playwright, the browser tests are skipped with a note. GitHub runs the same tests on every push (the **Actions** tab).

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
- [09_rest_api.sql](sql/09_rest_api.sql) requires a REST-enabled schema with the tables, triggers and views from scripts `01` through `03`. Run it separately after the sample build to install the API. It adds the two committee tables only if they are missing, so rerunning it keeps PINs. [10_committee_tests.sql](sql/10_committee_tests.sql) then checks the sign-in; a successful run ends with `Result: 15 passed, 0 failed`. [13_student_login.sql](sql/13_student_login.sql) adds the student sign-in after `09`, `10_teacher_todo.sql` and (optionally) `12`. [14_login_tests.sql](sql/14_login_tests.sql) checks it on sample data and ends with `Result: 39 passed, 0 failed`. [15_loan_signature.sql](sql/15_loan_signature.sql) (after `13`) and [16_store_checks.sql](sql/16_store_checks.sql) (after `10_teacher_todo.sql`) add the signatures and the scanner's damage reports and stock checks; [17_sign_and_store_tests.sql](sql/17_sign_and_store_tests.sql) checks both and ends with `Result: 31 passed, 0 failed`. None of `08` to `17` is part of `run_all.sql`.

The live Oracle REST Data Services (ORDS) base URL is `https://oracleapex.com/ords/stso-inventory/api/`.

The website uses these routes. Every POST is a URL-encoded form, so browsers send no CORS preflight. Exact fields and answers are in [docs/LOGIN_API.md](docs/LOGIN_API.md).

| Endpoint | Purpose |
|---|---|
| `POST auth/login` | `email`, `password`, `remember` → a session token, or 401 / 410 expired / 423 locked with `locked_seconds` |
| `POST auth/change-password` | `token`, `old`, `new` → a new token; other sessions end |
| `POST auth/logout` | `token` → ends the session |
| `POST me/data` | `token` → the member, summary, stock, instruments and their own requests; holders and the loan register for committee members |
| `POST me/request` | `token`, `codes` (one or two comma-separated codes), `due_month` (YYYY-MM), `remark`, and with `15` installed the signed agreement (`terms`, `agree`, `signature` or `typed_name`, and the `parent` fields) → a pending request |
| `POST me/signature` | `token`, `loan_id` → everything on the slip of the student's own request (`15`) |
| `POST me/parent-signature` | `token`, `loan_id`, `terms`, `parent_name`, `parent_relation`, `parent_signature`, `parent_agree` → a parent or guardian signs later (`15`) |
| `POST me/payment-proof` | `token`, `loan_id`, `amount_rm`, `reference_note`, `receipt_data` → a DuitNow receipt for review |
| `GET summary` | Counts only. Read by the teachers' dashboard |

Retired at the cutover, kept until then so the current site keeps working: `GET stock`, `GET instruments`, `GET loans`, `POST request`, `POST status`, `POST payment-proof` and `committee/*`.

No endpoint returns IC numbers, phone numbers or addresses.

### Update the existing teachers' app

The [apex/](apex/) directory contains styling and dashboard enhancements for Oracle APEX app **166554**. The app's pages and navigation are managed in App Builder. This repository does not include a full APEX application export.

1. Under **Shared Components → Static Application Files**, upload [stso.css](apex/stso.css), [stso-teachers.js](apex/stso-teachers.js), [stso-theme.js](web/stso-theme.js), [sam-tet.webp](web/sam-tet.webp), [stso-mark.png](web/assets/stso-mark.png) and the font [archivo.woff2](web/assets/fonts/archivo.woff2) at the root, keeping their filenames.
2. Open `stso.css` in the APEX file editor and save it to regenerate `stso.min.css`. Under **User Interface Attributes → CSS → File URLs**, use `#APP_FILES#stso#MIN#.css`.
3. Under **JavaScript → File URLs**, enter these two lines in order.

   ```text
   #APP_FILES#stso-theme.js
   #APP_FILES#stso-teachers.js
   ```

4. Keep the `stso-hero-photo` class on the Stock Dashboard hero. The script replaces it when the To do list is ready. The task buttons use that list. Only the stock totals use `/ords/stso-inventory/api/summary`.
5. For the To do list, run [10_teacher_todo.sql](sql/10_teacher_todo.sql) in SQL Workshop. On page 1, add a **Dynamic Content** region named `To do` above the stock report, with Static ID and HTML DOM ID `todo` and the PL/SQL Function Body `RETURN stso_todo.render;`. Then add an **Ajax Callback** process named `TODO_ACTION` with the code `stso_todo.ajax;`. A teacher's name appears automatically when their APEX username matches their email on the Teachers page. Anyone else chooses which teacher they are.
6. After installing `09_rest_api.sql` and `10_teacher_todo.sql`, run [12_payment_proofs.sql](sql/12_payment_proofs.sql). Reapply it after reinstalling `09` to restore the receipt fields in `status`. No sample import is needed. Keep App 166554 page 1 and `TODO_ACTION` restricted to authenticated staff. Upload `stso-teachers.js` and `stso.css`, save the stylesheet to regenerate `stso.min.css`, then deploy `web/`. Run `node --test tests/*.mjs` for the offline website checks.
7. For student logins, re-run [10_teacher_todo.sql](sql/10_teacher_todo.sql) (it now passes `login_` jobs on) and run [13_student_login.sql](sql/13_student_login.sql). The **Student logins** button appears under the four tasks and in **All Records** once the new `stso-teachers.js` and `stso.css` are uploaded. No new APEX page or process is needed.
8. For the label scanner, re-run [10_teacher_todo.sql](sql/10_teacher_todo.sql) (it now passes `store_` and `sign_` jobs on) and run [16_store_checks.sql](sql/16_store_checks.sql). Upload [stso-scan.js](apex/stso-scan.js) and [stso-slip.js](apex/stso-slip.js) next to `stso-teachers.js`, but do **not** add them to the JavaScript File URLs: the page loads them when somebody scans a label or opens a slip. No new APEX page or process is needed.
9. For signing when approving and for **Loan slips**, run [15_loan_signature.sql](sql/15_loan_signature.sql) after `13`, and upload [stso-sign.js](apex/stso-sign.js) and [stso-records.js](apex/stso-records.js) the same way. Until `15` is there, **Approve** asks its old question.
10. For **Club loans** and the sections that stay at school, run [18_club_loans.sql](sql/18_club_loans.sql) after `16`, and upload [stso-clubs.js](apex/stso-clubs.js) the same way. Without `18` nothing is closed, and Club loans says what is missing.
11. For the **Instrument record**, run [20_instrument_record.sql](sql/20_instrument_record.sql), and upload [stso-assets.js](apex/stso-assets.js) and [stso-files.js](apex/stso-files.js) the same way. Without `20` it says what is missing.
12. Check the four lists, counts, All Records, Stock report, Larger Text and all three theme options. If you change the shared `stso-theme.js`, update its copy in both APEX and Vercel.

### Updating what is live

Release `208b8b6` is live. These steps add club loans, the sections that stay at school, the instrument record and the privacy notice for members. Do them in order. The website and the teachers' app keep working in between, and every script can be run again without losing anything.

1. **On a test schema** with the sample data, run `18_club_loans.sql` after `16`, then `19_club_tests.sql`. Expect `Result: 19 passed, 0 failed`. Then `20` and `21`: expect `Result: 18 passed, 0 failed`. Do not run `14`, `17`, `19` or `21` on live data.
2. **A teacher reads** the privacy notice (`#/privacy`) and the conditions of a club loan (`C1` in [18_club_loans.sql](sql/18_club_loans.sql)). Once somebody has signed the conditions, they can only change as a new version.
3. **On live**, run `10_teacher_todo.sql`, `13_student_login.sql` and `16_store_checks.sql` again, then `18_club_loans.sql` and `20_instrument_record.sql`. The error `-20309` from `13` means that a package did not compile. The website's routes are then as they were before.
4. Upload `stso-teachers.js`, `stso-scan.js`, `stso-slip.js`, `stso.css` and the new `stso-clubs.js`, `stso-assets.js` and `stso-files.js` to App 166554, and save `stso.css` once in the editor. Of the scripts, only `stso-teachers.js` belongs in the File URLs. It loads the others itself.
5. Deploy `web/` to Vercel.

**Student logins** need none of this. Teachers can give them out before or after it: open **Student logins**, type each member's MOE email, press **Create logins for all filled rows**, print the slips and hand them out at practice. First, a teacher reads the loan agreement (the last step of **Borrow** in the [demo](#try-it-without-oracle-demo-mode)), because its words can only change as a new version once a student has signed.

When the login has worked for everybody for a week, retire the old routes (`status`, `request`, `payment-proof`, `committee/*`, `GET stock`, `GET instruments`, `GET loans`) and the committee PIN tables.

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

With the optional `18_club_loans.sql` there are two more: -20601 (the instrument stays at school) and -20602 (another club has it).

## Sample data

All names, IC numbers, phone numbers and e-mails in `04_sample_data.sql` are made up. The dates follow the 2026 school year. Results that depend on today's date, such as overdue loans, change depending on when you run the queries.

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
