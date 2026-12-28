-- =====================================================================
-- A list that was wrong goes out again: runs the statements of docs/REAL_LISTS.md ("Putting
-- it live", step 6, and "The way back") as they stand there, around a list that is added.
--
-- Run by tests/oracle/run.sh after samples_tests.sql, so only real rows are left. It makes
-- the table before_list, as the document says, and takes everything back at the end. Never
-- run this on oracleapex.com.
-- =====================================================================
SET SERVEROUTPUT ON SIZE UNLIMITED FORMAT WRAPPED
DECLARE
    TYPE t_words IS TABLE OF VARCHAR2(4000) INDEX BY PLS_INTEGER;
    g_pass     PLS_INTEGER := 0;
    g_fail     PLS_INTEGER := 0;
    v_sql      t_words;            -- 1 remember, 2 students out, 3 instruments out
    v_section  section.section_name%TYPE;
    v_drops    BOOLEAN;            -- the document says how the table goes again
    v_people   NUMBER;             -- how many were there before
    v_things   NUMBER;
    v_id       NUMBER;
    v_loan     NUMBER;
    v_n        NUMBER;
    v_err      VARCHAR2(400);
    v_added    PLS_INTEGER;
    c_day      CONSTANT DATE := TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24);

    PROCEDURE yes (p_name IN VARCHAR2, p_true IN BOOLEAN, p_got IN VARCHAR2 DEFAULT NULL) IS
    BEGIN
        IF p_true THEN g_pass := g_pass + 1; ELSE g_fail := g_fail + 1; END IF;
        DBMS_OUTPUT.PUT_LINE(CASE WHEN p_true THEN 'PASS  ' ELSE 'FAIL  ' END || p_name || CASE WHEN p_true THEN NULL ELSE '  (' || SUBSTR(p_got, 1, 1500) || ')' END);
    END yes;

    -- The three statements of the document, each without its semicolon
    PROCEDURE read_them IS
        v_file  BFILE := BFILENAME('STSO_DOCS', 'REAL_LISTS.md');
        v_all   CLOB;
        v_to    INTEGER := 1;
        v_start INTEGER := 1;
        v_lang  INTEGER := DBMS_LOB.DEFAULT_LANG_CTX;
        v_warn  INTEGER;
        v_from  INTEGER;
    BEGIN
        DBMS_LOB.CREATETEMPORARY(v_all, TRUE);
        DBMS_LOB.OPEN(v_file, DBMS_LOB.LOB_READONLY);
        DBMS_LOB.LOADCLOBFROMFILE(v_all, v_file, DBMS_LOB.LOBMAXSIZE, v_to, v_start, NLS_CHARSET_ID('AL32UTF8'), v_lang, v_warn);
        DBMS_LOB.CLOSE(v_file);
        v_all := REPLACE(v_all, CHR(13));
        v_drops := INSTR(v_all, 'DROP TABLE before_list PURGE;') > 0;
        FOR i IN 1 .. REGEXP_COUNT(v_all, '```sql' || CHR(10)) LOOP
            v_from := INSTR(v_all, '```sql' || CHR(10), 1, i) + 7;
            v_sql(i) := TRIM(SUBSTR(v_all, v_from, INSTR(v_all, ';', v_from) - v_from));
        END LOOP;
    END read_them;

    FUNCTION people RETURN NUMBER IS
        v_all NUMBER;
    BEGIN
        SELECT COUNT(*) INTO v_all FROM member;
        RETURN v_all;
    END people;

    FUNCTION things RETURN NUMBER IS
        v_all NUMBER;
    BEGIN
        SELECT COUNT(*) INTO v_all FROM instrument;
        RETURN v_all;
    END things;

    PROCEDURE add_students IS
    BEGIN
        stso_lists.add_new('students', '[["Zt Salah Satu","1 Bestari","' || v_section || '"],["Zt Salah Dua","1 Bestari","' || v_section || '"],["Zt Salah Tiga","1 Bestari","' || v_section || '"]]', 3, 3, v_added);
    END add_students;

    PROCEDURE add_instruments IS
    BEGIN
        stso_lists.add_new('instruments', '[["Zt-901","' || v_section || '","Yamaha","ZT-901",500,"Good",null],["Zt-902","' || v_section || '","Yamaha","ZT-902",500,"Good",null],["Zt-903","' || v_section || '","Yamaha","ZT-903",500,"Good",null]]', 3, 3, v_added);
    END add_instruments;

    FUNCTION runs (p_sql IN VARCHAR2) RETURN VARCHAR2 IS
    BEGIN
        EXECUTE IMMEDIATE p_sql;
        RETURN SQL%ROWCOUNT || ' rows';
    EXCEPTION
        WHEN OTHERS THEN RETURN SQLERRM;
    END runs;

    PROCEDURE clean_up IS
    BEGIN
        ROLLBACK;
        DELETE FROM instrument WHERE instrument_code = 'Zt-000';
        COMMIT;
        EXECUTE IMMEDIATE 'DROP TABLE before_list PURGE';
    EXCEPTION
        WHEN OTHERS THEN DBMS_OUTPUT.PUT_LINE('FAIL  everything is taken back: ' || SQLERRM);
    END clean_up;
