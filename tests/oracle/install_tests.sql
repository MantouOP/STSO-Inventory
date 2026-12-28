-- =====================================================================
-- Runs the two made files of install/ as somebody would by hand: database.sql with a
-- mistake in it, way-back.sql to the version that is live, and database.sql again.
--
-- Run by tests/oracle/run.sh after 22 and 26 and their tests, so there are teachers with a
-- second sign-in step, logins and emails. Afterwards 22 has to run again, as README.md
-- says. Never run this on oracleapex.com.
--
-- After every block RESET_PACKAGE, on its own because it empties DBMS_OUTPUT too: a session
-- forgets what it knows of a package when another version comes in, and SQL Workshop starts
-- a new one for every script.
-- =====================================================================
SET SERVEROUTPUT ON SIZE UNLIMITED FORMAT WRAPPED

CREATE TABLE stub_result (ok NUMBER);

CREATE OR REPLACE PACKAGE stub_install AS
    g_out  CLOB;                -- what the last file said
    g_err  VARCHAR2(4000);      -- the error it ended with
    -- The big block of a file in install/, without the / after it
    FUNCTION  read_file (p_name IN VARCHAR2) RETURN CLOB;
    -- The same with p_from changed into p_to, which has to be there once
    FUNCTION  changed   (p_sql IN CLOB, p_from IN VARCHAR2, p_to IN VARCHAR2) RETURN CLOB;
    PROCEDURE run_it    (p_what IN VARCHAR2, p_sql IN CLOB);
    PROCEDURE yes       (p_name IN VARCHAR2, p_true IN BOOLEAN, p_got IN VARCHAR2 DEFAULT NULL);
    -- How many of these packages, triggers and jobs there are, and how many objects do not compile
    FUNCTION  objects   (p_like IN VARCHAR2) RETURN PLS_INTEGER;
    FUNCTION  broken    RETURN PLS_INTEGER;
    -- Signs a student in on the website, and gives the name that it shows
    FUNCTION  student   (p_email IN VARCHAR2, p_password IN VARCHAR2) RETURN VARCHAR2;
