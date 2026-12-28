-- =====================================================================
-- STSO Inventory & Loan Database
-- 19_club_tests.sql  (testing the club loans and the closed sections, optional)
--
-- Tests check_school_rules, stso_clubs and their triggers (18_club_loans.sql),
-- also together with the damage reports and the stock check of 16_store_checks.sql.
-- Not part of run_all.sql, because it needs both. No ORDS calls. Run after
-- 16 and 18 on the sample data (04_sample_data.sql), with server output on.
-- Every test runs inside a savepoint and is rolled back, and nothing here
-- commits. The jobs behind the buttons (teacher_ajax) do commit, so
-- tests/oracle/ajax_tests.sql checks those on the throw-away database that
-- GitHub starts.
--
-- Sample member used: 8 Priya a/p Raj Kumar (no committee post, no loans)
-- Every date is counted from today, so the tests do not grow old.
-- Expected result: all tests PASS.
-- =====================================================================
SET SERVEROUTPUT ON

DECLARE
    g_pass PLS_INTEGER := 0;
    g_fail PLS_INTEGER := 0;

    -- Shared declarations for every test block. Each test adds only its BEGIN ... END.
    c_decl CONSTANT VARCHAR2(32767) := q'~
DECLARE
    ink    VARCHAR2(200) := 'M10 120L40 60L80 150L120 70L160 140L220 90L300 130';
    ink2   VARCHAR2(200) := 'M20 200L60 40L90 180L140 60L200 170L260 80';
    today  DATE          := TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24);
    l      NUMBER;
    k      NUMBER;
    k2     NUMBER;
    n      NUMBER;
    n2     NUMBER;
    c      VARCHAR2(20);
    c2     VARCHAR2(20);
    c3     VARCHAR2(20);
    tea    NUMBER;
    who    VARCHAR2(80);
    v      VARCHAR2(4000);
    a      club_loan%ROWTYPE;
    b      club_loan_item%ROWTYPE;
    i      instrument%ROWTYPE;
    r      damage_report%ROWTYPE;

    PROCEDURE fail (p_why IN VARCHAR2) IS
    BEGIN
        RAISE_APPLICATION_ERROR(-20999, p_why);
    END fail;

    FUNCTION iso (p_day IN DATE) RETURN VARCHAR2 IS
    BEGIN
        RETURN TO_CHAR(p_day, 'YYYY-MM-DD');
    END iso;

    -- one call that has to be refused with this error
    PROCEDURE refused (p_code IN NUMBER, p_call IN VARCHAR2) IS
    BEGIN
        EXECUTE IMMEDIATE 'BEGIN ' || p_call || '; END;';
        fail('accepted: ' || p_call);
    EXCEPTION
        WHEN OTHERS THEN
            IF SQLCODE <> p_code THEN RAISE; END IF;
    END refused;

    -- an instrument of this section in good order that nobody has or asked for
    FUNCTION free_code (p_section IN VARCHAR2, p_not IN VARCHAR2 DEFAULT '-') RETURN VARCHAR2 IS
        v_code VARCHAR2(20);
    BEGIN
        SELECT MIN(i.instrument_code) INTO v_code
          FROM instrument i
          JOIN section s ON s.section_id = i.section_id
         WHERE s.section_name = p_section
           AND i.condition_grade = 'Good'
           AND i.instrument_code <> p_not
           AND NOT EXISTS (SELECT 1 FROM v_open_items o WHERE o.instrument_code = i.instrument_code)
           AND NOT EXISTS (SELECT 1 FROM loan_item li JOIN loan lo ON lo.loan_id = li.loan_id
                            WHERE li.instrument_code = i.instrument_code AND lo.status = 'Pending');
        IF v_code IS NULL THEN fail('no free instrument in ' || p_section); END IF;
        RETURN v_code;
    END free_code;

    -- these sections stay at school, and no other
    PROCEDURE only_closed (p_names IN VARCHAR2) IS
        v_ids VARCHAR2(400);
    BEGIN
        SELECT NVL(LISTAGG(section_id, ',') WITHIN GROUP (ORDER BY section_id), '0') INTO v_ids
          FROM section WHERE INSTR(',' || p_names || ',', ',' || section_name || ',') > 0;
        stso_clubs.set_sections(v_ids, 'Test');
    END only_closed;

    -- member 8 asks for this one, for 2 months: request l
    PROCEDURE ask (p_code IN VARCHAR2) IS
    BEGIN
        DELETE FROM loan WHERE member_id = 8 AND status = 'Pending';
        INSERT INTO loan (member_id, request_date, due_date)
        VALUES (8, today, LAST_DAY(ADD_MONTHS(today, 2))) RETURNING loan_id INTO l;
        INSERT INTO loan_item (loan_id, instrument_code) VALUES (l, p_code);
    END ask;

    -- the brass band gets these today, for two weeks: club loan k
    PROCEDURE lend (p_codes IN VARCHAR2, p_club IN VARCHAR2 DEFAULT 'Brass Band') IS
    BEGIN
        stso_clubs.lend(p_club, 'Chong Wai Ling', 'Annual concert', p_codes, iso(today), iso(today + 14), who, ink, NULL, ink2, k);
    END lend;
