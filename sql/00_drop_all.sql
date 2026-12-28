-- =====================================================================
-- STSO Inventory & Loan Database
-- 00_drop_all.sql  (DDL: DROP)
--
-- Removes every STSO object so the whole build can be re-run from a
-- clean schema. Objects that do not exist yet are skipped, so this is
-- safe to run on an empty schema too.
-- Children are dropped before parents (PAYMENT before LOAN, etc.).
-- =====================================================================
DECLARE
    PROCEDURE drop_if_exists (p_sql IN VARCHAR2) IS
    BEGIN
        EXECUTE IMMEDIATE p_sql;
    EXCEPTION
        WHEN OTHERS THEN
            -- -942: table/view does not exist, -4043: object does not exist, -2289: nor the sequence,
            -- -27475: nor the job
            IF SQLCODE NOT IN (-942, -4043, -2289, -27475) THEN
                RAISE;
            END IF;
    END;
BEGIN
    drop_if_exists('DROP VIEW v_committee_loans');
    drop_if_exists('DROP VIEW v_committee_members');
    drop_if_exists('DROP VIEW v_loan_register');
    drop_if_exists('DROP VIEW v_stock_dashboard');
    drop_if_exists('DROP VIEW v_open_items');

    drop_if_exists('DROP PACKAGE stso_lists');     -- 28_real_lists.sql

    -- Emails to students, from 26_emails.sql (children of MEMBER and LOAN)
    drop_if_exists('BEGIN DBMS_SCHEDULER.DROP_JOB(''STSO_MAIL_JOB'', force => TRUE); END;');
    drop_if_exists('DROP PACKAGE stso_mail');
    drop_if_exists('DROP TABLE mail_out     PURGE');
    drop_if_exists('DROP TABLE mail_setting PURGE');

    -- The second sign-in step of the teachers and the two logs, from
    -- 22_teacher_sign_in.sql (children of TEACHER)
    drop_if_exists('DROP PACKAGE stso_guard');
    drop_if_exists('DROP PACKAGE stso_log');
    drop_if_exists('DROP TABLE teacher_pass   PURGE');
    drop_if_exists('DROP TABLE teacher_device PURGE');
    drop_if_exists('DROP TABLE teacher_start  PURGE');
    drop_if_exists('DROP TABLE teacher_code   PURGE');
    drop_if_exists('DROP TABLE teacher_access PURGE');
    drop_if_exists('DROP TABLE activity_log   PURGE');
    drop_if_exists('DROP TABLE error_log      PURGE');
    drop_if_exists('DROP SEQUENCE activity_log_seq');

    -- Who paid for an instrument, from 20_instrument_record.sql (child of INSTRUMENT)
    drop_if_exists('DROP PACKAGE stso_assets');
    drop_if_exists('DROP TABLE instrument_origin PURGE');

    -- Loans to clubs and the sections that stay at school, from 18_club_loans.sql
    -- (children of INSTRUMENT and SECTION)
    drop_if_exists('DROP PACKAGE stso_clubs');
    drop_if_exists('DROP TABLE club_loan_item PURGE');
    drop_if_exists('DROP TABLE club_loan      PURGE');
    drop_if_exists('DROP TABLE club_terms     PURGE');
    drop_if_exists('DROP TABLE school_only_section PURGE');

    -- Signed slips from 15_loan_signature.sql (children of LOAN and INSTRUMENT),
    -- damage reports and stock checks from 16_store_checks.sql
    drop_if_exists('DROP PACKAGE stso_store');
    drop_if_exists('DROP TABLE stock_check_item PURGE');
    drop_if_exists('DROP TABLE stock_check      PURGE');
    drop_if_exists('DROP TABLE damage_report    PURGE');
    drop_if_exists('DROP PACKAGE stso_sign');
    drop_if_exists('DROP TABLE loan_agreement_teacher PURGE');
    drop_if_exists('DROP TABLE loan_agreement_parent PURGE');
    drop_if_exists('DROP TABLE loan_agreement_item PURGE');
    drop_if_exists('DROP TABLE loan_agreement      PURGE');
    drop_if_exists('DROP TABLE loan_terms          PURGE');

    -- DuitNow receipt proofs from 12_payment_proofs.sql (child of LOAN, MEMBER, TEACHER)
    drop_if_exists('DROP PACKAGE stso_receipts');
    drop_if_exists('DROP TABLE payment_proof PURGE');

    -- Student logins from 13_student_login.sql (MEMBER_SESSION is a child of
    -- MEMBER_ACCOUNT, which is a child of MEMBER)
    drop_if_exists('DROP PACKAGE stso_auth');
    drop_if_exists('DROP TABLE member_session PURGE');
    drop_if_exists('DROP TABLE member_account PURGE');
    drop_if_exists('DROP TABLE hash_setting   PURGE');

    -- Website sign-in tables from 09_rest_api.sql (children of MEMBER), its count of
    -- wrong tries and its secret for random values
    drop_if_exists('DROP TABLE committee_session PURGE');
    drop_if_exists('DROP TABLE committee_access  PURGE');
    drop_if_exists('DROP TABLE wrong_try         PURGE');
    drop_if_exists('DROP TABLE random_pool       PURGE');

    drop_if_exists('DROP TABLE payment     PURGE');
    drop_if_exists('DROP TABLE rental_rate PURGE');
    drop_if_exists('DROP TABLE loan_item   PURGE');
    drop_if_exists('DROP TABLE loan        PURGE');
    drop_if_exists('DROP TABLE teacher     PURGE');
    drop_if_exists('DROP TABLE member      PURGE');
    drop_if_exists('DROP TABLE instrument  PURGE');
    drop_if_exists('DROP TABLE section     PURGE');

    -- Triggers are dropped with their tables; shared procedures and packages are not
    drop_if_exists('DROP PROCEDURE check_loan_rules');
    drop_if_exists('DROP PROCEDURE check_school_rules');   -- 18_club_loans.sql
    drop_if_exists('DROP PROCEDURE submit_request');
    drop_if_exists('DROP PACKAGE stso_trg_ctx');
    drop_if_exists('DROP PACKAGE stso_todo');      -- 10_teacher_todo.sql
    drop_if_exists('DROP PACKAGE stso_portal');
    drop_if_exists('DROP PACKAGE stso_secure');    -- 09_rest_api.sql
END;
/