END stub_install;
/
CREATE OR REPLACE PACKAGE BODY stub_install AS
    FUNCTION read_file (p_name IN VARCHAR2) RETURN CLOB IS
        v_file  BFILE := BFILENAME('STSO_INSTALL', p_name);
        v_all   CLOB;
        v_to    INTEGER := 1;
        v_start INTEGER := 1;
        v_lang  INTEGER := DBMS_LOB.DEFAULT_LANG_CTX;
        v_warn  INTEGER;
        v_first INTEGER;
    BEGIN
        DBMS_LOB.CREATETEMPORARY(v_all, TRUE);
        DBMS_LOB.OPEN(v_file, DBMS_LOB.LOB_READONLY);
        DBMS_LOB.LOADCLOBFROMFILE(v_all, v_file, DBMS_LOB.LOBMAXSIZE, v_to, v_start, NLS_CHARSET_ID('AL32UTF8'), v_lang, v_warn);
        DBMS_LOB.CLOSE(v_file);
        v_first := INSTR(v_all, CHR(10) || 'DECLARE' || CHR(10)) + 1;
        RETURN SUBSTR(v_all, v_first, INSTR(v_all, CHR(10) || '/' || CHR(10)) - v_first);
    END read_file;

    FUNCTION changed (p_sql IN CLOB, p_from IN VARCHAR2, p_to IN VARCHAR2) RETURN CLOB IS
        v_times PLS_INTEGER := (LENGTH(p_sql) - NVL(LENGTH(REPLACE(p_sql, p_from)), 0)) / LENGTH(p_from);
    BEGIN
        IF v_times <> 1 THEN
            yes('this is in the file once: ' || p_from, FALSE, v_times || ' times');
        END IF;
        RETURN REPLACE(p_sql, p_from, p_to);
    END changed;

    PROCEDURE run_it (p_what IN VARCHAR2, p_sql IN CLOB) IS
        v_mine DBMS_OUTPUT.CHARARR;
        v_its  DBMS_OUTPUT.CHARARR;
        v_a    INTEGER := 1000000;
        v_b    INTEGER := 1000000;
    BEGIN
        DBMS_OUTPUT.GET_LINES(v_mine, v_a);
        g_err := NULL;
        BEGIN
            EXECUTE IMMEDIATE p_sql;
        EXCEPTION
            WHEN OTHERS THEN g_err := SUBSTR(DBMS_UTILITY.FORMAT_ERROR_STACK, 1, 4000);
        END;
        DBMS_OUTPUT.GET_LINES(v_its, v_b);
        FOR i IN 1 .. v_a LOOP
            DBMS_OUTPUT.PUT_LINE(v_mine(i));
        END LOOP;
        DBMS_OUTPUT.PUT_LINE(CHR(10) || '--- ' || p_what || ' ---');
        g_out := ' ';
        FOR i IN 1 .. v_b LOOP
            g_out := g_out || v_its(i) || CHR(10);
            DBMS_OUTPUT.PUT_LINE('      | ' || v_its(i));
        END LOOP;
        DBMS_OUTPUT.PUT_LINE('      > ' || REPLACE(NVL(g_err, 'no error'), CHR(10), CHR(10) || '      > '));
    END run_it;

    PROCEDURE yes (p_name IN VARCHAR2, p_true IN BOOLEAN, p_got IN VARCHAR2 DEFAULT NULL) IS
        PRAGMA AUTONOMOUS_TRANSACTION;
    BEGIN
        INSERT INTO stub_result VALUES (CASE WHEN p_true THEN 1 ELSE 0 END);
        COMMIT;
        DBMS_OUTPUT.PUT_LINE(CASE WHEN p_true THEN 'PASS  ' ELSE 'FAIL  ' END || p_name || CASE WHEN p_true THEN NULL ELSE '  (' || SUBSTR(p_got, 1, 1500) || ')' END);
    END yes;

    FUNCTION objects (p_like IN VARCHAR2) RETURN PLS_INTEGER IS
        v_n PLS_INTEGER;
    BEGIN
        SELECT COUNT(*) INTO v_n FROM user_objects WHERE object_name LIKE p_like ESCAPE '\' AND object_type IN ('PACKAGE', 'TRIGGER', 'JOB');
        RETURN v_n;
    END objects;

    FUNCTION broken RETURN PLS_INTEGER IS
        v_n PLS_INTEGER;
    BEGIN
        SELECT COUNT(*) INTO v_n FROM user_objects WHERE status <> 'VALID';
        RETURN v_n;
    END broken;

    FUNCTION student (p_email IN VARCHAR2, p_password IN VARCHAR2) RETURN VARCHAR2 IS
        v_token VARCHAR2(200);
        v_name  VARCHAR2(200);
    BEGIN
        stub_http.g_form('email') := p_email;
        stub_http.g_form('password') := p_password;
        stub_http.post('auth/login');
        IF stub_http.g_status <> 200 THEN
            RETURN 'login ' || stub_http.g_status || ' ' || DBMS_LOB.SUBSTR(stub_http.g_body, 300, 1);
        END IF;
        SELECT JSON_VALUE(stub_http.g_body, '$.token') INTO v_token FROM dual;
        stub_http.g_form('token') := v_token;
        stub_http.post('me/data');
        SELECT JSON_VALUE(stub_http.g_body, '$.me.name') INTO v_name FROM dual;
        RETURN NVL(v_name, 'me/data ' || stub_http.g_status);
    END student;
END stub_install;
/

-- ---------- it stops at the first error, and says where ----------
DECLARE
    v_new   CLOB;
    v_line  PLS_INTEGER;
    v_text  VARCHAR2(4000);
