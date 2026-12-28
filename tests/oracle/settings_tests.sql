-- =====================================================================
-- Runs sql/25_security_check.sql on an app that is set up as README.md says, and then with
-- one thing wrong after the other. Each has to give exactly one more line with LOOK.
--
-- Run by tests/oracle/run.sh. The app is a stand-in: stubs.sql has the tables that look
-- like the views of APEX, with the values that the real APEX 26.2 shows in them. This puts
-- everything back as it was.
-- =====================================================================
SET SERVEROUTPUT ON SIZE UNLIMITED FORMAT WRAPPED

DECLARE
    TYPE t_lines IS TABLE OF PLS_INTEGER INDEX BY VARCHAR2(4000);
    g_pass    PLS_INTEGER := 0;
    g_fail    PLS_INTEGER := 0;
    g_sql     CLOB;                -- the script
    g_out     CLOB;                -- what it said
    g_look    t_lines;             -- its lines with LOOK
    g_always  t_lines;             -- those that it says also when the app is right
    v_from    PLS_INTEGER;
    v_list    VARCHAR2(2000);
    v_blob    BLOB;
    v_part    VARCHAR2(32767);
    v_line    VARCHAR2(4000);
    v_missed  VARCHAR2(4000);

    PROCEDURE yes (p_name IN VARCHAR2, p_true IN BOOLEAN, p_got IN VARCHAR2 DEFAULT NULL) IS
    BEGIN
        IF p_true THEN g_pass := g_pass + 1; ELSE g_fail := g_fail + 1; END IF;
        DBMS_OUTPUT.PUT_LINE(CASE WHEN p_true THEN 'PASS  ' ELSE 'FAIL  ' END || p_name || CASE WHEN p_true THEN NULL ELSE '  (' || SUBSTR(p_got, 1, 1500) || ')' END);
    END yes;

    PROCEDURE read_25 IS
        v_file  BFILE := BFILENAME('STSO_SQL', '25_security_check.sql');
        v_to    INTEGER := 1;
        v_start INTEGER := 1;
        v_lang  INTEGER := DBMS_LOB.DEFAULT_LANG_CTX;
        v_warn  INTEGER;
        v_first INTEGER;
    BEGIN
        DBMS_LOB.CREATETEMPORARY(g_sql, TRUE);
        DBMS_LOB.OPEN(v_file, DBMS_LOB.LOB_READONLY);
        DBMS_LOB.LOADCLOBFROMFILE(g_sql, v_file, DBMS_LOB.LOBMAXSIZE, v_to, v_start, NLS_CHARSET_ID('AL32UTF8'), v_lang, v_warn);
        DBMS_LOB.CLOSE(v_file);
        v_first := INSTR(g_sql, CHR(10) || 'DECLARE') + 1;
        g_sql := SUBSTR(g_sql, v_first, INSTR(g_sql, CHR(10) || 'END;', -1) + 5 - v_first);
    END read_25;

    PROCEDURE run_25 IS
        v_mine DBMS_OUTPUT.CHARARR;
        v_its  DBMS_OUTPUT.CHARARR;
        v_a    INTEGER := 1000000;
        v_b    INTEGER := 1000000;
    BEGIN
        DBMS_OUTPUT.GET_LINES(v_mine, v_a);
        EXECUTE IMMEDIATE g_sql;
        DBMS_OUTPUT.GET_LINES(v_its, v_b);
        FOR i IN 1 .. v_a LOOP
            DBMS_OUTPUT.PUT_LINE(v_mine(i));
        END LOOP;
        g_out := ' ';
        g_look.DELETE;
        FOR i IN 1 .. v_b LOOP
            g_out := g_out || v_its(i) || CHR(10);
            IF v_its(i) LIKE '  LOOK %' THEN
                g_look(TRIM(SUBSTR(v_its(i), 10))) := 1;
            END IF;
        END LOOP;
    END run_25;

    -- One thing wrong: the script says p_says, and nothing else that it did not say before
    PROCEDURE try (p_name IN VARCHAR2, p_change IN VARCHAR2, p_says IN VARCHAR2) IS
        v_line VARCHAR2(4000);
        v_new  VARCHAR2(32767);
        v_n    PLS_INTEGER := 0;
        v_rows PLS_INTEGER;
    BEGIN
        SAVEPOINT before_it;
        EXECUTE IMMEDIATE p_change;
        v_rows := SQL%ROWCOUNT;
        run_25;
        v_line := g_look.FIRST;
        WHILE v_line IS NOT NULL LOOP
            IF NOT g_always.EXISTS(v_line) THEN
                v_n := v_n + 1;
                v_new := v_new || ' [' || v_line || ']';
            END IF;
            v_line := g_look.NEXT(v_line);
        END LOOP;
        ROLLBACK TO before_it;
        yes(p_name, v_rows > 0 AND v_n = 1 AND INSTR(v_new, p_says) > 0, v_rows || ' rows changed, ' || v_n || ' new lines:' || v_new);
    END try;

    PROCEDURE try_app (p_column IN VARCHAR2, p_wrong IN VARCHAR2, p_says IN VARCHAR2) IS
    BEGIN
        try('G2 ' || p_column, 'UPDATE apex_applications SET ' || p_column || ' = ' || NVL(p_wrong, 'NULL'), p_says);
    END try_app;