BEGIN
    stub_session.sign_in('MAKER@STSO.EXAMPLE.COM', '7001', '4500');   -- SQL Workshop
    read_them;
    yes('W01 the document remembers what is there, and has a statement for students and one for instruments',
        v_drops AND v_sql.COUNT = 3 AND v_sql(1) LIKE 'CREATE TABLE before_list AS%' AND v_sql(2) LIKE 'DELETE FROM member m%' AND v_sql(3) LIKE 'DELETE FROM instrument i%', v_sql.COUNT || ' statements');
    SELECT MIN(section_name) INTO v_section FROM section;
    INSERT INTO instrument (instrument_code, section_id, brand, serial_no, price_rm, condition_grade)
    SELECT 'Zt-000', section_id, 'Yamaha', 'ZT-000', 500, 'Good' FROM section WHERE section_name = v_section;   -- was there before, and never lent
    v_people := people;
    v_things := things;
    EXECUTE IMMEDIATE v_sql(1);
    EXECUTE IMMEDIATE 'SELECT COUNT(*) FROM before_list' INTO v_n;
    yes('W02 it remembers every student and every instrument', v_n = v_people + v_things AND v_things > 0, v_n || ' of ' || (v_people + v_things));

    -- ---------- students ----------
    add_students;
    yes('W03 three students came in', people = v_people + 3, people);
    SELECT member_id INTO v_id FROM member WHERE full_name = 'Zt Salah Dua';
    INSERT INTO member_account (member_id, email, pw_salt, pw_hash, pw_rounds) VALUES (v_id, 'zt.dua@moe-dl.edu.my', 'x', 'x', 1);
    v_err := runs(v_sql(2));
    SELECT COUNT(*) INTO v_n FROM member WHERE member_id = v_id;
    yes('W04 they go out again, but not the one with a login', v_err = '2 rows' AND people = v_people + 1 AND v_n = 1, v_err || ', ' || people);
    DELETE FROM member WHERE member_id = v_id;

    add_students;
    SELECT member_id INTO v_id FROM member WHERE full_name = 'Zt Salah Satu';
    INSERT INTO loan (member_id, request_date, status, due_date) VALUES (v_id, c_day, 'Pending', LAST_DAY(ADD_MONTHS(c_day, 1))) RETURNING loan_id INTO v_loan;
    v_err := runs(v_sql(2));
    yes('W05 when one of them has a loan, Oracle refuses and nobody goes', v_err LIKE 'ORA-02292%' AND people = v_people + 3, v_err || ', ' || people);
    DELETE FROM loan WHERE loan_id = v_loan;
    v_err := runs(v_sql(2));
    yes('W06 and without the loan all three go', v_err = '3 rows' AND people = v_people, v_err || ', ' || people);
    add_students;
    yes('W07 the right list comes in afterwards', v_added = 3 AND people = v_people + 3, v_added);

    -- ---------- instruments ----------
    add_instruments;
    yes('W08 three instruments came in', v_added = 3 AND things = v_things + 3, v_added);
    UPDATE instrument SET condition_grade = 'Damaged' WHERE instrument_code = 'Zt-903';   -- opens a damage report
    v_err := runs(v_sql(3));
    SELECT COUNT(*) INTO v_n FROM instrument WHERE instrument_code LIKE 'Zt-90%';
    yes('W09 they go out again, also the one with a damage report', v_err = '3 rows' AND v_n = 0 AND things = v_things, v_err || ', ' || things);
    SELECT COUNT(*) INTO v_n FROM instrument WHERE instrument_code = 'Zt-000';
    yes('W10 an instrument that was there before stays, also when it was never lent', v_n = 1, v_n);

    add_instruments;
    SELECT member_id INTO v_id FROM member WHERE full_name = 'Zt Salah Satu';
    INSERT INTO loan (member_id, request_date, due_date) VALUES (v_id, c_day, LAST_DAY(ADD_MONTHS(c_day, 1))) RETURNING loan_id INTO v_loan;
    INSERT INTO loan_item (loan_id, instrument_code) VALUES (v_loan, 'Zt-902');
    v_err := runs(v_sql(3));
    yes('W11 when one of them has a loan, Oracle refuses and none goes', v_err LIKE 'ORA-02292%' AND things = v_things + 3, v_err || ', ' || things);

    clean_up;
    SELECT COUNT(*) INTO v_n FROM user_tables WHERE table_name = 'BEFORE_LIST';
    yes('W12 nothing of this is left', v_n = 0 AND people = v_people AND things = v_things - 1, v_n || ', ' || people || ', ' || things);
    DBMS_OUTPUT.PUT_LINE(CHR(10) || 'Result: ' || g_pass || ' passed, ' || g_fail || ' failed');
EXCEPTION
    WHEN OTHERS THEN
        DBMS_OUTPUT.PUT_LINE('FAIL  this ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE);
        clean_up;
END;
/