BEGIN
    stub_session.sign_in('MAKER@STSO.EXAMPLE.COM', '7001', '4500');   -- SQL Workshop
    v_new := stub_install.read_file('database.sql');

    stub_install.run_it('database.sql, and a package in it does not compile',
        stub_install.changed(v_new, 'FUNCTION default_rounds RETURN PLS_INTEGER IS', 'FUNCTION default_rounds RETURN PLS_INTEGER IS v_wrong no_such_type;'));
    stub_install.yes('N01 it says which part and which statement, and what does not compile',
        stub_install.g_err LIKE 'ORA-20990: STOPPED in part 4 of 10, student logins (13_student_login.sql, the statement in line %). Parts 1 to 3 are in. Nothing after this statement was done. Oracle says: package body stso_auth does not compile%NO_SUCH_TYPE%must be declared%', stub_install.g_err);
    v_line := REGEXP_SUBSTR(stub_install.g_err, 'line (\d+): PLS', 1, 1, NULL, 1) - REGEXP_SUBSTR(stub_install.g_err, 'statement in line (\d+)', 1, 1, NULL, 1) + 1;
    SELECT MAX(text) INTO v_text FROM user_source WHERE name = 'STSO_AUTH' AND type = 'PACKAGE BODY' AND line = v_line;
    stub_install.yes('N02 the line it names is that line of the script', INSTR(v_text, 'no_such_type') > 0, v_line || ': ' || v_text);
    stub_install.yes('N03 nothing after it was done', INSTR(stub_install.g_out, 'Part 4 of 10') > 0 AND INSTR(stub_install.g_out, 'Part 5 of 10') = 0 AND INSTR(stub_install.g_out, 'DONE') = 0, stub_install.g_out);

    stub_install.run_it('database.sql, and a statement in it goes wrong',
        stub_install.changed(v_new, q'[part('10_teacher_todo.sql', 'the teachers'' page');]',
                             q'[part('10_teacher_todo.sql', 'the teachers'' page'); add('BEGIN RAISE_APPLICATION_ERROR(-20409, ''made up''); END;'); run(7);]'));
    stub_install.yes('N04 any other error stops it too',
        stub_install.g_err LIKE 'ORA-20990: STOPPED in part 2 of 10, the teachers'' page (10_teacher_todo.sql, the statement in line 7). Part 1 is in. Nothing after%Oracle says: ORA-20409: made up%' AND INSTR(stub_install.g_out, 'Part 3 of 10') = 0, stub_install.g_err);

    stub_install.run_it('database.sql in another schema', REPLACE(v_new, '''LOAN_ITEM''', '''NO_SUCH_TABLE'''));
    stub_install.yes('N05 it does nothing in a schema that is not the one of STSO', stub_install.g_err LIKE 'ORA-20990: STOPPED before part 1, nothing was changed%' AND INSTR(stub_install.g_out, 'Part 1 of') = 0, stub_install.g_err);

    stub_install.run_it('way-back.sql, and the app still asks for the second sign-in step', stub_install.read_file('way-back.sql'));
    stub_install.yes('N06 the teachers'' app has to go back first', stub_install.g_err LIKE 'ORA-20990: STOPPED in part 1 of 7, %ORA-20991: Put the teachers'' app back first%', stub_install.g_err);
    stub_install.yes('N07 and nothing was taken out', stub_install.objects('TRG\_IN\_%') = 8 AND stub_install.objects('STSO\_MAIL') = 1, stub_install.objects('TRG\_IN\_%'));
END;
/
EXEC DBMS_SESSION.RESET_PACKAGE
SET SERVEROUTPUT ON SIZE UNLIMITED FORMAT WRAPPED

-- ---------- the way back ----------
DECLARE
    v_n PLS_INTEGER;