BEGIN
    read_25;

    -- The files of the app, each as long as the script expects it. tests/install.test.mjs
    -- checks that the list in the script is the list of the zip.
    v_from := INSTR(g_sql, 'c_files CONSTANT');
    v_list := REGEXP_REPLACE(SUBSTR(g_sql, INSTR(g_sql, ':=', v_from) + 2, INSTR(g_sql, ';', v_from) - INSTR(g_sql, ':=', v_from) - 2), '[''|[:space:]]+', ' ');
    FOR i IN 1 .. REGEXP_COUNT(v_list, '\S+') / 2 LOOP
        INSERT INTO apex_application_static_files (application_id, file_name, file_content)
        VALUES (166554, REGEXP_SUBSTR(v_list, '\S+', 1, 2 * i - 1), EMPTY_BLOB()) RETURNING file_content INTO v_blob;
        DBMS_LOB.WRITE(v_blob, 1, TO_NUMBER(REGEXP_SUBSTR(v_list, '\S+', 1, 2 * i)), HEXTORAW('00'));
    END LOOP;

    SAVEPOINT files_are_in;

    -- ---------- everything right ----------
    run_25;
    g_always := g_look;
    v_part := SUBSTR(g_out, INSTR(g_out, 'The teachers'' app: App Builder'), INSTR(g_out, 'What is open to the internet') - INSTR(g_out, 'The teachers'' app: App Builder'));
    DBMS_OUTPUT.PUT_LINE(v_part);
    yes('G1 an app that is set up as README.md says has nothing to look at', INSTR(v_part, 'LOOK') = 0 AND REGEXP_COUNT(v_part, '  OK ') >= 18, v_part);

    -- ---------- one setting of Security Attributes wrong ----------
    try_app('authorization_scheme',         NULL,                          'Authorization Scheme is "empty". Choose "Second sign-in step".');
    try_app('authorization_scheme',         '''Must Not Be Public User''', 'Authorization Scheme is "Must Not Be Public User". Choose "Second sign-in step".');
    try_app('authorize_public_pages',       '''Yes''',                     'Run on Public Pages is "Yes". Switch it off.');
    try_app('rejoin_existing_sessions',     '''Enabled for All Sessions''', 'Rejoin Sessions is "Enabled for All Sessions".');
    try_app('deep_linking',                 '''Enabled''',                 'Deep Linking is "Enabled".');
    try_app('maximum_session_life_seconds', NULL,                          'Maximum Session Length in Seconds is empty. Set 28800');
    try_app('maximum_session_life_seconds', '43200',                       'Maximum Session Length in Seconds is 43200. Set 28800');
    try_app('maximum_session_idle_seconds', '0',                           'Maximum Session Idle Time in Seconds is 0. Set 3600');
    try_app('session_state_protection',     '''Disabled''',                'Session State Protection is "Disabled".');
    try_app('browser_cache',                '''Enabled''',                 'Cache is "Enabled".');
    try_app('browser_frame',                '''Allow from same origin''',  'Embed in Frames is "Allow from same origin". Set it to Deny.');
    try_app('html_escaping_mode',           '''Basic''',                   'HTML Escaping Mode is "Basic".');
    try_app('runtime_api_usage',            '''T:O''',                     'Runtime API Usage is "T:O". Tick nothing there.');
    try_app('css_file_urls',                NULL,                          'CSS File URLs is "empty". Put #APP_FILES#stso#MIN#.css');
    try_app('javascript_file_urls',         '''#APP_FILES#stso-teachers.js''', 'JavaScript File URLs is "#APP_FILES#stso-teachers.js".');
    try_app('javascript_file_urls',         'javascript_file_urls || CHR(13) || CHR(10) || ''#APP_FILES#stso-mail.js''', 'belong two lines and nothing else');

    -- ---------- the scheme itself ----------
    try('G3 no scheme',               'DELETE FROM apex_application_authorization', 'there is no "Second sign-in step"');
    try('G3 once per session',        'UPDATE apex_application_authorization SET caching = ''Once per session''', '"Second sign-in step": Validate authorization scheme: Once per page view.');
    try('G3 another function',        'UPDATE apex_application_authorization SET attributes = ''{"plsql_function_body":"return true;"}''', '"Second sign-in step": PL/SQL Function Body: RETURN stso_guard.page_allowed(:APP_PAGE_ID);');
    try('G3 another type',            'UPDATE apex_application_authorization SET scheme_type = ''Is In Role or Group''', '"Second sign-in step": Scheme Type:');
    try('G3 another message',         'UPDATE apex_application_authorization SET error_message = ''No.''', '"Second sign-in step": Error message: Open the first page');

    UPDATE apex_application_authorization SET attribute_01 = 'RETURN  stso_guard.page_allowed( :APP_PAGE_ID );' || CHR(10), attributes = NULL;
    run_25;
    yes('G3 the function where an older APEX has it', g_look.COUNT = g_always.COUNT, g_look.COUNT || ' lines');
    ROLLBACK TO files_are_in;

    -- ---------- the files ----------
    try('G4 one file is missing',     'DELETE FROM apex_application_static_files WHERE file_name = ''stso-lists.js''', 'not there: stso-lists.js. Upload install/app-files.zip.');
    try('G4 two are older',           'UPDATE apex_application_static_files SET file_content = HEXTORAW(''00'') WHERE file_name IN (''stso.css'', ''stso-guard.js'')', 'another version than in install/app-files.zip: stso-guard.js, stso.css. Upload the zip again.');
    try('G4 the zip was not unpacked', 'INSERT INTO apex_application_static_files (application_id, file_name, file_content) VALUES (166554, ''app-files.zip'', HEXTORAW(''00''))', 'app-files.zip lies there as one file.');

    -- ---------- the pages, and who can change them ----------
    try('G5 no To do region',         'UPDATE apex_application_page_regions SET html_dom_id = NULL', 'page 1 has no Dynamic Content region');
    try('G5 no callback',             'DELETE FROM apex_application_page_proc', 'page 1 has no Ajax Callback named TODO_ACTION');
    try('G5 the IC number is required', 'UPDATE apex_application_page_items SET is_required = ''Yes'' WHERE item_name = ''P5_IC_NO''', 'a student cannot be saved without P5_IC_NO (page 5).');
    try('G5 a page without a password', 'UPDATE apex_application_pages SET page_requires_authentication = ''No'' WHERE page_id = 5', 'pages that anybody can open: 5');
    try('G5 a third developer',       'INSERT INTO apex_workspace_apex_users (user_name, is_admin, is_application_developer) VALUES (''ZT_THIRD'', ''No'', ''Yes'')', '3 accounts can open App Builder and SQL Workshop: zt_maker, zt_second, zt_third.');

    ROLLBACK;
    run_25;
    yes('G6 everything is as before', INSTR(g_out, 'not there: ') > 0);   -- the files were only here

    -- ---------- the list at the end ----------
    v_part := SUBSTR(g_out, INSTR(g_out, ' lines say LOOK. Here they are together:'));
    v_line := g_look.FIRST;
    WHILE v_line IS NOT NULL LOOP
        IF INSTR(v_part, '. ' || v_line || CHR(10)) = 0 THEN
            v_missed := v_missed || ' [' || v_line || ']';
        END IF;
        v_line := g_look.NEXT(v_line);
    END LOOP;
    yes('G7 the end repeats every line with LOOK, under its heading', v_missed IS NULL AND g_look.COUNT > 1 AND REGEXP_COUNT(v_part, '^  [0-9]+\. ', 1, 'm') = g_look.COUNT
        AND INSTR(v_part, CHR(10) || 'The teachers'' app: its files, and its pages' || CHR(10) || '  ') > 0 AND INSTR(v_part, '  OK') = 0, v_missed || CHR(10) || v_part);
    DBMS_OUTPUT.PUT_LINE(CHR(10) || 'Result: ' || g_pass || ' passed, ' || g_fail || ' failed');
EXCEPTION
    WHEN OTHERS THEN
        ROLLBACK;
        DBMS_OUTPUT.PUT_LINE('FAIL  this ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE);
END;
/
