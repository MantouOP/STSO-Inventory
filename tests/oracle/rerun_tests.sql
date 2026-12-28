-- Run by tests/oracle/run.sh after every migration was run a second time,
-- as a teacher would when a new version comes out: nothing may be lost.
SET SERVEROUTPUT ON SIZE UNLIMITED FORMAT WRAPPED
DECLARE
    g_pass  PLS_INTEGER := 0;
    g_fail  PLS_INTEGER := 0;
    v_n      PLS_INTEGER;
    v_closed PLS_INTEGER;

    PROCEDURE yes (p_name IN VARCHAR2, p_true IN BOOLEAN) IS
    BEGIN
        IF p_true THEN g_pass := g_pass + 1; ELSE g_fail := g_fail + 1; END IF;
        DBMS_OUTPUT.PUT_LINE(CASE WHEN p_true THEN 'PASS  ' ELSE 'FAIL  ' END || p_name);
    END yes;
BEGIN
    SELECT COUNT(*) INTO v_n FROM loan_agreement;
    yes('the signed slips are still here', v_n = 9);
    SELECT COUNT(*) INTO v_n FROM loan_agreement_parent WHERE signature_path IS NOT NULL;
    yes('and the signatures of the parents', v_n = 2);
    SELECT COUNT(*) INTO v_n FROM loan_agreement_teacher;
    yes('and of the teachers', v_n = 7);
    SELECT COUNT(*) INTO v_n FROM member_account;
    yes('the logins are still here', v_n = 6);
    SELECT COUNT(*) INTO v_n FROM payment_proof;
    yes('the receipts are still here', v_n = 3);
    SELECT COUNT(*) INTO v_n FROM stock_check;
    yes('the stock check is still here', v_n = 1);
    SELECT COUNT(*) INTO v_n FROM instrument i
     WHERE i.condition_grade = 'Damaged'
       AND 1 <> (SELECT COUNT(*) FROM damage_report d WHERE d.instrument_code = i.instrument_code AND d.closed_on IS NULL);
    yes('every damaged instrument still has one open report', v_n = 0);
    SELECT COUNT(*) INTO v_n FROM club_loan;
    yes('the loans to clubs are still here', v_n = 2);
    SELECT COUNT(*) + 10 * COUNT(CASE WHEN s.section_name = 'Percussion' OR (s.section_name = 'Cello' AND o.closed_by = 'Tan Mei Ling') THEN 1 END)
      INTO v_n FROM school_only_section o JOIN section s ON s.section_id = o.section_id;
    yes('the closed sections are the ones that a teacher chose, not the first list again', v_n = 22);
    SELECT COUNT(*) INTO v_n FROM v_open_items WHERE loan_id IS NULL;
    yes('what a club has still counts as out', v_n = 1);
    SELECT COUNT(*) INTO v_n FROM instrument_origin WHERE paid_by = 'PIBG' AND came_in = 2019 AND noted_by = 'Tan Mei Ling';
    yes('who paid for the cellos is still written down', v_n = 2);
    SELECT COUNT(*) INTO v_n FROM user_ords_handlers h JOIN user_ords_templates t ON t.id = h.template_id
     WHERE t.uri_template = 'me/request' AND h.source LIKE '%stso_sign.api_request%';
    yes('borrowing still needs a signature after 13 was run again', v_n = 1);

    SELECT COUNT(*) INTO v_n FROM teacher_access WHERE ready_at IS NOT NULL;
    yes('the teacher who set up the second step does not have to do it again', v_n = 1);
    SELECT COUNT(*) INTO v_n FROM teacher_code;
    yes('the printed codes still work', v_n BETWEEN 10 AND 20);
    SELECT COUNT(*) INTO v_n FROM teacher_pass;
    yes('and nobody who is signed in is sent back to the start', v_n >= 1);
    SELECT COUNT(DISTINCT what) INTO v_n FROM activity_log
     WHERE what IN ('sign_approve', 'handover', 'paid', 'return', 'login_create', 'asset_note', 'in_code', 'turn_off');
    yes('the activity log goes on where it was', v_n = 8);
    SELECT COUNT(*) INTO v_n FROM user_triggers WHERE status = 'ENABLED' AND (trigger_name LIKE 'TRG\_LOG\_%' ESCAPE '\' OR trigger_name LIKE 'TRG\_IN\_%' ESCAPE '\');
    yes('all its triggers are on', v_n = 16);
    SELECT COUNT(*), COUNT(CASE WHEN DBMS_LOB.INSTR(h.source, 'closed by 24_close_old_routes.sql') > 0 THEN 1 END) INTO v_n, v_closed
      FROM user_ords_handlers h JOIN user_ords_templates t ON t.id = h.template_id;
    yes('the old routes stay closed when 09 and 12 are run again', v_n = 19 AND v_closed = 10);
    SELECT COUNT(*) INTO v_n FROM user_tab_columns WHERE table_name = 'MEMBER' AND column_name IN ('IC_NO', 'PHONE_NO') AND nullable = 'Y';
    yes('a student still needs no IC number and no phone number', v_n = 2);
    SELECT COUNT(*) INTO v_n FROM hash_setting WHERE rounds >= CASE path WHEN 'CRYPTO' THEN 100000 ELSE 5000 END;
    yes('the password hash is still as strong as this database can', v_n = 1);

    SELECT COUNT(*) INTO v_n FROM mail_setting WHERE is_on = 'Y' AND changed_by = 'Tan Mei Ling' AND from_name = 'Sam Tet Symphony Orchestra';
    yes('emails are still on, with the same sender', v_n = 1);
    SELECT COUNT(*) INTO v_n FROM mail_out WHERE state IN ('given', 'sent', 'failed', 'dropped');
    yes('the list of what was sent is still here', v_n > 30);
    SELECT COUNT(*) INTO v_n FROM mail_out WHERE state = 'waiting';
    yes('and nothing goes out a second time', v_n = 0);
    SELECT COUNT(*) INTO v_n FROM user_triggers WHERE status = 'ENABLED' AND trigger_name LIKE 'TRG\_MAIL\_%' ESCAPE '\';
    yes('both triggers of the emails are on', v_n = 2);
    SELECT COUNT(*) INTO v_n FROM user_scheduler_jobs WHERE job_name = 'STSO_MAIL_JOB';
    yes('and there is one hourly job', v_n = 1);
    DBMS_OUTPUT.PUT_LINE(CHR(10) || 'Result: ' || g_pass || ' passed, ' || g_fail || ' failed');
END;
/
