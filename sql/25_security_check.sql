-- =====================================================================
-- STSO Inventory & Loan Database
-- 25_security_check.sql  (looks at the live database and says what is not safe yet)
--
-- Changes nothing. Run it after every deployment and once a month, in SQL Workshop >
-- SQL Scripts. Every line starts with
--     OK     nothing to do
--     LOOK   something to do or to look at, with what to do
--     NOTE   only to know
-- It ends with "Everything is fine" or with how many lines say LOOK. The output names
-- no student. It can name teachers, so do not put it on GitHub or Discord.
--
-- What it cannot see: who else has the password of the workspace, of GitHub, of Vercel
-- or of a teacher's email. README.md > "Keeping it safe" is about those.
-- =====================================================================
SET SERVEROUTPUT ON SIZE UNLIMITED

DECLARE
    c_app   CONSTANT NUMBER := 166554;   -- the teachers' app
    c_now   CONSTANT DATE := CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24;
    v_look  PLS_INTEGER := 0;
    v_n     PLS_INTEGER;
    v_text  VARCHAR2(4000);

    PROCEDURE head (p_text IN VARCHAR2) IS
    BEGIN
        DBMS_OUTPUT.PUT_LINE(CHR(10) || p_text);
    END head;

    PROCEDURE say (p_kind IN VARCHAR2, p_text IN VARCHAR2) IS
    BEGIN
        IF p_kind = 'LOOK' THEN
            v_look := v_look + 1;
        END IF;
        DBMS_OUTPUT.PUT_LINE('  ' || RPAD(p_kind, 7) || p_text);
    END say;

    PROCEDURE yes (p_true IN BOOLEAN, p_ok IN VARCHAR2, p_look IN VARCHAR2) IS
    BEGIN
        say(CASE WHEN p_true THEN 'OK' ELSE 'LOOK' END, CASE WHEN p_true THEN p_ok ELSE p_look END);
    END yes;

    FUNCTION has (p_name IN VARCHAR2) RETURN BOOLEAN IS
        v_found PLS_INTEGER;
    BEGIN
        SELECT COUNT(*) INTO v_found FROM user_objects WHERE object_name = p_name AND object_type IN ('PACKAGE', 'TABLE', 'VIEW');
        RETURN v_found > 0;
    END has;

    -- One number or text from a query that may ask for something this database does not
    -- have. NULL when it does not work.
    FUNCTION ask (p_sql IN VARCHAR2) RETURN VARCHAR2 IS
        v_out VARCHAR2(4000);
    BEGIN
        EXECUTE IMMEDIATE p_sql INTO v_out;
        RETURN v_out;
    EXCEPTION
        WHEN OTHERS THEN
            RETURN NULL;
    END ask;

    -- Can this APEX or ORDS view be read here, with this column?
    FUNCTION sees (p_view IN VARCHAR2, p_column IN VARCHAR2 DEFAULT NULL) RETURN BOOLEAN IS
        v_found PLS_INTEGER;
    BEGIN
        SELECT COUNT(*) INTO v_found
          FROM all_tab_columns
         WHERE table_name = p_view AND column_name = NVL(p_column, column_name);
        RETURN v_found > 0;
    END sees;

    -- A setting of the teachers' app: what it is, and whether that is right
    PROCEDURE setting (p_column IN VARCHAR2, p_name IN VARCHAR2, p_good IN VARCHAR2, p_words IN VARCHAR2) IS
        v_is VARCHAR2(4000);
    BEGIN
        IF NOT sees('APEX_APPLICATIONS', p_column) THEN
            say('NOTE', p_name || ': not readable here. Check it in App Builder: ' || p_words);
            RETURN;
        END IF;
        v_is := ask('SELECT ' || p_column || ' FROM apex_applications WHERE application_id = ' || c_app);
        yes(v_is IS NOT NULL AND REGEXP_LIKE(v_is, p_good, 'i'), p_name || ': ' || v_is,
            p_name || ' is "' || NVL(v_is, 'empty') || '". ' || p_words);
    END setting;

    PROCEDURE seconds (p_column IN VARCHAR2, p_name IN VARCHAR2, p_most IN NUMBER, p_words IN VARCHAR2) IS
        v_is NUMBER;
    BEGIN
        IF NOT sees('APEX_APPLICATIONS', p_column) THEN
            say('NOTE', p_name || ': not readable here. Check it in App Builder: ' || p_words);
            RETURN;
        END IF;
        v_is := ask('SELECT ' || p_column || ' FROM apex_applications WHERE application_id = ' || c_app);
        yes(v_is BETWEEN 1 AND p_most, p_name || ': ' || v_is || ' seconds',
            p_name || ' is ' || NVL(TO_CHAR(v_is), 'empty') || '. ' || p_words);
    END seconds;
