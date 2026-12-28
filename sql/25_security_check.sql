-- =====================================================================
-- STSO Inventory & Loan Database
-- 25_security_check.sql  (looks at the live database and app, and says what is not right yet)
--
-- Changes nothing. Run it after every deployment and once a month, in SQL Workshop >
-- SQL Scripts. Every line starts with
--     OK     nothing to do
--     LOOK   something to do or to look at, with what to do
--     NOTE   only to know, or something this script cannot see
-- It ends with "Everything is fine", or with all the lines that say LOOK once more: that is
-- the list to work through. The output names no student. It can name teachers, so do not
-- put it on GitHub or Discord.
--
-- Every setting that README.md and docs/TEACHER_SIGN_IN.md ask for has a line here, with
-- the place where it is. A new setting needs one too, and a try in
-- tests/oracle/settings_tests.sql.
--
-- What it cannot see: who else has the password of the workspace, of GitHub, of Vercel
-- or of a teacher's email. README.md > "Keeping it safe" is about those.
-- =====================================================================
SET SERVEROUTPUT ON SIZE UNLIMITED

DECLARE
    c_app   CONSTANT NUMBER := 166554;   -- the teachers' app
    c_now   CONSTANT DATE := CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24;
    -- What is in install/app-files.zip, each file with its size. "npm run build" writes this list.
    c_files CONSTANT VARCHAR2(2000) :=
        'archivo.woff2 90104 sam-tet.webp 41964 stso-assets.js 32987 stso-clubs.js 23572 ' ||
        'stso-files.js 10375 stso-guard.js 36657 stso-lists.js 39384 stso-mail.js 10848 ' ||
        'stso-mark.png 36959 stso-qr.js 7848 stso-records.js 4464 stso-scan.js 66370 ' ||
        'stso-sign.js 5391 stso-slip.js 33821 stso-teachers.js 92795 stso-theme.js 2680 ' ||
        'stso.css 102119 stso.min.css 85755 ';
    TYPE t_lines IS TABLE OF VARCHAR2(4400) INDEX BY PLS_INTEGER;
    v_todo  t_lines;                     -- what says LOOK, for the list at the end
    v_look  PLS_INTEGER := 0;            -- how many of them
    v_head  VARCHAR2(400);               -- the heading they stand under
    v_n     PLS_INTEGER;
    v_text  VARCHAR2(4000);

    PROCEDURE head (p_text IN VARCHAR2) IS
    BEGIN
        v_head := p_text;
        DBMS_OUTPUT.PUT_LINE(CHR(10) || p_text);
    END head;

    PROCEDURE say (p_kind IN VARCHAR2, p_text IN VARCHAR2) IS
    BEGIN
        IF p_kind = 'LOOK' THEN
            v_look := v_look + 1;
            IF v_head IS NOT NULL THEN
                v_todo(v_todo.COUNT + 1) := v_head;
                v_head := NULL;
            END IF;
            v_todo(v_todo.COUNT + 1) := '  ' || v_look || '. ' || p_text;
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

    -- A setting of the teachers' app: what it is, and whether that is right. p_good is a
    -- pattern, or NULL when nothing may be there.
    PROCEDURE setting (p_column IN VARCHAR2, p_name IN VARCHAR2, p_good IN VARCHAR2, p_words IN VARCHAR2) IS
        v_is VARCHAR2(4000);
    BEGIN
        IF NOT sees('APEX_APPLICATIONS', p_column) THEN
            say('NOTE', p_name || ': not readable here. Check it by hand: ' || p_words);
            RETURN;
        END IF;
        v_is := TRIM(REGEXP_REPLACE(ask('SELECT ' || p_column || ' FROM apex_applications WHERE application_id = ' || c_app), '\s+', ' '));
        yes(CASE WHEN p_good IS NULL THEN v_is IS NULL ELSE v_is IS NOT NULL AND REGEXP_LIKE(v_is, p_good, 'i') END,
            p_name || ': ' || NVL(v_is, 'nothing'), p_name || ' is "' || NVL(v_is, 'empty') || '". ' || p_words);
    END setting;

    PROCEDURE seconds (p_column IN VARCHAR2, p_name IN VARCHAR2, p_most IN NUMBER, p_words IN VARCHAR2) IS
        v_is NUMBER;
    BEGIN
        IF NOT sees('APEX_APPLICATIONS', p_column) THEN
            say('NOTE', p_name || ': not readable here. Check it by hand: ' || p_words);
            RETURN;
        END IF;
        v_is := ask('SELECT ' || p_column || ' FROM apex_applications WHERE application_id = ' || c_app);
        yes(v_is BETWEEN 1 AND p_most, p_name || ': ' || v_is || ' seconds',
            p_name || ' is ' || NVL(TO_CHAR(v_is), 'empty') || '. ' || p_words);
    END seconds;

    -- The authorization scheme itself (docs/TEACHER_SIGN_IN.md). "Once per session" would be
    -- the worst mistake: page 1 is open before the code is typed, and all the others with it.
    PROCEDURE scheme IS
        c_from CONSTANT VARCHAR2(200) := ' FROM apex_application_authorization WHERE application_id = ' || c_app || ' AND LOWER(authorization_scheme_name) = ''second sign-in step''';
        -- the code of the function: an attribute of its own, or since APEX 26 a part of all attributes
        c_code CONSTANT VARCHAR2(200) := CASE WHEN sees('APEX_APPLICATION_AUTHORIZATION', 'ATTRIBUTES') THEN 'NVL(attribute_01, JSON_VALUE(attributes, ''$.plsql_function_body''))' ELSE 'attribute_01' END;
        v_bad  VARCHAR2(1000);
        PROCEDURE check_it (p_good IN VARCHAR2, p_words IN VARCHAR2) IS
        BEGIN
            IF NVL(ask('SELECT COUNT(*)' || c_from || ' AND ' || p_good), 0) = 0 THEN
                v_bad := v_bad || ' ' || p_words;
            END IF;
        END check_it;
    BEGIN
        IF NOT sees('APEX_APPLICATION_AUTHORIZATION', 'CACHING') THEN
            say('NOTE', 'the authorization scheme cannot be read here. Check it by hand: docs/TEACHER_SIGN_IN.md.');
        ELSIF ask('SELECT COUNT(*)' || c_from) = 0 THEN
            say('LOOK', 'there is no "Second sign-in step". Make it under Shared Components > Authorization Schemes (docs/TEACHER_SIGN_IN.md).');
        ELSE
            check_it('UPPER(scheme_type) LIKE ''%FUNCTION RETURNING BOOLEAN%''', 'Scheme Type: PL/SQL Function Returning Boolean.');
            check_it('REGEXP_REPLACE(LOWER(' || c_code || '), ''\s'') = ''returnstso_guard.page_allowed(:app_page_id);''', 'PL/SQL Function Body: RETURN stso_guard.page_allowed(:APP_PAGE_ID);');
            check_it('LOWER(caching) LIKE ''once per page view%''', 'Validate authorization scheme: Once per page view.');
            check_it('LOWER(error_message) LIKE ''open the first page%''', 'Error message: Open the first page and type your sign-in code.');
            yes(v_bad IS NULL, 'the scheme "Second sign-in step" asks stso_guard at every page', 'change the authorization scheme "Second sign-in step":' || v_bad);
        END IF;
    END scheme;

    -- Static Application Files: is every file of the zip there, and as long as in the zip?
    PROCEDURE files IS
        c_from  CONSTANT VARCHAR2(200) := ' FROM apex_application_static_files WHERE application_id = ' || c_app || ' AND file_name = ''';
        c_all   CONSTANT PLS_INTEGER := REGEXP_COUNT(c_files, '\S+') / 2;
        v_name  VARCHAR2(200);
        v_size  NUMBER;
        v_none  VARCHAR2(2000);
        v_other VARCHAR2(2000);
    BEGIN
        IF NOT sees('APEX_APPLICATION_STATIC_FILES', 'FILE_CONTENT') THEN
            say('NOTE', 'the files cannot be read here. Are the ' || c_all || ' files of install/app-files.zip there?');
            RETURN;
        END IF;
        FOR i IN 1 .. c_all LOOP
            v_name := REGEXP_SUBSTR(c_files, '\S+', 1, 2 * i - 1);
            v_size := ask('SELECT MAX(DBMS_LOB.GETLENGTH(file_content))' || c_from || v_name || '''');
            IF v_size IS NULL THEN
                v_none := v_none || ', ' || v_name;
            ELSIF v_size <> TO_NUMBER(REGEXP_SUBSTR(c_files, '\S+', 1, 2 * i)) THEN
                v_other := v_other || ', ' || v_name;
            END IF;
        END LOOP;
        IF ask('SELECT COUNT(*)' || c_from || 'app-files.zip''') > 0 THEN
            say('LOOK', 'app-files.zip lies there as one file. Delete it and upload it again, with "Unzip File" switched on.');
        END IF;
        IF v_none IS NOT NULL THEN
            say('LOOK', 'not there: ' || SUBSTR(v_none, 3) || '. Upload install/app-files.zip.');
        END IF;
        IF v_other IS NOT NULL THEN
            say('LOOK', 'another version than in install/app-files.zip: ' || SUBSTR(v_other, 3) || '. Upload the zip again.');
        END IF;
        IF v_none IS NULL AND v_other IS NULL THEN
            say('OK', 'all ' || c_all || ' files of install/app-files.zip are there, in this version');
        END IF;
    END files;
