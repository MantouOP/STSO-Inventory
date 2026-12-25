# Research: what production loan systems can teach STSO

**Date:** 16 December 2026 · **Full report:** [LESSONS_FROM_PRODUCTION_SYSTEMS.md](LESSONS_FROM_PRODUCTION_SYSTEMS.md) (about 7,600 words, every claim linked to its source) · **Raw notes:** [notes/](notes/)

This page is the short version for the team. Read it first, then open the full report for the evidence behind any item. It describes the system of 16 December 2026: [what was done with it](#what-was-done-with-it) is further down.

## What we researched

We compared STSO-Inventory with production systems that do the same job, to find out what "production grade" actually means and how far we are from it:

| Family | Examples | Notes file |
|---|---|---|
| Music-programme tools | CutTime (which absorbed Charms in 2024), BatonSync, SOCS Music | [music_program_tools.md](notes/music_program_tools.md) |
| Equipment checkout products | Cheqroom, Shelf, Booqable, itemit, Sortly | [equipment_checkout_products.md](notes/equipment_checkout_products.md) |
| Open-source projects on GitHub | Snipe-IT, Shelf.nu, Koha, leihs, LibreBooking, InvenTree | [open_source_projects.md](notes/open_source_projects.md) |
| UX standards, plus an audit of our own screens | GOV.UK, NHS, NN/g studies of teens and older adults, WCAG 2.2 | [ux_patterns_and_audit.md](notes/ux_patterns_and_audit.md) |
| Security, privacy and operations | OWASP ASVS 5.0, NIST 800-63B, Malaysia's PDPA, backups, CI | [security_privacy_operations.md](notes/security_privacy_operations.md) |
| Malaysian school context | DELIMa/MOE accounts, KEW.PA-9 loan form, DuitNow habits, WhatsApp | [malaysian_school_context.md](notes/malaysian_school_context.md) |

## The five things everyone should know

1. **Our design is right, and nobody sells this.** No production-grade instrument-loan system exists, either open-source or Malaysian. Schools still use paper loan books and the government KEW.PA-9 form. Our request → approve → hand over → return flow matches CutTime, Cheqroom and Shelf, and our teacher approval step is something Cheqroom users complain is missing.
2. **Hosting is the biggest risk, not the UI.** The terms for the free oracleapex.com service say "No running of production applications" and "No storing of production or sensitive data", and Oracle does not back up free workspaces. We store minors' IC numbers and phone numbers there, and the login adds about 160 MOE emails and password hashes. We should move to OCI Always Free and set up nightly exports **before the student login goes live**.
3. **The UI needs less, not more.** Studies of teens (NN/g, 100 teens) and of older adults agree that plain, light, predictable screens work best for both groups. Our structure (one-question wizard, check-your-answers page, clear login messages) already follows GOV.UK. What holds us back is the stage effects:
   - On an iPhone, the student's own requests start about 690 px down, below the first screen.
   - Entrance animations hide the main buttons for up to 1.9 seconds.
   - Seven animations loop forever with no pause control, which fails WCAG 2.2.2.
   - Gold headings in light mode measure 2.08:1 contrast, well below the minimum.
4. **Harden the login before the slips are printed.** It's cheap to change now and expensive after 160 slips are handed out. This affects [PR #4](https://github.com/MantouOP/STSO-Inventory/pull/4):
   - more PBKDF2 rounds (ours: 10,000; OWASP: 600,000; we aim for 100,000 or more after a benchmark)
   - a 12-character minimum with a list of blocked common passwords
   - temporary passwords that last 7 days instead of 14
   - signing in with just the `m-…` part of the email
5. **The teachers' app is too small for 60-year-old eyes.** Custom text is 11.5–13.6 px, often grey capitals. Target 18 px body text with nothing under 16 px, 44 px buttons, and a full page for Student logins instead of a large pop-up.

## How it helps each part of the system

| Area | What to change | Main files |
|---|---|---|
| Student site | Keep the stage look only on sign-in and the "Request sent" moment. Add a "Stage effects" switch, off by default, and default the theme to Auto or light. Put "what I have, what I owe, what's next" at the top of Home. Add "Save QR to Photos", show the receipt error beside its own field, stop committee tables splitting words ("Yamah\|a"), add dates to the tracker, and rewrite "The system is resting". | `web/js/pages/*.js`, `web/css/*.css`, `web/js/stage.js` |
| Teachers' app | Bigger text and buttons, a full Student logins page, errors above the field, Approve and Decline side by side. Show the KEW.PA-9 Malay terms (Lulus, Dipinjam, Dipulangkan…) next to the English labels. | `apex/stso.css`, `apex/stso-teachers.js` |
| Login (PR #4) | The four login changes in point 4. Later: escalating delays before lockout, an idle timeout, "sign out everywhere". | `sql/13_student_login.sql`, `web/js/pages/login.js`, `docs/LOGIN_API.md` |
| Loans and data | Lock instrument rows when approving, so two teachers can't approve the same instrument at once (the BR8 check in `sql/02_triggers.sql`). Add a "Ready to collect" state, condition notes at hand-over, and an "Out for repair" state. Fix the verified-receipt archive: `sql/12_payment_proofs.sql` deletes the image when a receipt is verified, so the archive shows blanks. | `sql/02_triggers.sql`, `sql/12_payment_proofs.sql`, `sql/10_teacher_todo.sql` |
| Hosting and operations | Move to OCI Always Free, run nightly off-platform backups with a test restore, add security headers in `vercel.json`, and add CI (lint, `node --test`, Playwright with an accessibility scan). | new `vercel.json`, new `.github/workflows/` |
| Privacy (PDPA) | Treat the data as regulated even if the Act may not cover a government school. Get written approval from the Pengetua or PK HEM, publish a bilingual privacy notice, record parent consent, and make IC numbers optional or masked. | `sql/01_create_tables.sql`, new privacy notice |
| Teacher workload | One-tap WhatsApp links for "Ready to collect" and "Overdue", a daily To do digest, a printable overdue-by-class report, and a roster CSV import for each new school year. | `sql/10_teacher_todo.sql`, `apex/` |

The full report sorts all 29 items into **Now** (before the login goes live), **Next** (first term after go-live) and **Later**, with an effort size for each.

## What was done with it

State of 25 December 2026. "Built" means in the repository and tested, not that it is live: see the table at the top of [`DEVLOG.md`](../../DEVLOG.md). The numbers are those of the roadmap in the full report.

| Built | Partly built | Not built |
|---|---|---|
| 1 Calm screens, light and dark theme | 9 Privacy notices in three languages and the parent's signature are there, the school's approvals are not | 6 Moving off oracleapex.com, and 7 nightly copies: the team decided to wait |
| 2 Home starts with the student's own instruments | 11 Student logins has a window of its own, not a page | 25 Messages from the website on a phone |
| 3 Paying by DuitNow, with the QR as a picture and the error beside its field | 12 Malay words on the slips and in the record, not on the teachers' screens | 27 Signing in with a DELIMa Google account |
| 4 Clearer words and tables | 14 Two teachers cannot approve the same instrument, and one that nobody collected is freed with a button. A later return date for students is missing | 28 A payment gateway |
| 5 Bigger text and buttons for teachers | 15 Repairs with a log of damage. The condition is not written down at every hand-over | |
| 8 The student login, now measured on the database itself | 18 A reminder text to copy into WhatsApp. Emails go out by themselves (23), WhatsApp messages do not | |
| 10 Borrow with a bar that stays in view | 20 Tests, code scanning, pinned actions and an error log are there, uptime monitoring and a test copy of the database are not | |
| 13 The website as an app on the phone | 21 Receipts are kept again. No import of a class list | |
| 16 Activity log | 22 Teachers' guide, `SECURITY.md`, a plan for leaks and practice versions of both apps. No guide for students | |
| 17 Loan slips, club loan slips and the instrument record on paper | 26 Stock check with the scanner. Everybody sees how many asked for an instrument, but there is no waiting list | |
| 19 Browser rules, own fonts, 30 idle minutes, sign out on every device | | |
| 23 Emails to students through APEX, with reminders before the date and after it. If the hosting really delivers them to MOE mailboxes is still to be tried | | |
| 24 Labels with a QR code, for sheets and a label printer | | |
| 29 Parents sign the agreement, teachers have a second sign-in step | | |

## Decisions the team needs to make

- **Who owns the hosting move?** It needs someone with an Oracle Cloud account. Until then, store no more personal data than we need.
- **Three conversations at school:**
  - the GPICT (school ICT coordinator): can under-18 DELIMa accounts sign in to outside apps, and how is the class roster handed over each year?
  - the bursar: whose account should receive the rental fees?
  - the Pengetua (principal): approval for the data we keep, where it's hosted, and following the PDPA voluntarily

## Caveats

- This session's network blocked many web pages, so some facts come from search-result summaries rather than the pages themselves. Each note says where this applies. Check the key quotes yourself, especially Oracle's terms, before acting on them.
- Prices and product details are as of December 2026.
- The UX audit used screenshots against a mocked API, not the live site.
