# STSO Inventory & Loan Database

An Oracle database for **Sam Tet Symphony Orchestra (STSO)** at SMJK Sam Tet, Ipoh. It keeps track of the orchestra's school-owned instruments, its members, instrument loans and the rental fee paid for each loan.

This is Part 2 of our WIA2001 Database group project (OCC1, Group 1). It builds the 3NF design from our Part 1 poster.

**Website:** https://stso-inventory.vercel.app, laid out as in our interview notes: a Sam Tet banner, the stock (No, instrument, codes, total) beside the form responses, the **borrowing form** that replaces the paper slip and the Google form, and the loan record in the paper slip's columns (code, class, dates and signatures, brand, remark). It reads and writes the database through the REST API in `sql/09_rest_api.sql`. The form can only add a Pending request, checked against the member's name, class and the last 4 digits of their IC; teachers still approve, hand over and record returns. IC numbers, phone numbers and addresses never leave the database. Choose Light, Dark or Auto in the header next to the A+ text size control. Auto follows the system theme. Your browser remembers the choice. Printed stock lists and loan records stay light. The site's source is in `web/`.

**Teachers' app:** https://oracleapex.com/ords/r/stso-inventory/stso-inventory/home (Oracle APEX app on these tables; sign-in needed). Teachers approve requests and record hand-overs and returns here. The teacher app uses royal blue on ice blue in Light mode and sky blue on navy in Dark mode. The student site keeps its gold accents. Both share the STSO crest, Fraunces headings, Plus Jakarta Sans text and Light, Dark and Auto choices. The dashboard includes shortcuts for teacher tasks and stock totals from the same summary endpoint as the student site. The schema was built from `sql/00` to `sql/05`, and all 40 tests in `sql/07_tests.sql` pass on it.

All names in the sample data are made up.

## Design

8 entities, 8 tables:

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

Run them in number order. Each file says at the top what it covers.

| File | What it does | SQL type |
|---|---|---|
| `sql/00_drop_all.sql` | Removes all STSO objects so the build can be re-run | DDL: DROP |
| `sql/01_create_tables.sql` | The 8 tables with primary, unique, CHECK and foreign keys | DDL: CREATE, ALTER |
| `sql/02_triggers.sql` | Business rules that need to look at other rows | PL/SQL triggers |
| `sql/03_views.sql` | Stock dashboard, loan register and read-only committee views | DDL: CREATE VIEW |
| `sql/04_sample_data.sql` | Sample sections, instruments, members, teachers, loans and payments | DML: INSERT; DDL: ALTER |
| `sql/05_daily_operations.sql` | Everyday jobs: register, request, approve, hand over, pay, return, close, reject, withdraw | DML: INSERT, UPDATE, DELETE |
| `sql/06_queries.sql` | 13 reports and searches for the user requirements | SELECT: joins, aggregates, nested queries |
| `sql/07_tests.sql` | 40 tests that try to break every rule, with PASS/FAIL output | Testing |
| `sql/08_roles_dba_only.sql` | Teacher and committee roles and grants (needs DBA rights) | DCL: GRANT |
| `sql/09_rest_api.sql` | REST API for the website: read endpoints (summary, stock, instruments, loans) with no contact details, and the borrowing form (`submit_request`, POST `request`) | PL/SQL procedure, ORDS |
| `run_all.sql` | Runs 00 to 07 in one go | |
| `apex/stso-teachers.js` | Teacher dashboard shortcuts, live summary and Larger Text control | |
| `apex/stso.css` | The teachers' app styles for the Universal Theme, including the theme picker and page transitions. Uploaded as a static application file and linked under User Interface Attributes > CSS | |
| `web/` | The public website: plain HTML, CSS and JavaScript, deployed on Vercel. `snapshot.json` is a saved copy it shows if the database does not answer | |
| `DEVLOG.md` | Progress log, deployment sync status across Git / Oracle APEX / Vercel, and detailed changelogs | Docs |
| `AGENTS.md` | Shared invariants, Oracle/ORDS gotchas, and handoff checklist for teammates and AI agents (also referenced by `CLAUDE.md`) | Docs |

## How to run

**SQL Developer or SQLcl.** Open `run_all.sql` and press **F5** (Run Script), or type `@run_all.sql`. Turn on server output to see the test results.

**Oracle APEX (SQL Workshop) or FreeSQL.** Open each file in `sql/` in number order, paste it in and run it as a script.

`08_roles_dba_only.sql` is separate because creating roles needs DBA rights. Run it as `SYSTEM` on Oracle XE.

`09_rest_api.sql` needs Oracle REST Data Services and a REST-enabled schema (on oracleapex.com both are already set up). Run it after `03_views.sql`.

**Teachers' interface (APEX 166554).** Under Shared Components > Static Application Files, upload `apex/stso.css`, `apex/stso-teachers.js`, `web/stso-theme.js`, `web/sam-tet.webp` and `web/assets/stso-mark.png` at the root with their original filenames. Save the CSS in the file editor to regenerate `stso.min.css`. In User Interface Attributes, keep `#APP_FILES#stso#MIN#.css` under CSS > File URLs. Add these lines in order under JavaScript > File URLs.

```text
#APP_FILES#stso-theme.js
#APP_FILES#stso-teachers.js
```

Use the region class `stso-hero-photo` on the Stock Dashboard hero. Its shortcuts use the signed-in user's existing menu entries. Refresh updates the four summary cards via GET `/ords/stso-inventory/api/summary`. If this fails, the report stays available and the cards hide until a successful retry. Light, Dark, Auto and Larger Text are below Rental Rates in the expanded menu. Teacher preferences are separate from the public website.

**The website.** From `web/`, run `vercel deploy --prod` to publish it. To try it locally, serve `web/` with any static file server; it reads the live API from the browser.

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
| -20008 | Status change not allowed, non-pending loan deleted, or closed/rejected items altered |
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