~';

    c_begin CONSTANT VARCHAR2(400) := q'~
BEGIN
    SELECT MIN(teacher_id) INTO tea FROM teacher;
    SELECT full_name INTO who FROM teacher WHERE teacher_id = tea;
~';

    PROCEDURE expect_error (p_name IN VARCHAR2, p_code IN NUMBER, p_sql IN VARCHAR2) IS
    BEGIN
        SAVEPOINT before_test;
        EXECUTE IMMEDIATE c_decl || c_begin || p_sql || ' END;';
        ROLLBACK TO before_test;
        g_fail := g_fail + 1;
        DBMS_OUTPUT.PUT_LINE('FAIL  ' || p_name || '  (Oracle accepted it)');
    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK TO before_test;
            IF SQLCODE = p_code THEN
                g_pass := g_pass + 1;
                DBMS_OUTPUT.PUT_LINE('PASS  ' || p_name || CHR(10) || '      ' || REGEXP_SUBSTR(SQLERRM, '[^' || CHR(10) || ']+'));
            ELSE
                g_fail := g_fail + 1;
                DBMS_OUTPUT.PUT_LINE('FAIL  ' || p_name || '  (expected ' || p_code || ', got ' || SQLERRM || ')');
            END IF;
    END expect_error;

    PROCEDURE expect_ok (p_name IN VARCHAR2, p_sql IN VARCHAR2) IS
    BEGIN
        SAVEPOINT before_test;
        EXECUTE IMMEDIATE c_decl || c_begin || p_sql || ' END;';
        ROLLBACK TO before_test;
        g_pass := g_pass + 1;
        DBMS_OUTPUT.PUT_LINE('PASS  ' || p_name);
    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK TO before_test;
            g_fail := g_fail + 1;
            DBMS_OUTPUT.PUT_LINE('FAIL  ' || p_name || '  (' || SQLERRM || ')');
    END expect_ok;

