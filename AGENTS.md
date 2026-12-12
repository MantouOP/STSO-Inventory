# Contributor & AI Agent Guide (`AGENTS.md`)

Shared technical context, invariants, and handoff rules for all teammates and AI coding agents working on **STSO-Inventory** (WIA2001 Database Part 2, OCC1 Group 1).

---

## 1. Architecture & Live Environments

| Layer | Repo Files | Live Environment | Notes |
|---|---|---|---|
| **Oracle Database (3NF)** | `sql/00`–`sql/08`, `run_all.sql` | `oracleapex.com` workspace `stso-inventory` | `08_roles_dba_only.sql` is Oracle XE / DBA-only; not part of `run_all.sql`. `07_tests.sql` has 40 tests (`T01`–`T40`). |
| **ORDS REST API** | `sql/09_rest_api.sql` | `https://oracleapex.com/ords/stso-inventory/api/` | Endpoints: `GET summary`, `GET stock`, `GET instruments`, `GET loans`, `POST request`. |
| **Teachers' App** | `apex/stso.css`, `web/sam-tet.webp` | `https://oracleapex.com/ords/r/stso-inventory/stso-inventory/home` | Oracle APEX App `166554` (Universal Theme / Iris). CSS uploaded as `#APP_FILES#stso#MIN#.css` (`sam-tet.webp` for `.stso-hero-photo`). |
| **Public Website** | `web/` | `https://stso-inventory.vercel.app` | Static HTML/CSS/JS calling ORDS directly from the browser; falls back to `web/snapshot.json`. |

---

## 2. Non-Negotiable Invariants & Oracle Gotchas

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
   - Keep `sql/00_drop_all.sql` in sync with **every** table, view, procedure, and package created in `01`, `02`, `03`, and `09`.
6. **PDPA / Privacy Boundary:**
   - Member `ic_no`, `phone_no`, and `address` must **never** be selected in `09_rest_api.sql` or `v_committee_*` views. Only the last 4 IC digits (`p_ic4`) are accepted for borrower verification in `submit_request`.
7. **Loan Item States (`v_loan_register` & `web/app.js`):**
   - An `Approved` loan item with `borrow_date IS NULL` and `return_date IS NULL` has `item_state = 'Approved'` (UI badge: `"To collect"`), **not** `'Out'` or `'Overdue'`. Only handed-over items (`borrow_date IS NOT NULL`, `return_date IS NULL`) appear in the `"Loan record"` slip or count as `'Overdue'`.
8. **Scope Authority:**
   - Where interview notes and `OCC1-1 Design Poster.pdf` differ (e.g., no separate repair module, flat RM 10 / RM 20 rental rate, no attire form), **the poster wins** unless the team explicitly updates both.

---

## 3. Agent & Teammate Handoff Checklist

Before finishing any session that modifies code or SQL:
1. **Run local checks:**
   - For `web/`: run `node --check web/app.js` and verify `web/snapshot.json` parses cleanly and all `console.assert` checks in `build()` pass.
   - For `sql/`: verify zero bare `SYSDATE` usage, all objects match `sql/00_drop_all.sql`, and all PL/SQL blocks end with `/`.
2. **Keep `snapshot.json` consistent:** If you change any column/key in `sql/09_rest_api.sql`, recapture or update `web/snapshot.json` so the offline fallback stays compatible with `web/app.js`.
3. **Update `DEVLOG.md`:** Add an entry at the top of [`DEVLOG.md`](DEVLOG.md) stating what changed, what was verified locally, and whether Oracle APEX / ORDS / Vercel still need to be synced.
