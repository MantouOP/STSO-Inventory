-- =====================================================================
-- Cleaning up the two logs, in a session like the one of APEX. There the session belongs
-- to APEX_PUBLIC_USER, so USER is not our schema (AGENTS.md, rule 20). tests/oracle/run.sh
-- runs this as stub_page, who owns nothing, after 22_teacher_sign_in.sql. Never run this
-- on oracleapex.com.
--
-- For an immutable table Oracle goes by the day it really wrote a line, and nothing here is
-- two years old. So this shows that Oracle takes the order, not that a line goes. The old
-- line stays, and every sign-in in the tests after this one gives the order again.
-- =====================================================================
SET SERVEROUTPUT ON SIZE UNLIMITED FORMAT WRAPPED
DECLARE
    g_pass   PLS_INTEGER := 0;
    g_fail   PLS_INTEGER := 0;
    v_now    DATE := CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24;
    v_id     NUMBER;
    v_n      NUMBER;
    v_words  VARCHAR2(4000);

    PROCEDURE yes (p_name IN VARCHAR2, p_true IN BOOLEAN, p_got IN VARCHAR2 DEFAULT NULL) IS
    BEGIN
        IF p_true THEN g_pass := g_pass + 1; ELSE g_fail := g_fail + 1; END IF;
        DBMS_OUTPUT.PUT_LINE(CASE WHEN p_true THEN 'PASS  ' ELSE 'FAIL  ' END || p_name || CASE WHEN p_true THEN NULL ELSE '  (' || SUBSTR(p_got, 1, 1500) || ')' END);
    END yes;

    -- What the clean-up wrote into the error log, and out with it
    FUNCTION complaints RETURN VARCHAR2 IS
        v_all VARCHAR2(4000);
    BEGIN
        SELECT LISTAGG(code || ' ' || words || ' ' || trace, '; ') WITHIN GROUP (ORDER BY error_id) INTO v_all
          FROM stso.error_log WHERE place = 'stso_log.tidy';
        DELETE FROM stso.error_log WHERE place = 'stso_log.tidy';
        COMMIT;
        RETURN v_all;
    END complaints;
BEGIN
    yes('this session is not the one of our schema, as in APEX', USER = 'STUB_PAGE', USER);
    SELECT COUNT(*) INTO v_n FROM all_immutable_tables WHERE schema_name = 'STSO' AND table_name = 'ACTIVITY_LOG';
    yes('the activity log is an immutable table here', v_n = 1, v_n);

    INSERT INTO stso.activity_log (log_id, at_time, kind, what) VALUES (-1, v_now - 731, 'sign', 'zt');
    INSERT INTO stso.error_log (at_time, place, words) VALUES (v_now - 89, 'zt', '89 days');
    INSERT INTO stso.error_log (at_time, place, words) VALUES (v_now - 91, 'zt', '91 days') RETURNING error_id INTO v_id;
    COMMIT;

    -- This session holds the old error, so the clean-up cannot delete it.
    SELECT error_id INTO v_id FROM stso.error_log WHERE error_id = v_id FOR UPDATE;
    stso.stso_log.tidy;
    COMMIT;
    v_words := complaints;
    yes('when it fails, the sign-in goes on and Errors says why', v_words LIKE '-60 %', v_words);

    stso.stso_log.tidy;
    v_words := complaints;
    yes('Oracle takes the order to delete old lines of the activity log', v_words IS NULL, v_words);
    SELECT LISTAGG(words, ', ') WITHIN GROUP (ORDER BY error_id) INTO v_words FROM stso.error_log WHERE place = 'zt' AND words LIKE '% days';
    yes('an error is kept for 90 days', v_words = '89 days', v_words);

    DELETE FROM stso.error_log WHERE place = 'zt' AND words LIKE '% days';
    COMMIT;
    DBMS_OUTPUT.PUT_LINE(CHR(10) || 'Result: ' || g_pass || ' passed, ' || g_fail || ' failed');
EXCEPTION
    WHEN OTHERS THEN
        ROLLBACK;
        DBMS_OUTPUT.PUT_LINE('FAIL  this ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE);
END;
/