BEGIN
    UPDATE apex_applications SET authorization_scheme = NULL;
    COMMIT;
    stub_session.sign_in('MAKER@STSO.EXAMPLE.COM', '7001', '4500');
    stub_install.run_it('way-back.sql', stub_install.read_file('way-back.sql'));
    stub_install.yes('N08 it runs to its end, also after a stop in the middle', stub_install.g_err IS NULL AND INSTR(stub_install.g_out, 'DONE. The packages and routes of') > 0 AND INSTR(stub_install.g_out, 'LOOK') = 0, stub_install.g_err);
    stub_install.yes('N09 everything compiles', stub_install.broken = 0, stub_install.broken);
    stub_install.yes('N10 what would stop the version before is gone', stub_install.objects('TRG\_IN\_%') + stub_install.objects('STSO\_MAIL') + stub_install.objects('STSO\_MAIL\_JOB') = 0);
    SELECT COUNT(*) INTO v_n FROM user_source WHERE name = 'STSO_TODO' AND LOWER(text) LIKE '%stso_guard%';
    stub_install.yes('N11 the packages are the ones of the version before', v_n = 0, v_n);
END;
/
EXEC DBMS_SESSION.RESET_PACKAGE
SET SERVEROUTPUT ON SIZE UNLIMITED FORMAT WRAPPED
DECLARE
    v_html CLOB;
    v_name VARCHAR2(200);
BEGIN
    stub_session.sign_in('TAN.MEILING@STSO.EXAMPLE.COM');
    EXECUTE IMMEDIATE 'BEGIN :r := stso_todo.render; END;' USING OUT v_html;
    stub_install.yes('N12 the teachers'' page opens with the password alone, as before', REGEXP_COUNT(v_html, '<article') > 0 AND INSTR(v_html, 'data-guard') = 0, SUBSTR(v_html, 1, 300));
    v_name := stub_install.student('zt.lim@moe-dl.edu.my', 'cello strings 9');
    stub_install.yes('N13 a password that was chosen in the new version still opens the website', v_name = 'Lim Jia Hui', v_name);
END;
/
EXEC DBMS_SESSION.RESET_PACKAGE
SET SERVEROUTPUT ON SIZE UNLIMITED FORMAT WRAPPED

-- ---------- and the new version once more ----------
DECLARE
    v_before PLS_INTEGER;
BEGIN
    -- The first time, 18 and 28 change what the views of 03 are built on. This does the same.
    EXECUTE IMMEDIATE 'ALTER TABLE member MODIFY class_name VARCHAR2(21)';
    EXECUTE IMMEDIATE 'ALTER TABLE member MODIFY class_name VARCHAR2(20)';
    v_before := stub_install.broken;
    stub_session.sign_in('MAKER@STSO.EXAMPLE.COM', '7001', '4500');
    stub_install.run_it('database.sql', stub_install.read_file('database.sql'));
    stub_install.yes('N14 the new version goes in again', stub_install.g_err IS NULL AND INSTR(stub_install.g_out, 'Part 10 of 10') > 0 AND INSTR(stub_install.g_out, 'DONE. All 10 parts are in.') > 0 AND INSTR(stub_install.g_out, 'LOOK') = 0, stub_install.g_err);
    stub_install.yes('N15 everything compiles, also the views that did not before', v_before > 0 AND stub_install.broken = 0 AND stub_install.objects('STSO\_MAIL') = 1, v_before || ' before, ' || stub_install.broken || ' after');
    UPDATE apex_applications SET authorization_scheme = 'Second sign-in step';
    COMMIT;
END;
/
EXEC DBMS_SESSION.RESET_PACKAGE
SET SERVEROUTPUT ON SIZE UNLIMITED FORMAT WRAPPED
DECLARE
    v_name VARCHAR2(200);
    v_good PLS_INTEGER;
    v_all  PLS_INTEGER;
BEGIN
    v_name := stub_install.student('zt.lim@moe-dl.edu.my', 'cello strings 9');
    stub_install.yes('N16 and the password is still the same', v_name = 'Lim Jia Hui', v_name);
    SELECT SUM(ok), COUNT(*) INTO v_good, v_all FROM stub_result;
    DBMS_OUTPUT.PUT_LINE(CHR(10) || 'Result: ' || v_good || ' passed, ' || (v_all - v_good) || ' failed');
END;
/
DROP PACKAGE stub_install;
DROP TABLE stub_result PURGE;
