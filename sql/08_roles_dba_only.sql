-- =====================================================================
-- STSO Inventory & Loan Database
-- 08_roles_dba_only.sql  (DCL: CREATE ROLE, GRANT)
--
-- Access control for BR5, R8 and R12:
--   teachers  -> read and change every table
--   committee -> read the committee views only, no changes
--   students  -> no database login; they submit the request form
--
-- NOTE: creating roles needs DBA rights (CREATE ROLE). This will NOT
-- run in an APEX or FreeSQL workspace; run it as SYSTEM on Oracle XE.
-- If the tables live in another schema, uncomment and set its owner first:
-- ALTER SESSION SET CURRENT_SCHEMA = stso_owner;
-- It is not part of run_all.sql.
-- =====================================================================

CREATE ROLE stso_teacher;
CREATE ROLE stso_committee;

-- Teachers: full access to the data, plus the views (R12)
GRANT SELECT, INSERT, UPDATE, DELETE ON section     TO stso_teacher;
GRANT SELECT, INSERT, UPDATE, DELETE ON instrument  TO stso_teacher;
GRANT SELECT, INSERT, UPDATE, DELETE ON member      TO stso_teacher;
GRANT SELECT, INSERT, UPDATE, DELETE ON teacher     TO stso_teacher;
GRANT SELECT, INSERT, UPDATE, DELETE ON loan        TO stso_teacher;
GRANT SELECT, INSERT, UPDATE, DELETE ON loan_item   TO stso_teacher;
GRANT SELECT, INSERT, UPDATE, DELETE ON payment     TO stso_teacher;
GRANT SELECT                         ON rental_rate TO stso_teacher;
GRANT SELECT ON v_stock_dashboard   TO stso_teacher;
GRANT SELECT ON v_loan_register     TO stso_teacher;
GRANT SELECT ON v_open_items        TO stso_teacher;

-- Committee: read-only views with masked personal details (R8)
GRANT SELECT ON v_stock_dashboard   TO stso_committee;
GRANT SELECT ON v_committee_members TO stso_committee;
GRANT SELECT ON v_committee_loans   TO stso_committee;

-- Give each person's school account the right role, for example:
-- CREATE USER <teacher_username> IDENTIFIED BY "<password>";
-- GRANT CREATE SESSION, stso_teacher TO <teacher_username>;
-- CREATE USER <committee_username> IDENTIFIED BY "<password>";
-- GRANT CREATE SESSION, stso_committee TO <committee_username>;
