-- =====================================================================
-- STSO Inventory & Loan Database
-- install/way-back-first.sql  (makes room for the version before)
--
-- Never run this by itself. install/build.mjs puts it in front of the scripts of the
-- version that is live, and the two together are install/way-back.sql.
--
-- Takes out only what would stop that version. Tables and columns stay with everything in
-- them, and so do the packages that the version before does not ask for. After
-- install/database.sql and sql/22_teacher_sign_in.sql everything is there again.
--
-- Errors: -20991.
-- =====================================================================

-- With the second sign-in step still on the app, nobody could open a page but the first any
-- more: only the new files of the app ask for the code.
DECLARE
    v_scheme VARCHAR2(400);
BEGIN
    BEGIN
        EXECUTE IMMEDIATE 'SELECT MAX(authorization_scheme) FROM apex_applications WHERE application_id = 166554' INTO v_scheme;
    EXCEPTION
        WHEN OTHERS THEN NULL;   -- not readable here
    END;
    IF LOWER(v_scheme) = 'second sign-in step' THEN
        RAISE_APPLICATION_ERROR(-20991, 'Put the teachers'' app back first (README.md, "The way back"). It still asks for the second sign-in step.');
    END IF;
END;
/

DECLARE
    v_n PLS_INTEGER;
BEGIN
    -- 22_teacher_sign_in.sql: before every change of a record these ask stso_todo whether the
    -- teacher typed the second code. The version before cannot answer, so nothing could change.
    FOR r IN (SELECT trigger_name FROM user_triggers WHERE trigger_name LIKE 'TRG\_IN\_%' ESCAPE '\') LOOP
        EXECUTE IMMEDIATE 'DROP TRIGGER ' || r.trigger_name;
    END LOOP;

    -- 26_emails.sql: the package does not compile with the version before. trg_mail_loan and
    -- trg_mail_proof do nothing without it. The settings and the list of emails stay.
    SELECT COUNT(*) INTO v_n FROM user_scheduler_jobs WHERE job_name = 'STSO_MAIL_JOB';
    IF v_n > 0 THEN
        DBMS_SCHEDULER.DROP_JOB('STSO_MAIL_JOB', force => TRUE);
    END IF;
    SELECT COUNT(*) INTO v_n FROM user_objects WHERE object_name = 'STSO_MAIL' AND object_type = 'PACKAGE';
    IF v_n > 0 THEN
        EXECUTE IMMEDIATE 'DROP PACKAGE stso_mail';
    END IF;
END;
/
