-- =====================================================================
-- STSO Inventory & Loan Database
-- 29_real_lists_tests.sql  (testing 28_real_lists.sql, optional)
--
-- Not part of run_all.sql. No ORDS calls. Run after 28 on the sample data
-- (04_sample_data.sql), with server output on. Every test runs inside a savepoint
-- and is rolled back, and nothing here commits. The jobs behind the buttons
-- (teacher_ajax) do commit, so tests/oracle/ajax_tests.sql checks those on the
-- throw-away database that GitHub starts.
--
-- Expected result: all tests PASS.
-- =====================================================================
SET SERVEROUTPUT ON

DECLARE
    g_pass   PLS_INTEGER := 0;
    g_fail   PLS_INTEGER := 0;
    v_lines  stso_lists.t_lines;
    v_got    VARCHAR2(4000);
    v_n      PLS_INTEGER;
    v_m      PLS_INTEGER;
    v_who    member%ROWTYPE;
    v_what   instrument%ROWTYPE;
    v_long   CLOB;
    c_two    CONSTANT VARCHAR2(200) := '["Test Pertama","1 Test","Violin"],["Test Kedua","1 Test","viola"]';

    PROCEDURE yes (p_name IN VARCHAR2, p_true IN BOOLEAN) IS
    BEGIN
        IF p_true THEN g_pass := g_pass + 1; ELSE g_fail := g_fail + 1; END IF;
        DBMS_OUTPUT.PUT_LINE(CASE WHEN p_true THEN 'PASS  ' ELSE 'FAIL  ' END || p_name || CASE WHEN p_true THEN NULL ELSE '  (' || SUBSTR(v_got, 1, 600) || ')' END);
    END yes;

    -- What becomes of every row: "new, there: Is here in the section Violin.", or the number of the error
    FUNCTION look (p_kind IN VARCHAR2, p_rows IN CLOB, p_count IN NUMBER) RETURN VARCHAR2 IS
        v_out VARCHAR2(4000);
    BEGIN
        v_lines := stso_lists.judge(p_kind, '[' || p_rows || ']', p_count);
        FOR i IN 1 .. v_lines.COUNT LOOP
            v_out := v_out || CASE WHEN i > 1 THEN ', ' END || v_lines(i).state
                     || CASE WHEN v_lines(i).why IS NOT NULL THEN ': ' || v_lines(i).why END;
        END LOOP;
        RETURN v_out;
    EXCEPTION
        WHEN OTHERS THEN RETURN TO_CHAR(SQLCODE);
    END look;

    PROCEDURE same (p_name IN VARCHAR2, p_kind IN VARCHAR2, p_rows IN CLOB, p_count IN NUMBER, p_is IN VARCHAR2) IS
    BEGIN
        v_got := look(p_kind, p_rows, p_count);
        yes(p_name, v_got = p_is);
    END same;

    -- How many were added, or the number of the error
    FUNCTION added (p_kind IN VARCHAR2, p_rows IN CLOB, p_count IN NUMBER, p_new IN NUMBER) RETURN NUMBER IS
        v_added PLS_INTEGER;
    BEGIN
        stso_lists.add_new(p_kind, '[' || p_rows || ']', p_count, p_new, v_added);
        RETURN v_added;
    EXCEPTION
        WHEN OTHERS THEN RETURN SQLCODE;
    END added;

    -- one change of the table itself that has to be refused
    PROCEDURE table_refuses (p_name IN VARCHAR2, p_code IN NUMBER, p_sql IN VARCHAR2) IS
    BEGIN
        v_got := 'accepted';
        BEGIN
            EXECUTE IMMEDIATE p_sql;
        EXCEPTION
            WHEN OTHERS THEN v_got := TO_CHAR(SQLCODE);
        END;
        yes(p_name, v_got = TO_CHAR(p_code));
    END table_refuses;