BEGIN
    DBMS_OUTPUT.PUT_LINE('Security check of ' || TO_CHAR(c_now, 'DD Mon YYYY, HH24:MI', 'NLS_DATE_LANGUAGE=ENGLISH') || ' (Malaysia time)');

    -- -----------------------------------------------------------------
    head('The scripts');
    v_text := NULL;
    FOR r IN (SELECT 'STSO_SECURE' AS p, '09_rest_api.sql' AS f FROM dual UNION ALL
              SELECT 'STSO_TODO',     '10_teacher_todo.sql'      FROM dual UNION ALL
              SELECT 'STSO_RECEIPTS', '12_payment_proofs.sql'    FROM dual UNION ALL
              SELECT 'STSO_AUTH',     '13_student_login.sql'     FROM dual UNION ALL
              SELECT 'STSO_SIGN',     '15_loan_signature.sql'    FROM dual UNION ALL
              SELECT 'STSO_STORE',    '16_store_checks.sql'      FROM dual UNION ALL
              SELECT 'STSO_CLUBS',    '18_club_loans.sql'        FROM dual UNION ALL
              SELECT 'STSO_ASSETS',   '20_instrument_record.sql' FROM dual UNION ALL
              SELECT 'STSO_LISTS',    '28_real_lists.sql'        FROM dual UNION ALL
              SELECT 'STSO_MAIL',     '26_emails.sql'            FROM dual) LOOP
        IF NOT has(r.p) THEN
            v_text := v_text || ', ' || r.f;
        END IF;
    END LOOP;
    yes(v_text IS NULL, 'every part of install/database.sql is in', 'not in this database: ' || SUBSTR(v_text, 3) || '. Run install/database.sql.');
    yes(has('STSO_GUARD'), '22_teacher_sign_in.sql was run', '22_teacher_sign_in.sql was not run on this database.');
    SELECT COUNT(*), LISTAGG(LOWER(object_name), ', ' ON OVERFLOW TRUNCATE) WITHIN GROUP (ORDER BY object_name)
      INTO v_n, v_text
      FROM user_objects
     WHERE status <> 'VALID' AND object_type NOT LIKE 'MATERIALIZED%';
    yes(v_n = 0, 'everything compiles', 'does not compile: ' || v_text || '. Run install/database.sql again.');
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
    head('The teachers'' app: App Builder > application ' || c_app || ' > Shared Components > Security Attributes');
    IF sees('APEX_APPLICATIONS') AND ask('SELECT COUNT(*) FROM apex_applications WHERE application_id = ' || c_app) = 1 THEN
        scheme;
        setting('AUTHORIZATION_SCHEME', 'Authorization Scheme', '^second sign-in step$', 'Choose "Second sign-in step".');
        setting('AUTHORIZE_PUBLIC_PAGES', 'Run on Public Pages', '^no$', 'Switch it off.');
        setting('REJOIN_EXISTING_SESSIONS', 'Rejoin Sessions', '^disabled$', 'Set it to Disabled.');
        setting('DEEP_LINKING', 'Deep Linking', '^disabled$', 'Set it to Disabled.');
        seconds('MAXIMUM_SESSION_LIFE_SECONDS', 'Maximum Session Length in Seconds', 28800, 'Set 28800 (8 hours).');
        seconds('MAXIMUM_SESSION_IDLE_SECONDS', 'Maximum Session Idle Time in Seconds', 3600, 'Set 3600 (1 hour).');
        setting('SESSION_STATE_PROTECTION', 'Session State Protection', '^enabled$', 'Set it to Enabled.');
        setting('BROWSER_CACHE', 'Cache', '^disabled$', 'Set it to Disabled, so that the Back button shows nothing after signing out.');
        setting('BROWSER_FRAME', 'Embed in Frames', '^deny$', 'Set it to Deny.');
        setting('HTML_ESCAPING_MODE', 'HTML Escaping Mode', '^extended$', 'Set it to Extended.');
        setting('RUNTIME_API_USAGE', 'Runtime API Usage', NULL, 'Tick nothing there.');

        head('The teachers'' app: its files, and its pages');
        files;
        setting('CSS_FILE_URLS', 'CSS File URLs', '(^| )#APP_FILES#stso#MIN#\.css( |$)', 'Put #APP_FILES#stso#MIN#.css under User Interface Attributes > CSS > File URLs.');
        setting('JAVASCRIPT_FILE_URLS', 'JavaScript File URLs', '^#APP_FILES#stso-theme\.js #APP_FILES#stso-teachers\.js$',
                'Under User Interface Attributes > JavaScript > File URLs belong two lines and nothing else: #APP_FILES#stso-theme.js, then #APP_FILES#stso-teachers.js.');
        IF sees('APEX_APPLICATION_PAGE_REGIONS', 'HTML_DOM_ID') THEN
            v_n := ask('SELECT COUNT(*) FROM apex_application_page_regions WHERE application_id = ' || c_app
                    || ' AND page_id = 1 AND html_dom_id = ''todo'' AND LOWER(region_source) LIKE ''%return stso_todo.render;%''');
            yes(v_n = 1, 'page 1 has the To do list', 'page 1 has no Dynamic Content region with the HTML DOM ID todo and the code RETURN stso_todo.render; (README.md > How the teachers'' app is put together).');
        END IF;
        IF sees('APEX_APPLICATION_PAGE_PROC', 'PROCESS_POINT_CODE') THEN
            v_n := ask('SELECT COUNT(*) FROM apex_application_page_proc WHERE application_id = ' || c_app
                    || ' AND page_id = 1 AND process_name = ''TODO_ACTION'' AND process_point_code = ''ON_DEMAND'' AND LOWER(process_source) LIKE ''%stso_todo.ajax;%''');
            yes(v_n = 1, 'page 1 has the Ajax callback of the buttons', 'page 1 has no Ajax Callback named TODO_ACTION with the code stso_todo.ajax; (README.md > How the teachers'' app is put together).');
        END IF;
        IF sees('APEX_APPLICATION_PAGE_ITEMS', 'IS_REQUIRED') THEN
            v_text := ask('SELECT LISTAGG(item_name || '' (page '' || page_id || '')'', '', '') WITHIN GROUP (ORDER BY page_id, item_name) FROM apex_application_page_items WHERE application_id = ' || c_app
                       || ' AND REGEXP_LIKE(item_name, ''_(IC_NO|PHONE_NO)$'') AND is_required IN (''Yes'', ''Y'')');
            yes(v_text IS NULL, 'a student can be saved without an IC number and a phone number',
                'a student cannot be saved without ' || v_text || '. In that item: Validation > Value Required off (docs/REAL_LISTS.md).');
        END IF;
        IF sees('APEX_APPLICATION_PAGES', 'PAGE_REQUIRES_AUTHENTICATION') THEN
            v_text := ask('SELECT LISTAGG(page_id, '', '') WITHIN GROUP (ORDER BY page_id) FROM apex_application_pages WHERE application_id = ' || c_app
                       || ' AND page_id NOT IN (0, 9999) AND page_requires_authentication IN (''No'', ''N'')');
            yes(v_text IS NULL, 'every page but the sign-in page needs a password', 'pages that anybody can open: ' || v_text);
        END IF;
    ELSE
        say('NOTE', 'the app cannot be read here. Check its settings by hand with the list in README.md > "Keeping it safe".');
    END IF;

    -- -----------------------------------------------------------------
    head('The workspace: Administration');
    IF sees('APEX_WORKSPACE_APEX_USERS', 'IS_APPLICATION_DEVELOPER') THEN
        v_n := ask('SELECT COUNT(*) FROM apex_workspace_apex_users WHERE is_admin = ''Yes'' OR is_application_developer = ''Yes''');
        v_text := ask('SELECT LISTAGG(LOWER(user_name), '', '' ON OVERFLOW TRUNCATE) WITHIN GROUP (ORDER BY user_name) FROM apex_workspace_apex_users WHERE is_admin = ''Yes'' OR is_application_developer = ''Yes''');
        yes(v_n <= 2, 'these can open App Builder and SQL Workshop: ' || v_text,
            v_n || ' accounts can open App Builder and SQL Workshop: ' || v_text || '. Two people at most. For the others: Manage Users and Groups, neither administrator nor developer.');
    ELSE
        say('NOTE', 'who can open App Builder and SQL Workshop cannot be read here. Look under Manage Users and Groups: two people at most.');
    END IF;
    say('NOTE', 'not to be seen from here: Manage Service > Set Workspace Preferences > Account Login Control. Locking on, with at most 5 wrong tries.');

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
        say('NOTE', 'none yet. Everything else works without them.');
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
                                         WHEN v_look = 1 THEN '1 line says LOOK:'
                                         ELSE v_look || ' lines say LOOK. Here they are together:' END);
    FOR i IN 1 .. v_todo.COUNT LOOP
        DBMS_OUTPUT.PUT_LINE(v_todo(i));
    END LOOP;
END;
/
