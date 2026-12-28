-- =====================================================================
-- A list that was wrong goes out again: runs the two statements of docs/REAL_LISTS.md
-- ("The way back") as they stand there, on a list that was just added.
--
-- Run by tests/oracle/run.sh after samples_tests.sql, so only real rows are left. Takes
-- everything back at the end. Never run this on oracleapex.com.
-- =====================================================================
SET SERVEROUTPUT ON SIZE UNLIMITED FORMAT WRAPPED
DECLARE
    g_pass      PLS_INTEGER := 0;
    g_fail      PLS_INTEGER := 0;
    v_students  VARCHAR2(4000);     -- the statement for students
    v_things    VARCHAR2(4000);     -- the one for instruments
    v_before    NUMBER;             -- MAX(member_id), as step 1 says
    v_members   NUMBER;
    v_section   section.section_name%TYPE;
    v_id        NUMBER;
    v_loan      NUMBER;
    v_n         NUMBER;
    v_err       VARCHAR2(400);
    v_added     PLS_INTEGER;
    c_day       CONSTANT DATE := TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24);

    PROCEDURE yes (p_name IN VARCHAR2, p_true IN BOOLEAN, p_got IN VARCHAR2 DEFAULT NULL) IS
    BEGIN
        IF p_true THEN g_pass := g_pass + 1; ELSE g_fail := g_fail + 1; END IF;
        DBMS_OUTPUT.PUT_LINE(CASE WHEN p_true THEN 'PASS  ' ELSE 'FAIL  ' END || p_name || CASE WHEN p_true THEN NULL ELSE '  (' || SUBSTR(p_got, 1, 1500) || ')' END);
    END yes;

    -- The first or second statement under "The way back", without its last semicolon
    FUNCTION statement (p_which IN PLS_INTEGER) RETURN VARCHAR2 IS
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
        v_from := INSTR(v_all, '```sql' || CHR(10), INSTR(v_all, '### The way back'), p_which) + 7;
        RETURN SUBSTR(v_all, v_from, INSTR(v_all, ';' || CHR(10) || '```', v_from) - v_from);
    END statement;

    PROCEDURE add_students IS
    BEGIN
        stso_lists.add_new('students', '[["Zt Salah Satu","1 Bestari","' || v_section || '"],["Zt Salah Dua","1 Bestari","' || v_section || '"],["Zt Salah Tiga","1 Bestari","' || v_section || '"]]', 3, 3, v_added);
    END add_students;

    FUNCTION members RETURN NUMBER IS
        v_all NUMBER;
    BEGIN
        SELECT COUNT(*) INTO v_all FROM member;
        RETURN v_all;
    END members;
BEGIN
    stub_session.sign_in('MAKER@STSO.EXAMPLE.COM', '7001', '4500');   -- SQL Workshop
    SELECT MIN(section_name) INTO v_section FROM section;
    SELECT MAX(member_id) INTO v_before FROM member;
    v_members := members;
    v_students := statement(1);
    v_things := statement(2);
    yes('W01 the document has a statement for students and one for instruments',
        v_students LIKE 'DELETE FROM member m WHERE m.member_id > 178%' AND v_things LIKE 'DELETE FROM instrument i%', v_students || ' / ' || v_things);
    v_students := REPLACE(v_students, '178', TO_CHAR(v_before));

    add_students;
    yes('W02 three students came in', members = v_members + 3, members);
    SELECT member_id INTO v_id FROM member WHERE full_name = 'Zt Salah Dua';
    INSERT INTO member_account (member_id, email, pw_salt, pw_hash, pw_rounds) VALUES (v_id, 'zt.dua@moe-dl.edu.my', 'x', 'x', 1);
    EXECUTE IMMEDIATE v_students;
    SELECT COUNT(*) INTO v_n FROM member WHERE member_id = v_id;
    yes('W03 they go out again, but not the one with a login, and nobody who was there before', SQL%ROWCOUNT >= 0 AND members = v_members + 1 AND v_n = 1, members || ', ' || v_n);
    DELETE FROM member WHERE member_id = v_id;

    add_students;
    SELECT member_id INTO v_id FROM member WHERE full_name = 'Zt Salah Satu';
    INSERT INTO loan (member_id, request_date, status, due_date) VALUES (v_id, c_day, 'Pending', LAST_DAY(ADD_MONTHS(c_day, 1))) RETURNING loan_id INTO v_loan;
    BEGIN
        EXECUTE IMMEDIATE v_students;
        v_err := 'no error';
    EXCEPTION
        WHEN OTHERS THEN v_err := SQLERRM;
    END;
    yes('W04 when one of them has a loan, Oracle refuses and nobody goes', v_err LIKE 'ORA-02292%' AND members = v_members + 3, v_err || ', ' || members);
    DELETE FROM loan WHERE loan_id = v_loan;
    EXECUTE IMMEDIATE v_students;
    yes('W05 and without the loan they go', members = v_members, members);
    add_students;
    yes('W06 the right list comes in afterwards', v_added = 3, v_added);

    stso_lists.add_new('instruments', '[["Zt-901","' || v_section || '","Yamaha","ZT-901",500,"Good",null],["Zt-902","' || v_section || '","Yamaha","ZT-902",500,"Good",null],["Zt-903","' || v_section || '","Yamaha","ZT-903",500,"Good",null]]', 3, 3, v_added);
    yes('W07 three instruments came in', v_added = 3, v_added);
    UPDATE instrument SET condition_grade = 'Damaged' WHERE instrument_code = 'Zt-903';   -- opens a damage report
    SELECT COUNT(*) INTO v_n FROM loan_item;
    EXECUTE IMMEDIATE v_things;
    SELECT COUNT(*) INTO v_id FROM instrument WHERE instrument_code IN ('Zt-901', 'Zt-902');
    yes('W08 they go out again', v_id = 0, v_id);
    SELECT COUNT(*) INTO v_id FROM instrument WHERE instrument_code = 'Zt-903';
    yes('W09 the one with a damage report stays', v_id = 1, v_id);
    SELECT COUNT(*) INTO v_id FROM loan_item;
    yes('W10 every loan is as it was', v_id = v_n AND v_n > 0, v_id || ' of ' || v_n);
    ROLLBACK;
    DBMS_OUTPUT.PUT_LINE(CHR(10) || 'Result: ' || g_pass || ' passed, ' || g_fail || ' failed');
EXCEPTION
    WHEN OTHERS THEN
        ROLLBACK;
        DBMS_OUTPUT.PUT_LINE('FAIL  this ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE);
END;
/