BEGIN
    DBMS_OUTPUT.PUT_LINE('Security check of ' || TO_CHAR(c_now, 'DD Mon YYYY, HH24:MI', 'NLS_DATE_LANGUAGE=ENGLISH') || ' (Malaysia time)');

    -- -----------------------------------------------------------------
    head('The scripts');
    FOR r IN (SELECT 'STSO_SECURE' AS p, '09_rest_api.sql' AS f FROM dual UNION ALL
              SELECT 'STSO_TODO',     '10_teacher_todo.sql'      FROM dual UNION ALL
              SELECT 'STSO_RECEIPTS', '12_payment_proofs.sql'    FROM dual UNION ALL
              SELECT 'STSO_AUTH',     '13_student_login.sql'     FROM dual UNION ALL
              SELECT 'STSO_SIGN',     '15_loan_signature.sql'    FROM dual UNION ALL
              SELECT 'STSO_STORE',    '16_store_checks.sql'      FROM dual UNION ALL
              SELECT 'STSO_CLUBS',    '18_club_loans.sql'        FROM dual UNION ALL
              SELECT 'STSO_ASSETS',   '20_instrument_record.sql' FROM dual UNION ALL
              SELECT 'STSO_GUARD',    '22_teacher_sign_in.sql'   FROM dual UNION ALL
              SELECT 'STSO_LISTS',    '28_real_lists.sql'        FROM dual) LOOP
        yes(has(r.p), r.f || ' was run', r.f || ' was not run on this database.');
    END LOOP;
    SELECT COUNT(*), LISTAGG(LOWER(object_name), ', ' ON OVERFLOW TRUNCATE) WITHIN GROUP (ORDER BY object_name)
      INTO v_n, v_text
      FROM user_objects
     WHERE status <> 'VALID' AND object_type NOT LIKE 'MATERIALIZED%';
    yes(v_n = 0, 'everything compiles', 'does not compile: ' || v_text || '. Run its script again.');
    SELECT COUNT(*), LISTAGG(LOWER(trigger_name), ', ' ON OVERFLOW TRUNCATE) WITHIN GROUP (ORDER BY trigger_name)
      INTO v_n, v_text
      FROM user_triggers
     WHERE status <> 'ENABLED';
    yes(v_n = 0, 'every rule of the database is switched on', 'switched off: ' || v_text || '. Switch it on again: ALTER TRIGGER its_name ENABLE;');
    -- the first student of 04_sample_data.sql and of 11_prod_seed_data.sql
    SELECT COUNT(*) INTO v_n FROM member
     WHERE ic_no IN ('090314-08-0001', '130101-08-1000');
    yes(v_n = 0, 'the made-up students are gone', 'the made-up students of the sample data are still here. 30_remove_samples.sql takes them out.');

    -- -----------------------------------------------------------------
    head('Passwords');
    IF has('STSO_AUTH') THEN
        v_text := ask('SELECT ''The password hash has '' || stso_auth.default_rounds || '' rounds, about '' '
                   || '|| TO_CHAR(MAX(seconds), ''FM990.00'') || '' seconds'' FROM hash_setting');
        yes(ask('SELECT stso_auth.default_rounds FROM dual') >= 100000, v_text,
            v_text || '. With DBMS_CRYPTO it could have 100,000 or more. Ask Oracle''s support to let this workspace use it.');
        v_n := ask('SELECT COUNT(*) FROM member_account WHERE must_change = ''Y'' AND disabled_at IS NULL AND temp_expires < CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24');
        IF v_n > 0 THEN
            say('NOTE', v_n || ' students never used their first password, and it does not work any more');
        END IF;
        v_n := ask('SELECT COUNT(*) FROM member_account WHERE wrong_since >= 20');
        yes(NVL(v_n, 0) = 0, 'nobody is guessing at one student''s password',
            v_n || ' students have 20 or more wrong passwords since they last signed in. Ask them if it was them.');
    END IF;
    IF has('WRONG_TRY') THEN
        v_n := ask('SELECT NVL(SUM(day_tries), 0) FROM wrong_try WHERE kind = ''login'' AND try_day >= TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24)');
        yes(NVL(v_n, 0) < 50, NVL(v_n, 0) || ' tries today with an email that has no login', v_n || ' tries today with emails that have no login: somebody is guessing.');
    END IF;

    -- -----------------------------------------------------------------
    head('Teachers');
    IF has('STSO_GUARD') THEN
        v_n := ask('SELECT COUNT(*) FROM teacher t WHERE NOT EXISTS (SELECT 1 FROM teacher_access a WHERE a.teacher_id = t.teacher_id AND a.ready_at IS NOT NULL)');
        yes(v_n = 0, 'every teacher has done the second sign-in step',
            v_n || ' teachers have not set up their second sign-in step. Start codes: BEGIN stso_guard.print_start_codes; END;');
        v_n := ask('SELECT COUNT(*) FROM teacher_access WHERE wrong_row >= 15');
        yes(NVL(v_n, 0) = 0, 'no account is blocked', v_n || ' accounts are blocked after 15 wrong codes. Somebody may know that password.');
        v_n := ask('SELECT COUNT(*) FROM teacher_access a WHERE a.ready_at IS NOT NULL AND a.last_in < CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24 - 180');
        IF v_n > 0 THEN
            say('LOOK', v_n || ' teachers did not sign in for half a year. If they left, press "Turn off" in the Teachers'' sign-in window.');
        END IF;
        v_n := ask('SELECT COUNT(*) FROM teacher_access a WHERE a.ready_at IS NOT NULL AND a.app_key IS NULL AND '
                || '(SELECT COUNT(*) FROM teacher_code c WHERE c.app_user = a.app_user AND c.used_at IS NULL) < 3');
        yes(NVL(v_n, 0) = 0, 'nobody is about to run out of printed codes', v_n || ' teachers have fewer than 3 printed codes left. They can print new ones.');
        SELECT COUNT(*) INTO v_n FROM user_triggers WHERE (trigger_name LIKE 'TRG_IN\_%' ESCAPE '\' OR trigger_name LIKE 'TRG_LOG\_%' ESCAPE '\') AND status = 'ENABLED';
        yes(v_n = 16, 'changes on the record pages need the second step and are logged', 'only ' || v_n || ' of 16 triggers are on. Run 22_teacher_sign_in.sql again.');
        v_n := ask('SELECT COUNT(*) FROM user_immutable_tables WHERE table_name = ''ACTIVITY_LOG''');
        IF v_n = 1 THEN
            say('OK', 'Oracle itself keeps the activity log from being changed');
        ELSE
            SELECT COUNT(*) INTO v_n FROM user_triggers WHERE trigger_name = 'TRG_ACTIVITY_LOG_KEEP' AND status = 'ENABLED';
            yes(v_n = 1, 'a trigger keeps the activity log from being changed', 'nothing keeps the activity log from being changed. Run 22 again.');
        END IF;
    ELSE
        say('LOOK', 'a password alone opens the teachers'' app. Run 22_teacher_sign_in.sql.');
    END IF;

    -- -----------------------------------------------------------------
    head('The teachers'' app in App Builder (application ' || c_app || ')');
    IF sees('APEX_APPLICATIONS') AND ask('SELECT COUNT(*) FROM apex_applications WHERE application_id = ' || c_app) = 1 THEN
        setting('AUTHORIZATION_SCHEME', 'Authorization scheme', '.', 'Set "Second sign-in step" for the whole app (docs/TEACHER_SIGN_IN.md).');
        setting('REJOIN_EXISTING_SESSIONS', 'Rejoin sessions', 'disabled|no', 'Set it to Disabled.');
        setting('DEEP_LINKING', 'Deep linking', 'disabled|no', 'Set it to Disabled, or only for pages that need it.');
        seconds('MAXIMUM_SESSION_LIFE_SECONDS', 'Longest session', 43200, 'Set 28800 (8 hours).');
        seconds('MAXIMUM_SESSION_IDLE_SECONDS', 'Longest without a click', 7200, 'Set 3600 (1 hour).');
        setting('SESSION_STATE_PROTECTION', 'Session state protection', 'enabled|yes', 'Set it to Enabled.');
        setting('BROWSER_CACHE', 'Browser cache', 'disabled|no', 'Set it to Disabled, so that the Back button shows nothing after signing out.');
        setting('BROWSER_FRAME', 'Embed in frames', 'deny|same', 'Set it to Deny.');
        IF sees('APEX_APPLICATION_PAGES', 'PAGE_REQUIRES_AUTHENTICATION') THEN
            v_text := ask('SELECT LISTAGG(page_id, '', '') WITHIN GROUP (ORDER BY page_id) FROM apex_application_pages WHERE application_id = ' || c_app
                       || ' AND page_id NOT IN (0, 9999) AND page_requires_authentication IN (''No'', ''N'')');
            yes(v_text IS NULL, 'every page but the sign-in page needs a password', 'pages that anybody can open: ' || v_text);
        END IF;
    ELSE
        say('NOTE', 'the settings of the app cannot be read here. Check them by hand with the list in README.md > "Keeping it safe".');
    END IF;

    -- -----------------------------------------------------------------
    head('What is open to the internet (RESTful Services)');
    IF sees('USER_ORDS_MODULES', 'NAME') THEN
        v_text := ask('SELECT LISTAGG(name, '', '') WITHIN GROUP (ORDER BY name) FROM user_ords_modules WHERE name <> ''stso.api''');
        yes(v_text IS NULL, 'only the module stso.api', 'other modules: ' || v_text || '. Remove them if nobody uses them.');
        v_n := ask('SELECT COUNT(*) FROM user_ords_handlers h JOIN user_ords_templates t ON t.id = h.template_id JOIN user_ords_modules m ON m.id = t.module_id '
                || 'WHERE m.name = ''stso.api'' AND t.uri_template NOT LIKE ''auth/%'' AND t.uri_template NOT LIKE ''me/%'' '
                || 'AND DBMS_LOB.INSTR(h.source, ''closed by 24_close_old_routes.sql'') = 0');
        yes(v_n = 0, 'the routes of the old website are closed',
            v_n || ' routes of the old website are still open. Run 24_close_old_routes.sql when the new website is live.');
        IF sees('USER_ORDS_MODULES', 'ORIGINS_ALLOWED') THEN
            v_text := ask('SELECT MAX(origins_allowed) FROM user_ords_modules WHERE name = ''stso.api''');
            yes(v_text IS NOT NULL AND v_text <> '*', 'only these websites may call it from a browser: ' || v_text,
                'any website may call it from a browser. 24_close_old_routes.sql sets that.');
        END IF;
    ELSE
        say('NOTE', 'the REST modules cannot be read here');
    END IF;
    IF sees('USER_ORDS_ENABLED_OBJECTS') THEN
        v_n := ask('SELECT COUNT(*) FROM user_ords_enabled_objects');
        yes(NVL(v_n, 0) = 0, 'no table or view is open by itself',
            v_n || ' tables, views or packages are open to the internet by themselves (AutoREST). Turn that off in SQL Workshop > Object Browser > REST.');
    ELSE
        say('NOTE', 'whether a table is open by itself (AutoREST) cannot be read here. Look in SQL Workshop > RESTful Services: Enabled Objects has to be empty.');
    END IF;

    -- -----------------------------------------------------------------
    head('Emails to students');
    IF has('MAIL_SETTING') THEN
        v_text := ask('SELECT is_on FROM mail_setting WHERE setting_id = 1');
        say(CASE v_text WHEN 'Y' THEN 'OK' ELSE 'NOTE' END,
            CASE v_text WHEN 'Y' THEN 'switched on' ELSE 'switched off. Teachers switch them on in their app: All Records, Emails.' END);
        v_n := ask('SELECT COUNT(*) FROM mail_out WHERE state = ''failed'' AND made_on > CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24 - 30');
        yes(v_n = 0, 'none failed in the last 30 days', v_n || ' could not be sent in the last 30 days. The reasons are in the teachers'' app: Emails, under "What went out".');
        v_n := ask('SELECT COUNT(*) FROM user_scheduler_jobs WHERE job_name = ''STSO_MAIL_JOB'' AND enabled = ''TRUE''');
        IF v_n = 0 THEN
            say('NOTE', 'no hourly job here: emails and reminders go out when somebody uses the website or the teachers'' app.');
        END IF;
    ELSE
        say('NOTE', 'none: 26_emails.sql was not run. Everything else works without it.');
    END IF;

    -- -----------------------------------------------------------------
    head('Errors');
    IF has('ERROR_LOG') THEN
        v_n := ask('SELECT COUNT(*) FROM error_log WHERE at_time > CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24 - 7');
        yes(v_n = 0, 'none in the last 7 days', v_n || ' in the last 7 days. See them in the teachers'' app: Activity > Errors.');
    ELSE
        say('NOTE', 'no error log yet (22_teacher_sign_in.sql)');
    END IF;

    DBMS_OUTPUT.PUT_LINE(CHR(10) || CASE WHEN v_look = 0 THEN 'Everything is fine.'
                                         WHEN v_look = 1 THEN '1 line says LOOK.'
                                         ELSE v_look || ' lines say LOOK.' END);
END;
/
