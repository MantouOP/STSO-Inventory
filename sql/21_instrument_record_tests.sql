-- =====================================================================
-- STSO Inventory & Loan Database
-- 21_instrument_record_tests.sql  (testing 20_instrument_record.sql, optional)
--
-- Not part of run_all.sql. No ORDS calls. Run after 20 on the sample data
-- (04_sample_data.sql), with server output on. Every test runs inside a savepoint
-- and is rolled back, and nothing here commits. The jobs behind the buttons
-- (teacher_ajax) do commit, so tests/oracle/ajax_tests.sql checks those on the
-- throw-away database that GitHub starts.
--
-- Expected result: all tests PASS.
-- =====================================================================
SET SERVEROUTPUT ON

DECLARE
    g_pass  PLS_INTEGER := 0;
    g_fail  PLS_INTEGER := 0;
    v_this  VARCHAR2(4) := TO_CHAR(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24, 'YYYY');
    v_next  VARCHAR2(4) := TO_CHAR(TO_NUMBER(v_this) + 1);
    v_n     PLS_INTEGER;

    PROCEDURE yes (p_name IN VARCHAR2, p_true IN BOOLEAN) IS
    BEGIN
        IF p_true THEN g_pass := g_pass + 1; ELSE g_fail := g_fail + 1; END IF;
        DBMS_OUTPUT.PUT_LINE(CASE WHEN p_true THEN 'PASS  ' ELSE 'FAIL  ' END || p_name);
    END yes;

    -- "STSO 2014" for an instrument, "- -" when nothing is written down
    FUNCTION about (p_code IN VARCHAR2) RETURN VARCHAR2 IS
        v_is VARCHAR2(40);
    BEGIN
        SELECT MAX(NVL(paid_by, '-') || ' ' || NVL(TO_CHAR(came_in), '-')) INTO v_is
          FROM instrument_origin WHERE instrument_code = p_code;
        RETURN NVL(v_is, '- -');
    END about;

    PROCEDURE note (p_codes IN VARCHAR2, p_paid_by IN VARCHAR2, p_year IN VARCHAR2) IS
    BEGIN
        stso_assets.note_origin(p_codes, p_paid_by, p_year, 'Test', v_n);
    END note;

    -- one call that has to be refused with this error, and that must not save anything
    PROCEDURE refused (p_name IN VARCHAR2, p_code IN NUMBER, p_codes IN VARCHAR2, p_paid_by IN VARCHAR2, p_year IN VARCHAR2) IS
        v_before PLS_INTEGER;
        v_after  PLS_INTEGER;
        v_got    NUMBER := 0;
        v_text   VARCHAR2(400);
    BEGIN
        SELECT COUNT(*) INTO v_before FROM instrument_origin;
        BEGIN
            EXECUTE IMMEDIATE 'DECLARE n PLS_INTEGER; BEGIN stso_assets.note_origin(:a, :b, :c, ''Test'', n); END;'
                USING p_codes, p_paid_by, p_year;
        EXCEPTION
            WHEN OTHERS THEN
                v_got  := SQLCODE;
                v_text := SUBSTR(SQLERRM, 1, 200);
        END;
        SELECT COUNT(*) INTO v_after FROM instrument_origin;
        yes(p_name || CASE WHEN v_got <> p_code THEN '  (' || NVL(v_text, 'accepted') || ')' END, v_got = p_code AND v_before = v_after);
    END refused;

    -- one change of the table itself that has to be refused
    PROCEDURE table_refuses (p_name IN VARCHAR2, p_code IN NUMBER, p_sql IN VARCHAR2) IS
        v_got NUMBER := 0;
    BEGIN
        BEGIN
            EXECUTE IMMEDIATE p_sql;
        EXCEPTION
            WHEN OTHERS THEN v_got := SQLCODE;
        END;
        yes(p_name || CASE WHEN v_got <> p_code THEN '  (' || v_got || ')' END, v_got = p_code);
    END table_refuses;
BEGIN
    SAVEPOINT before_tests;
    DELETE FROM instrument_origin;

    note('Violin-1,violin-2, Cello-1', 'STSO', '2014');
    yes('R01 who paid and the year are written for several instruments at once', v_n = 3
        AND about('Violin-1') = 'STSO 2014' AND about('Violin-2') = 'STSO 2014' AND about('Cello-1') = 'STSO 2014');
    note('Violin-1', 'PIBG', NULL);
    yes('R02 no year leaves the year as it was', about('Violin-1') = 'PIBG 2014');
    note('Violin-1', NULL, v_this);
    yes('R03 only a year leaves who paid as it was', about('Violin-1') = 'PIBG ' || v_this);
    note('Violin-1', 'None', NULL);
    yes('R04 None takes one of them away', about('Violin-1') = '- ' || v_this);
    note('Violin-1,Violin-2', 'None', 'None');
    SELECT COUNT(*) INTO v_n FROM instrument_origin;
    yes('R05 when nothing is left, the line goes too', v_n = 1 AND about('Cello-1') = 'STSO 2014');
    note('Flute-1', NULL, '1998');
    yes('R06 a year alone is enough', about('Flute-1') = '- 1998');

    refused('R07 nothing chosen', -20701, 'Violin-1', NULL, NULL);
    refused('R08 somebody who is not on the list', -20702, 'Violin-1', 'Bank', NULL);
    refused('R09 a year that has not come yet', -20703, 'Violin-1', NULL, v_next);
    refused('R10 a year before 1950', -20703, 'Violin-1', NULL, '1949');
    refused('R11 a year with two digits', -20703, 'Violin-1', NULL, '14');
    refused('R12 a year that is not a number', -20703, 'Violin-1', 'STSO', 'last year');
    refused('R13 no instrument', -20705, NULL, 'STSO', NULL);
    refused('R14 one unknown code, and none of them is saved', -20704, 'Violin-3,Kazoo-1', 'STSO', NULL);

    table_refuses('R15 the table refuses another payer', -2290,
        'INSERT INTO instrument_origin (instrument_code, paid_by, noted_on, noted_by) VALUES (''Violin-3'', ''Bank'', DATE ''2026-01-01'', ''T'')');
    table_refuses('R16 the table refuses an impossible year', -2290,
        'INSERT INTO instrument_origin (instrument_code, came_in, noted_on, noted_by) VALUES (''Violin-3'', 26, DATE ''2026-01-01'', ''T'')');
    table_refuses('R17 the table refuses an instrument that is not there', -2291,
        'INSERT INTO instrument_origin (instrument_code, paid_by, noted_on, noted_by) VALUES (''Kazoo-1'', ''STSO'', DATE ''2026-01-01'', ''T'')');

    INSERT INTO instrument (instrument_code, section_id, brand, price_rm, condition_grade)
    SELECT 'Test-1', MIN(section_id), 'Test', 100, 'Good' FROM section;
    note('Test-1', 'Gift', NULL);
    DELETE FROM instrument WHERE instrument_code = 'Test-1';
    yes('R18 an instrument that is deleted takes its line along', about('Test-1') = '- -');

    ROLLBACK TO before_tests;
    DBMS_OUTPUT.PUT_LINE(CHR(10) || 'Result: ' || g_pass || ' passed, ' || g_fail || ' failed');
END;
/