BEGIN
    DBMS_OUTPUT.PUT_LINE('--- Sections that stay at school ---');

    expect_ok('C01 percussion, double bass and tuba are on the first list, and nothing else',
        q'~
        SELECT COUNT(*), COUNT(CASE WHEN o.closed_by = 'The first list' THEN 1 END) INTO n, n2 FROM school_only_section o;
        SELECT COUNT(*) INTO k FROM section WHERE UPPER(section_name) IN ('PERCUSSION', 'DOUBLE BASS', 'TUBA');
        SELECT COUNT(*) INTO k2 FROM school_only_section o JOIN section s ON s.section_id = o.section_id
         WHERE UPPER(s.section_name) IN ('PERCUSSION', 'DOUBLE BASS', 'TUBA');
        IF k < 2 OR n <> k OR k2 <> k OR n2 <> k THEN fail(n || ' closed, ' || k || ' expected'); END IF;~');

    expect_error('C02 a student cannot ask for one of them', -20601,
        q'~only_closed('Double Bass,Percussion'); ask(free_code('Double Bass'));~');

    expect_ok('C03 what a student asked for before can be rejected, but not approved',
        q'~
        only_closed('Percussion');
        c := free_code('Double Bass');
        ask(c);
        only_closed('Double Bass');
        refused(-20601, 'stso_todo.approve(' || l || ', ' || tea || ')');
        IF stso_todo.stays_at_school(c) <> 'Y' THEN fail('the To do list does not know'); END IF;
        stso_todo.reject(l, tea, 'It stays at school');
        SELECT COUNT(*) INTO n FROM loan WHERE loan_id = l AND status = 'Rejected';
        IF n <> 1 THEN fail('not rejected'); END IF;~');

    expect_ok('C04 what was approved before can still go out and come back',
        q'~
        only_closed('Percussion');
        c := free_code('Double Bass');
        ask(c);
        stso_todo.approve(l, tea);
        only_closed('Percussion,Double Bass');
        stso_todo.hand_over(l, c);
        stso_todo.mark_returned(l, c, tea, 'Good', NULL);
        SELECT COUNT(*) INTO n FROM loan WHERE loan_id = l AND status = 'Closed';
        IF n <> 1 THEN fail('not closed'); END IF;~');

    expect_ok('C05 teachers open and close sections, and the first date and name stay',
        q'~
        only_closed('Percussion');
        UPDATE school_only_section SET closed_on = today - 9, closed_by = 'Before';
        only_closed('Percussion,Cello');
        SELECT COUNT(*), COUNT(CASE WHEN closed_on = today - 9 AND closed_by = 'Before' THEN 1 END),
               COUNT(CASE WHEN closed_on = today AND closed_by = 'Test' THEN 1 END)
          INTO n, n2, k FROM school_only_section;
        IF n <> 2 OR n2 <> 1 OR k <> 1 THEN fail(n || ' closed, ' || n2 || ' old, ' || k || ' new'); END IF;
        BEGIN
            ask(free_code('Cello'));
            fail('a closed section was asked for');
        EXCEPTION
            WHEN OTHERS THEN IF SQLCODE <> -20601 THEN RAISE; END IF;
        END;
        ask(free_code('Double Bass'));
        stso_clubs.set_sections('0', 'Test');
        ask(free_code('Percussion'));
        refused(-20611, 'stso_clubs.set_sections(NULL, ''Test'')');
        refused(-20611, 'stso_clubs.set_sections(''all'', ''Test'')');~');

    DBMS_OUTPUT.PUT_LINE('--- Loans to clubs ---');

    expect_ok('C06 a club gets two instruments: the slip keeps the price and condition of that day',
        q'~
        c  := free_code('Percussion');
        c2 := free_code('Trumpet');
        lend(LOWER(c2) || ', ,' || c || ',' || c);
        UPDATE instrument SET price_rm = price_rm + 100, condition_grade = 'Fair' WHERE instrument_code = c;
        SELECT * INTO a FROM club_loan WHERE club_loan_id = k;
        IF a.club_name <> 'Brass Band' OR a.person <> 'Chong Wai Ling' OR a.purpose <> 'Annual concert' OR a.lent_on <> today
           OR a.due_date <> today + 14 OR a.first_due <> today + 14 OR a.lent_by <> who OR a.signed_how <> 'Drawn'
           OR a.signature_path <> ink OR a.person_signature <> ink2 OR a.terms_version <> stso_clubs.c_terms
           OR ABS(a.signed_at - (CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24)) > 2/1440 OR a.moved_on IS NOT NULL THEN
            fail('something on the slip is wrong');
        END IF;
        SELECT COUNT(*), COUNT(CASE WHEN ci.condition_out = 'Good' AND ci.returned_on IS NULL
                                     AND ci.price_rm = i.price_rm - CASE WHEN i.instrument_code = c THEN 100 ELSE 0 END THEN 1 END)
          INTO n, n2 FROM club_loan_item ci JOIN instrument i ON i.instrument_code = ci.instrument_code WHERE ci.club_loan_id = k;
        IF n <> 2 OR n2 <> 2 THEN fail(n || ' instruments, ' || n2 || ' right'); END IF;~');

    expect_ok('C07 everything that counts instruments sees that the club has it',
        q'~
        c := free_code('Percussion');
        SELECT available, on_loan INTO n, n2 FROM v_stock_dashboard WHERE instrument = 'Percussion';
        lend(c);
        SELECT n - available, on_loan - n2 INTO n, n2 FROM v_stock_dashboard WHERE instrument = 'Percussion';
        IF n <> 1 OR n2 <> 1 THEN fail('the stock dashboard'); END IF;
        SELECT COUNT(*) INTO n FROM v_open_items
         WHERE instrument_code = c AND loan_id IS NULL AND member_id IS NULL AND borrow_date = today AND due_date = today + 14;
        IF n <> 1 THEN fail('v_open_items'); END IF;
        IF stso_todo.club_with(c) <> 'Brass Band' OR stso_todo.club_with('Violin-1') IS NOT NULL THEN fail('the To do list'); END IF;~');

    expect_ok('C08 the teacher can type their name, and the club can sign on paper',
        q'~
        stso_clubs.lend('Choir', 'Ho Mei Fong', 'Practice', free_code('Percussion'), iso(today - 3), iso(today), who, NULL, '  ' || UPPER(who) || ' ', NULL, k);
        SELECT * INTO a FROM club_loan WHERE club_loan_id = k;
        IF a.signed_how <> 'Typed' OR a.signature_path IS NOT NULL OR a.person_signature IS NOT NULL OR a.lent_on <> today - 3 THEN
            fail('wrong signature or date');
        END IF;~');

    expect_ok('C09 a slip that is not complete is refused',
        q'~
        c := free_code('Percussion');
        v := ', ''' || c || ''', ''' || iso(today) || ''', ''' || iso(today + 14) || ''', ''' || REPLACE(who, '''', '''''') || ''', ''' || ink || ''', NULL, NULL, :k)';
        FOR t IN (SELECT 20603 AS e, '''   '', ''Chong Wai Ling'', ''Concert''' AS f FROM dual UNION ALL
                  SELECT 20603, 'RPAD(''x'', 81, ''x''), ''Chong Wai Ling'', ''Concert''' FROM dual UNION ALL
                  SELECT 20603, '''Choir'', NULL, ''Concert''' FROM dual UNION ALL
                  SELECT 20603, '''Choir'', ''Ho 012-3456789'', ''Concert''' FROM dual UNION ALL
                  SELECT 20603, '''Choir'', ''Ho Mei Fong'', NULL' FROM dual) LOOP
            BEGIN
                EXECUTE IMMEDIATE 'BEGIN stso_clubs.lend(' || t.f || v || '; END;' USING OUT k;
                fail('accepted: ' || t.f);
            EXCEPTION
                WHEN OTHERS THEN IF SQLCODE <> -t.e THEN RAISE; END IF;
            END;
        END LOOP;
        SELECT COUNT(*) INTO n FROM v_open_items WHERE instrument_code = c;
        IF n <> 0 THEN fail('something was saved'); END IF;~');

    expect_ok('C10 dates that cannot be right are refused',
        q'~
        c := free_code('Percussion');
        FOR t IN (SELECT today + 1 AS f, today + 14 AS u, NULL AS x FROM dual UNION ALL
                  SELECT ADD_MONTHS(today, -12) - 1, today + 14, NULL FROM dual UNION ALL
                  SELECT NULL, today + 14, NULL FROM dual UNION ALL
                  SELECT today - 9, today - 1, NULL FROM dual UNION ALL
                  SELECT today, ADD_MONTHS(today, 12) + 1, NULL FROM dual UNION ALL
                  SELECT today, NULL, '2027-02-31' FROM dual UNION ALL
                  SELECT today, NULL, 'tomorrow' FROM dual UNION ALL
                  SELECT today, NULL, NULL FROM dual) LOOP
            BEGIN
                stso_clubs.lend('Choir', 'Ho Mei Fong', 'Concert', c, iso(t.f), NVL(t.x, iso(t.u)), who, ink, NULL, NULL, k);
                fail('accepted: ' || t.f || ' to ' || NVL(t.x, t.u));
            EXCEPTION
                WHEN OTHERS THEN IF SQLCODE <> -20604 THEN RAISE; END IF;
            END;
        END LOOP;~');

    expect_ok('C11 and so are signatures that are none',
        q'~
        c := free_code('Percussion');
        FOR t IN (SELECT NULL AS s, NULL AS typed, NULL AS p FROM dual UNION ALL
                  SELECT 'M10 10', NULL, NULL FROM dual UNION ALL
                  SELECT ink || '"/><script>', NULL, NULL FROM dual UNION ALL
                  SELECT NULL, 'Somebody Else', NULL FROM dual UNION ALL
                  SELECT ink, NULL, 'M10 10L12 12' FROM dual) LOOP
            BEGIN
                stso_clubs.lend('Choir', 'Ho Mei Fong', 'Concert', c, iso(today), iso(today + 1), who, t.s, t.typed, t.p, k);
                fail('accepted: ' || t.s || t.typed || t.p);
            EXCEPTION
                WHEN OTHERS THEN IF SQLCODE <> -20606 THEN RAISE; END IF;
            END;
        END LOOP;~');

    expect_ok('C12 an instrument that is not there to lend is refused, and then nothing on the slip is lent',
        q'~
        only_closed('Percussion');
        c := free_code('Trumpet');
        lend(c);
        c2 := free_code('Cello');
        ask(c2);
        stso_todo.approve(l, tea);
        c3 := free_code('Viola');
        UPDATE instrument SET condition_grade = 'Damaged' WHERE instrument_code = c3;
        FOR t IN (SELECT c AS code FROM dual UNION ALL SELECT c2 FROM dual UNION ALL SELECT c3 FROM dual UNION ALL
                  SELECT 'Kazoo-9' FROM dual UNION ALL SELECT ' , ' FROM dual UNION ALL SELECT NULL FROM dual) LOOP
            BEGIN
                stso_clubs.lend('Choir', 'Ho Mei Fong', 'Concert', CASE WHEN TRIM(REPLACE(t.code, ',')) IS NULL THEN t.code ELSE free_code('Percussion') || ',' || t.code END,
                                iso(today), iso(today + 1), who, ink, NULL, NULL, k);
                fail('accepted: ' || t.code);
            EXCEPTION
                WHEN OTHERS THEN IF SQLCODE <> -20605 THEN RAISE; END IF;
            END;
        END LOOP;
        SELECT COUNT(*) INTO n FROM club_loan WHERE club_name = 'Choir';
        IF n <> 0 THEN fail(n || ' slips were saved'); END IF;~');

    expect_ok('C13 a student cannot get what a club has, until it is back',
        q'~
        only_closed('Percussion');
        c := free_code('Trumpet');
        ask(c);
        lend(c);
        refused(-20602, 'stso_todo.approve(' || l || ', ' || tea || ')');
        stso_clubs.take_back(k, c, 'Good', NULL, who);
        stso_todo.approve(l, tea);
        SELECT COUNT(*) INTO n FROM v_open_items WHERE instrument_code = c AND member_id = 8;
        IF n <> 1 THEN fail('not approved'); END IF;~');

    expect_ok('C14 they come back one by one, once, and the instrument keeps its new condition',
        q'~
        c  := free_code('Double Bass');
        c2 := free_code('Double Bass', c);
        lend(c || ',' || c2);
        stso_clubs.take_back(k, c, 'Fair', '  a stand   is loose ', who);
        SELECT * INTO b FROM club_loan_item WHERE club_loan_id = k AND instrument_code = c;
        IF b.returned_on <> today OR b.returned_to <> who OR b.condition_in <> 'Fair' OR b.note <> 'a stand is loose' THEN fail('the return'); END IF;
        SELECT * INTO i FROM instrument WHERE instrument_code = c;
        IF i.condition_grade <> 'Fair' OR INSTR(i.remark, 'loose') > 0 THEN fail('the instrument: ' || i.condition_grade || ' ' || i.remark); END IF;
        SELECT COUNT(*) INTO n FROM v_open_items WHERE instrument_code IN (c, c2);
        IF n <> 1 THEN fail(n || ' still out'); END IF;
        refused(-20608, 'stso_clubs.take_back(' || k || ', ''' || c || ''', ''Good'', NULL, ''T'')');
        refused(-20607, 'stso_clubs.take_back(' || k || ', ''' || c2 || ''', ''Written Off'', ''gone'', ''T'')');
        refused(-20607, 'stso_clubs.take_back(' || k || ', ''' || c2 || ''', NULL, NULL, ''T'')');
        stso_clubs.take_back(k, c2, 'Good', NULL, who);
        lend(c || ',' || c2, 'Choir');~');

    expect_ok('C15 one that comes back damaged gets a report, which names the club and no student',
        q'~
        only_closed('Percussion');
        c := free_code('Trumpet');
        ask(c);
        stso_todo.approve(l, tea);
        stso_todo.hand_over(l, c);
        stso_todo.mark_returned(l, c, tea, 'Good', NULL);
        lend(c);
        refused(-20607, 'stso_clubs.take_back(' || k || ', ''' || c || ''', ''Damaged'', ''  '', ''T'')');
        refused(-20504, 'stso_store.report_damage(''' || c || ''', ''dent'', ''T'')');
        stso_clubs.take_back(k, c, 'Damaged', 'Dent in the bell', who);
        SELECT COUNT(*), MIN(report_id) INTO n, n2 FROM damage_report WHERE instrument_code = c AND closed_on IS NULL;
        IF n <> 1 THEN fail(n || ' reports'); END IF;
        SELECT * INTO r FROM damage_report WHERE report_id = n2;
        IF r.loan_id IS NOT NULL OR r.what <> 'Dent in the bell (came back from Brass Band)' OR r.reported_by <> who OR r.reported_on <> today THEN
            fail('the report: ' || r.what || ', loan ' || r.loan_id);
        END IF;
        SELECT condition_grade INTO v FROM instrument WHERE instrument_code = c;
        IF v <> 'Damaged' THEN fail('the condition is ' || v); END IF;
        -- found later, in the store: the club had it after the student
        stso_store.mark_repaired(c, 'Good', 'Dent removed', NULL, who);
        stso_store.report_damage(c, 'Valve stuck', who);
        SELECT COUNT(*) INTO n FROM damage_report WHERE instrument_code = c AND closed_on IS NULL AND loan_id IS NULL;
        IF n <> 1 THEN fail('the second report names a student'); END IF;~');

    expect_ok('C16 a teacher can move the return date while something is out, and the slip keeps the first one',
        q'~
        c := free_code('Percussion');
        lend(c);
        stso_clubs.move_date(k, iso(today + 30), 'Somebody');
        SELECT * INTO a FROM club_loan WHERE club_loan_id = k;
        IF a.due_date <> today + 30 OR a.first_due <> today + 14 OR a.moved_on <> today OR a.moved_by <> 'Somebody' THEN fail('wrong dates'); END IF;
        refused(-20604, 'stso_clubs.move_date(' || k || ', ''' || iso(today - 1) || ''', ''T'')');
        refused(-20604, 'stso_clubs.move_date(' || k || ', NULL, ''T'')');
        stso_clubs.take_back(k, c, 'Good', NULL, who);
        refused(-20608, 'stso_clubs.move_date(' || k || ', ''' || iso(today + 3) || ''', ''T'')');~');

    expect_ok('C17 nobody can change or delete what was signed, or a return',
        q'~
        c := free_code('Percussion');
        lend(c);
        refused(-20612, 'UPDATE club_loan SET person = ''X'' WHERE club_loan_id = ' || k);
        refused(-20612, 'UPDATE club_loan SET signature_path = NULL, signed_how = ''Typed'' WHERE club_loan_id = ' || k);
        refused(-20612, 'UPDATE club_loan SET first_due = first_due + 1 WHERE club_loan_id = ' || k);
        refused(-20612, 'DELETE FROM club_loan WHERE club_loan_id = ' || k);
        refused(-20612, 'DELETE FROM club_loan_item WHERE club_loan_id = ' || k);
        refused(-20612, 'UPDATE club_loan_item SET price_rm = 1 WHERE club_loan_id = ' || k);
        stso_clubs.take_back(k, c, 'Good', NULL, who);
        refused(-20612, 'UPDATE club_loan_item SET condition_in = ''Fair'' WHERE club_loan_id = ' || k);
        refused(-20612, 'UPDATE club_loan_item SET returned_on = NULL, returned_to = NULL, condition_in = NULL WHERE club_loan_id = ' || k);~');

    expect_error('C18 the table itself refuses two clubs at once', -1,
        q'~
        c := free_code('Percussion');
        lend(c);
        lend(free_code('Double Bass'), 'Choir');
        INSERT INTO club_loan_item (club_loan_id, instrument_code, price_rm, condition_out) VALUES (k, c, 1, 'Good');~');

    expect_ok('C19 the stock check and the scanner know that a club has it',
        q'~
        DELETE FROM stock_check WHERE finished_at IS NULL;
        c := free_code('Percussion');
        lend(c);
        IF stso_store.state_of(c) <> 'club' THEN fail('the scanner says ' || stso_store.state_of(c)); END IF;
        stso_store.start_check('T', k2);
        SELECT expected INTO v FROM stock_check_item WHERE check_id = k2 AND instrument_code = c;
        IF v <> 'Loan' THEN fail('the stock check looks for it in the ' || v); END IF;
        stso_clubs.take_back(k, c, 'Good', NULL, who);
        stso_store.catch_up(k2);
        SELECT expected INTO v FROM stock_check_item WHERE check_id = k2 AND instrument_code = c;
        IF v <> 'Store' THEN fail('back, but not expected in the store'); END IF;~');

    DBMS_OUTPUT.PUT_LINE(CHR(10) || 'Result: ' || g_pass || ' passed, ' || g_fail || ' failed');
END;
/