BEGIN
    SAVEPOINT before_tests;

    -- ---------- a member without an IC number and a phone number ----------
    INSERT INTO member (full_name, class_name, section_id) SELECT 'Test Satu', '1 Test', MIN(section_id) FROM section;
    INSERT INTO member (full_name, class_name, section_id) SELECT 'Test Dua', '1 Test', MIN(section_id) FROM section;
    SELECT COUNT(*) INTO v_n FROM member WHERE class_name = '1 Test' AND ic_no IS NULL AND phone_no IS NULL;
    v_got := v_n;
    yes('L01 a name, a class and a section are enough for a member', v_n = 2);
    table_refuses('L02 an IC number still has to look like one', -2290,
        'INSERT INTO member (ic_no, full_name, class_name, section_id) SELECT ''12345'', ''Test Tiga'', ''1 Test'', MIN(section_id) FROM section');
    table_refuses('L03 a phone number still has to look like one', -2290,
        'INSERT INTO member (phone_no, full_name, class_name, section_id) SELECT ''12345'', ''Test Tiga'', ''1 Test'', MIN(section_id) FROM section');
    table_refuses('L04 a name is still needed', -1400,
        'INSERT INTO member (class_name, section_id) SELECT ''1 Test'', MIN(section_id) FROM section');

    -- ---------- what becomes of a student ----------
    same('L05 new students, the section in small letters too', 'students', c_two, 2, 'new, new');
    same('L06 a student who is there, however it is written', 'students', '["lim  jia hui","5BESTARI","VIOLIN"],["LIM JIA-HUI.","5 bestari","Violin"]', 2, 'there, there');
    same('L07 a student who is there in another section', 'students', '["Lim Jia Hui","5 Bestari","Cello"]', 1, 'there: Is here in the section Violin.');
    same('L08 a student with this name in another class', 'students', '["Lim Jia Hui","6 Atas","Violin"]', 1, 'look: Somebody with this name is in 5 Bestari already.');
    same('L09 the same student twice on the list', 'students', '["Test Tiga","2 Test","Violin"],["Test Empat","2 Test","Violin"],["TEST TIGA","2 test","Violin"]', 3,
        'new, new, there: The same student is on line {1}.');
    same('L10 two students with one name in two classes', 'students', '["Test Tiga","2 Test","Violin"],["Test Tiga","3 Test","Violin"]', 2, 'new, new');
    same('L11 something is missing', 'students', '["","1 Test","Violin"],["Test Tiga","-","Violin"],["Test Tiga","1 Test"],[]', 4,
        'bad: There is no name., bad: There is no class., bad: There is no section., bad: There is no name.');
    same('L12 a section that nobody knows', 'students', '["Test Tiga","1 Test","Kazoo"]', 1, 'bad: There is no section Kazoo.');
    same('L13 the wrong column: IC number, phone number, email, formula, number, class, an error of Excel', 'students',
        '["130101-08-1234","1 Test","Violin"],["012-3456789","1 Test","Violin"],["m-1234567@moe-dl.edu.my","1 Test","Violin"],["=SUM(A1)","1 Test","Violin"],["(17)","1 Test","Violin"],["1 Test","1 Test","Violin"],["#N/A","1 Test","Violin"]', 7,
        'bad: This is not a name., bad: This is not a name., bad: This is not a name., bad: This is not a name., bad: This is not a name., bad: This is not a name., bad: This is not a name.');
    same('L14 an IC number as the class', 'students', '["Test Tiga","130101-08-1234","Violin"]', 1, 'bad: This is not a class.');
    same('L15 names as they are written in Malaysia', 'students',
        UNISTR('["Priya a/p Raj Kumar Test","1 Test","Violin"],["Lim Ah Kow @ Lim Kow","1 Test","Violin"],["D''Cruz Test","1 Test","Violin"],["\9648\4F1F\660E","1 Test","Violin"],["Nur Aisyah binti Mohd. Ali","1 Test","Violin"]'), 5,
        'new, new, new, new, new');
    same('L16 too long', 'students', '["' || RPAD('Test', 81, 'x') || '","1 Test","Violin"],["Test Tiga","' || RPAD('1', 21, 'x') || '","Violin"]', 2,
        'bad: The name is too long., bad: The class is too long.');

    -- ---------- adding students ----------
    SELECT COUNT(*) INTO v_n FROM member;
    v_got := added('students', c_two, 2, 2);
    SELECT COUNT(*) INTO v_m FROM member;
    yes('L17 both are added', v_got = '2' AND v_m = v_n + 2);
    SELECT m.* INTO v_who FROM member m WHERE m.full_name = 'Test Kedua';
    SELECT section_id INTO v_n FROM section WHERE section_name = 'Viola';
    v_got := v_who.class_name || ', ' || v_who.section_id || ', ' || v_who.ic_no || v_who.phone_no || v_who.committee_post;
    yes('L18 with class and section, and nothing else', v_who.class_name = '1 Test' AND v_who.section_id = v_n
        AND v_who.ic_no IS NULL AND v_who.phone_no IS NULL AND v_who.committee_post IS NULL);
    same('L19 the same list again finds nothing new', 'students', c_two, 2, 'there, there');
    v_got := added('students', c_two, 2, 2);
    yes('L20 and adds nobody twice', v_got = '-20904');
    v_got := added('students', c_two, 2, 0);
    yes('L21 there has to be something new', v_got = '-20905');
    v_got := added('students', '["Test Lima","1 Test","Violin"],' || c_two, 3, 3);
    SELECT COUNT(*) INTO v_n FROM member WHERE full_name = 'Test Lima';
    yes('L22 another number than the teacher saw adds nobody', v_got = '-20904' AND v_n = 0);
    v_got := added('students', '["Test Lima","1 Test","Violin"],["Test Enam","","Violin"]', 2, 1);
    SELECT COUNT(*) INTO v_n FROM member WHERE full_name IN ('Test Lima', 'Test Enam');
    yes('L23 what cannot be read stays out, the rest goes in', v_got = '1' AND v_n = 1);

    -- ---------- the list on its way ----------
    same('L24 a list that lost a line', 'students', c_two, 3, '-20903');
    same('L25 a list that was cut in the middle', 'students', SUBSTR(c_two, 1, 50), 2, '-20903');
    same('L26 no list at all', 'students', NULL, 0, '-20903');
    same('L27 not a list', 'students', '"students"', NULL, '-20903');
    same('L28 neither students nor instruments', 'teachers', c_two, 2, '-20901');
    FOR i IN 1 .. 501 LOOP
        v_long := v_long || CASE WHEN i > 1 THEN ',' END || '["Test ' || TO_CHAR(TO_DATE(i, 'J'), 'JSP') || '","9 Test","Violin"]';
    END LOOP;
    same('L29 more than 500 lines', 'students', v_long, 501, '-20902');
    v_got := added('students', SUBSTR(v_long, 1, INSTR(v_long, ',[', -1) - 1), 500, 500);
    yes('L30 500 lines at once', v_got = '500');

    -- ---------- what becomes of an instrument ----------
    same('L31 a new one with everything, and one with only what is needed', 'instruments',
        '["Test-1","Violin","Yamaha V5","TT-1","1200.50","Fair","Case is new"],["Test/2","cello","","-","3500","",""]', 2, 'new, new');
    same('L32 a code that is there, however it is written', 'instruments', '["VIOLIN 01","Violin","Yamaha","YV5-10231","700"],["violin1","Violin","Yamaha","YV5-10231","700"]', 2, 'there, there');
    same('L33 a code that is there with another brand', 'instruments', '["Violin-1","Violin","Suzuki","","700"]', 1, 'there: Is here as Yamaha, YV5-10231.');
    same('L34 one code twice on the list', 'instruments', '["Test-1","Violin","","","700"],["test 1","Violin","","","700"]', 2, 'new, bad: The same code is on line {1}.');
    same('L35 numbers that only look alike', 'instruments', '["Test-1","Violin","","","700"],["Test-11","Violin","","","700"],["Test-1-1","Violin","","","700"],["Test-10","Violin","","","700"]', 4,
        'new, new, new, new');
    same('L36 the serial number of another instrument', 'instruments', '["Test-1","Violin","","yv5-10231","700"],["Test-2","Violin","","TT-2","700"],["Test-3","Violin","","TT-2","700"]', 3,
        'bad: The serial number belongs to Violin-1., new, bad: The same serial number is on line {2}.');
    same('L37 empty serial numbers do not clash', 'instruments', '["Test-1","Violin","","-","700"],["Test-2","Violin","","N/A","700"],["Test-3","Violin","","Tiada","700"],["Test-4","Violin","",null,"700"]', 4,
        'new, new, new, new');
    same('L38 prices', 'instruments', '["Test-1","Violin","","",""],["Test-2","Violin","","","about 700"],["Test-3","Violin","","","0.00"],["Test-4","Violin","","","-700"],["Test-5","Violin","","","7.123"],["Test-6","Violin","","","9999999.99"]', 6,
        'bad: There is no price., bad: The price is not a number., bad: The price is 0., bad: The price is not a number., bad: The price is not a number., new');
    same('L39 conditions', 'instruments', '["Test-1","Violin","","","700","Broken"],["Test-2","Violin","","","700","Written Off"]', 2,
        'bad: The condition is not Good, Fair, Damaged or Written Off., new');
    same('L40 codes that would break a list or a label', 'instruments', '["Test,1","Violin","","","700"],["<b>1</b>","Violin","","","700"],["","Violin","","","700"],["' || RPAD('Test', 21, '1') || '","Violin","","","700"]', 4,
        'bad: A code has only letters, numbers, spaces and - . / _, bad: A code has only letters, numbers, spaces and - . / _, bad: There is no code., bad: The code is too long.');
    same('L41 texts that are too long', 'instruments', '["Test-1","Violin","' || RPAD('x', 41, 'x') || '","","700"],["Test-2","Violin","","' || RPAD('x', 41, 'x') || '","700"],["Test-3","Violin","","","700","","' || RPAD('x', 201, 'x') || '"]', 3,
        'bad: The brand is too long., bad: The serial number is too long., bad: The remark is too long.');

    -- ---------- adding instruments ----------
    v_got := added('instruments', UNISTR('["Test-1","Violin","Yamaha V5","TT-1","1200.50","Fair","Case\0009is  \200Bnew"],["Test/2","cello","","-","3500","",""]'), 2, 2);
    yes('L42 both are added', v_got = '2');
    SELECT i.* INTO v_what FROM instrument i WHERE i.instrument_code = 'Test-1';
    v_got := v_what.brand || ', ' || v_what.serial_no || ', ' || v_what.price_rm || ', ' || v_what.condition_grade || ', ' || v_what.remark;
    yes('L43 as they were on the list, with clean text', v_got = 'Yamaha V5, TT-1, 1200.5, Fair, Case is new');
    SELECT i.* INTO v_what FROM instrument i WHERE i.instrument_code = 'Test/2';
    v_got := v_what.brand || ', ' || v_what.serial_no || ', ' || v_what.price_rm || ', ' || v_what.condition_grade || ', ' || v_what.remark;
    yes('L44 without a brand it says so, and the condition is Good', v_got = 'Not known, , 3500, Good, ');
    v_got := added('instruments', '["Test 1","Violin","Yamaha V5","TT-1","1200.50"]', 1, 1);
    yes('L45 the same list again adds nothing', v_got = '-20904');

    ROLLBACK TO before_tests;
    DBMS_OUTPUT.PUT_LINE(CHR(10) || 'Result: ' || g_pass || ' passed, ' || g_fail || ' failed');
END;
/
