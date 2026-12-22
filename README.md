# STSO Inventory & Loan Database

An inventory and loan system for Sam Tet Symphony Orchestra (STSO) at SMJK Sam Tet, Ipoh. The student website and the teachers' app share one Oracle database for instruments, members, loans and rental payments.

| Open the app | What you can do |
|---|---|
| [Student website](https://stso-inventory.vercel.app/) | See which instruments are free, ask to borrow one, and check your own request. No sign-in required. |
| [Committee area](https://stso-inventory.vercel.app/#/committee) | Committee members read the full loan register, who has what, and overdue items. Name and 6-digit PIN required. Read only. |
| [Teachers' app](https://oracleapex.com/ords/r/stso-inventory/stso-inventory/home) | Review requests, record hand-overs and returns, manage stock and record payments. Oracle APEX sign-in required. |

Both sites share a concert-stage layout. Students see gold accents on black or ivory. Teachers see royal blue on navy or cool white. The borrowing form guides students through one question per screen.

This is Part 2 of the WIA2001 Database group project (OCC1, Group 1). It implements the eight-table, third normal form (3NF) design from our Part 1 poster. The sample records are fictional.

[Database design](#design) · [How to run](#how-to-run) · [Business rules](#where-each-business-rule-is-enforced) · [Deployment status](#deployment-status)

## Borrow an instrument

1. Open [Instruments](https://stso-inventory.vercel.app/#/instruments), pick a section and tap **Borrow this** on a free instrument.
2. [Borrow](https://stso-inventory.vercel.app/#/borrow) asks one thing per screen: your registered name, class and the last four digits of your IC; one or two instruments; the month you will return them, with the fee shown on each month; then a review slip. Tap **Send**.
3. Open [My Request](https://stso-inventory.vercel.app/#/my-request) and enter the same name, class and IC digits to see your own requests: from **Waiting for a teacher** and **Approved! Go and collect it** to **Returned**, with a four-step tracker (Sent, Approved, Collected, Returned).
4. Collect the instrument from a teacher, sign for it and pay the fee.

The public form can only create a pending request. The public API shows stock and free instruments only. It never shows who is borrowing what: that is in the committee area and the teachers' app. Old links such as `#/stock` and `#/form` still open the matching new page.

## Committee area

Committee members (members with a `committee_post`) can sign in at [#/committee](https://stso-inventory.vercel.app/#/committee) with their full name and a 6-digit PIN. They get read-only tabs for Overview, Requests, On loan, the Loan register and Instruments, each with search, CSV export and print.

A teacher sets or resets a PIN once in APEX SQL Workshop after running `09_rest_api.sql`:

```sql
EXEC stso_portal.set_committee_pin(1, '482913');   -- member_id, 6 digits
EXEC stso_portal.revoke_committee(1);              -- removes access
```

PINs are stored salted and hashed (SHA-256). Five wrong PINs lock the account for 15 minutes. A sign-in lasts 8 hours, only a hash of its token is stored, and setting a new PIN or removing the member's committee post ends it.

## Manage loans as a teacher

On **Stock Dashboard**, select **Approve Requests**, **Hand Over**, **Return Instrument** or **Record Payment**. Each button shows its count and opens one list on the same page. A partially collected request has only one fee. The existing APEX callback still applies the database rules. See the [teachers' guide](docs/TEACHERS_GUIDE.md).

Open **More Settings** at the top left of the teacher dashboard for the full pages, including **Loan Register** and **Payments**. Select the availability count under **Manage instrument loans** or expand **Stock report** below the list for stock, store value and fees collected.

| Dashboard metric | What it counts |
|---|---|
| Free to Borrow | Instruments in Good or Fair condition with no open loan |
| Out on Loan | Approved instruments awaiting collection or return, including overdue items |
| Waiting Approval | Pending requests, each for one or two instruments |
| Overdue Loans | Instruments handed over and still out past their due date |

### Display and data freshness

- Choose **Light**, **Dark** or **Auto** and toggle **Larger Text** under **Display** on either homepage. Other teacher pages keep these controls in the expanded side menu. Auto follows the device theme. Each site remembers its own preferences. Committee tables print black on white.
- The teachers' app has a **Teachers** badge on its royal blue header. The student site uses gold buttons.
- If the student site shows **Saved copy**, it is displaying [snapshot.json](web/snapshot.json). Submissions are disabled until live data is available. On the teacher dashboard, **Refresh** retries the summary. The task counts come from the signed-in list and work independently of the stock summary.

## DuitNow receipts

Open [My Request](https://stso-inventory.vercel.app/#/my-request) and look up an approved unpaid request. Check the fee and confirm **SAM TET SYMPHONY** in your banking app before paying. Use your name, instrument and date as the transfer reference. Pay once per request. Upload a JPG or PNG showing the amount, date and reference, with account numbers and balances cropped out.

Use **Refresh status** to check the result. While a receipt is pending, wait for a teacher. If it is rejected, follow the teacher’s explanation and resubmit the corrected image. Check with a teacher before making any further payment.

In the [teachers’ app](https://oracleapex.com/ords/r/stso-inventory/stso-inventory/home), open **Record Payment** or **Return Instrument**, then **View receipt**. Match the transfer to the STSO bank statement before choosing **Verify & Mark paid**. If it does not match, choose **Reject receipt** and give a short reason without banking details. Review records the signed-in APEX account. A verified image is kept as the payment record. A rejected image is deleted. A submitted receipt blocks the dashboard cash action for the same request.

## Deployment status

PR #3 went live on 14 December 2026. The gold student site and royal blue teacher dashboard include DuitNow receipt review. The new student POST uses the existing borrower check. Receipt images and review actions are restricted to the signed-in teachers’ app. Teachers must [issue a PIN](#committee-area) before a committee member can sign in.

**All 55 Oracle tests passed** in APEX SQL Workshop, including 40 core tests and 15 committee tests. All eight original tables retained the same row counts and SHA-256 checksums. See the [deployment log](DEVLOG.md#current-deployment--sync-status) for verification details.

**Never run `run_all.sql` or `00_drop_all.sql` to upgrade an existing database.** The portal upgrade used only the new objects and ORDS handlers from `09` after checking the existing tables.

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
| `run_all.sql` | Runs 00 to 07 in one go | |
| `apex/stso-teachers.js` | Teacher dashboard task tiles, live counts and Larger Text control | |
| `apex/stso.css` | The teachers' app styles for the Universal Theme, including the theme picker and page transitions. Uploaded as a static application file and linked under User Interface Attributes > CSS | |
| `web/stso-theme.js` | Shared Light, Dark and Auto control for the student site and teacher app | |
| `web/` | The public website: plain HTML, CSS and JavaScript modules with no build step, deployed on Vercel. `snapshot.json` is a saved copy of the public data it shows if the database does not answer | |
| `web/js/` | `main.js` (router), `shell.js` (header, footer, tab bar), `api.js` (live data, saved copy, committee session), `model.js` (loan states and checks), `rules.js` (fees and return months), `stage.js` (curtain, spotlight, gold dust), `pages/*.js` (one file per page) | |
| `web/css/` | `tokens.css` (colours, fonts, sizes for both themes), `base.css`, `components.css`, `pages.css`, `print.css` | |
| `DEVLOG.md` | Progress log, deployment sync status across Git / Oracle APEX / Vercel, and detailed changelogs | Docs |
| `AGENTS.md` | Shared invariants, Oracle/ORDS gotchas, and handoff checklist for teammates and AI agents (also referenced by `CLAUDE.md`) | Docs |
| `docs/TEACHERS_GUIDE.md` | One-page guide for teachers: signing in and each button on the To do list | Docs |

## How to run

### Preview the student website

From the repository root, serve the static files with Python 3.7 or later. No build step is required.

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory web
```

Open [the local preview](http://127.0.0.1:8000/). If Python is installed as `python3` or `py -3`, use that command in place of `python`.

**The local preview uses the live API by default.** Submitting the form can create a real pending request. For isolated testing, set `API` in [web/js/api.js](web/js/api.js) to your test ORDS base URL, including the trailing slash.

To publish the student site, run `vercel deploy --prod` from `web/` with the STSO Vercel project linked.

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
- [09_rest_api.sql](sql/09_rest_api.sql) requires a REST-enabled schema with the tables, triggers and views from scripts `01` through `03`. Run it separately after the sample build to install the API. It adds the two committee tables only if they are missing, so rerunning it keeps PINs. [10_committee_tests.sql](sql/10_committee_tests.sql) then checks the sign-in; a successful run ends with `Result: 15 passed, 0 failed`. None of `08`, `09` or `10` is part of `run_all.sql`.

The live Oracle REST Data Services (ORDS) base URL is `https://oracleapex.com/ords/stso-inventory/api/`.

| Endpoint | Purpose |
|---|---|
| `GET summary` | Stock totals, pending requests, overdue items, store value and fees collected |
| `GET stock` | Instrument codes and counts by section |
| `GET instruments` | Condition, availability, due month and remarks for each instrument. No borrower names |
| `GET loans` | Kept for old clients; now always returns an empty list. The register is committee-only |
| `POST request` | Submit a pending request through `submit_request` |
| `POST status` | `full_name`, `class_name`, `ic4` → that member's own requests, or 404 |
| `POST committee/login` | `full_name`, `pin` → a session token, or 401 |
| `POST committee/data` | `token` → summary, stock, instruments with holders and the loan register, or 401 |
| `POST committee/logout` | `token` → ends the session |

All POSTs are URL-encoded forms, so browsers send no CORS preflight. The borrow form sends `full_name`, `class_name`, `ic4`, `codes` (one or two comma-separated instrument codes), `due_month` (YYYY-MM) and an optional `remark`. No endpoint returns IC numbers, phone numbers or addresses.

### Update the existing teachers' app

The [apex/](apex/) directory contains styling and dashboard enhancements for Oracle APEX app **166554**. The app's pages and navigation are managed in App Builder. This repository does not include a full APEX application export.

1. Under **Shared Components → Static Application Files**, upload [stso.css](apex/stso.css), [stso-teachers.js](apex/stso-teachers.js), [stso-theme.js](web/stso-theme.js), [sam-tet.webp](web/sam-tet.webp) and [stso-mark.png](web/assets/stso-mark.png) at the root, keeping their filenames.
2. Open `stso.css` in the APEX file editor and save it to regenerate `stso.min.css`. Under **User Interface Attributes → CSS → File URLs**, use `#APP_FILES#stso#MIN#.css`.
3. Under **JavaScript → File URLs**, enter these two lines in order.

   ```text
   #APP_FILES#stso-theme.js
   #APP_FILES#stso-teachers.js
   ```

4. Keep the `stso-hero-photo` class on the Stock Dashboard hero. The script replaces it when the To do list is ready. The task buttons use that list. Only the stock totals use `/ords/stso-inventory/api/summary`.
5. For the To do list, run [10_teacher_todo.sql](sql/10_teacher_todo.sql) in SQL Workshop. On page 1, add a **Dynamic Content** region named `To do` above the stock report, with Static ID and HTML DOM ID `todo` and the PL/SQL Function Body `RETURN stso_todo.render;`. Then add an **Ajax Callback** process named `TODO_ACTION` with the code `stso_todo.ajax;`. A teacher's name appears automatically when their APEX username matches their email on the Teachers page. Anyone else chooses which teacher they are.
6. After installing `09_rest_api.sql` and `10_teacher_todo.sql`, run [12_payment_proofs.sql](sql/12_payment_proofs.sql). Reapply it after reinstalling `09` to restore the receipt fields in `status`. No sample import is needed. Keep App 166554 page 1 and `TODO_ACTION` restricted to authenticated staff. Upload `stso-teachers.js` and `stso.css`, save the stylesheet to regenerate `stso.min.css`, then deploy `web/`. Run `node --test tests/receipt-status.mjs` for an offline student workflow check.
7. Check the four lists, counts, More Settings, Stock report, Larger Text and all three theme options. If you change the shared `stso-theme.js`, update its copy in both APEX and Vercel.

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

## Sample data

All names, IC numbers, phone numbers and e-mails in `04_sample_data.sql` are made up. The dates follow the 2026 school year. Results that depend on today's date, such as overdue loans, change depending on when you run the queries.

## Team

- Emmanuel Heng Zi Teng
- Chew Wei Jian
- Ku Jian Cheng
- Lee Zi Ying
- Ammar Rusyaidi
- Samio Ayman
