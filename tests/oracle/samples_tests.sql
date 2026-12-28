-- =====================================================================
-- Runs sql/30_remove_samples.sql in every way there is, and looks at what is left.
--
-- Run by tests/oracle/run.sh twice: after all the other tests on the sample data, and on
-- the production-size data of 11. It reads the script as a file and changes its two
-- switches, so what is tested is the file itself. The throw-away database is empty
-- afterwards, as the live one will be. Never run this on oracleapex.com.
-- =====================================================================
SET SERVEROUTPUT ON SIZE UNLIMITED FORMAT WRAPPED
VARIABLE n_pass NUMBER
VARIABLE n_fail NUMBER

DECLARE
    TYPE t_n IS TABLE OF NUMBER INDEX BY VARCHAR2(128);
    g_pass     PLS_INTEGER := 0;
    g_fail     PLS_INTEGER := 0;
    g_out      CLOB;               -- what the script said
    g_err      VARCHAR2(2000);     -- the error it ended with
    v_start    t_n;
    v_now      t_n;
    v_big      BOOLEAN;
    v_most     NUMBER;
    v_teacher  NUMBER;
    v_real     NUMBER;
    v_same     NUMBER;
    v_changed  NUMBER;
    v_loan     NUMBER;
    v_code     VARCHAR2(20);
    v_check    NUMBER;
    v_n        NUMBER;
    v_m        NUMBER;
    v_text     VARCHAR2(4000);
    v_today    DATE := TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24);

    PROCEDURE yes (p_name IN VARCHAR2, p_true IN BOOLEAN, p_got IN VARCHAR2 DEFAULT NULL) IS
    BEGIN
        IF p_true THEN g_pass := g_pass + 1; ELSE g_fail := g_fail + 1; END IF;
        DBMS_OUTPUT.PUT_LINE(CASE WHEN p_true THEN 'PASS  ' ELSE 'FAIL  ' END || p_name || CASE WHEN p_true THEN NULL ELSE '  (' || SUBSTR(NVL(p_got, g_err), 1, 1500) || ')' END);
    END yes;

    FUNCTION said (p_words IN VARCHAR2) RETURN BOOLEAN IS
    BEGIN
        RETURN INSTR(g_out, p_words) > 0;
    END said;

    -- how many rows every table has
    FUNCTION counts RETURN t_n IS
        v_all  t_n;
        v_rows NUMBER;
    BEGIN
        FOR t IN (SELECT table_name FROM user_tables
                   WHERE table_name NOT LIKE 'USER\_ORDS\_%' ESCAPE '\' AND table_name NOT LIKE 'STUB\_%' ESCAPE '\' AND table_name NOT LIKE 'APEX\_%' ESCAPE '\') LOOP
            EXECUTE IMMEDIATE 'SELECT COUNT(*) FROM "' || t.table_name || '"' INTO v_rows;
            v_all(t.table_name) := v_rows;
        END LOOP;
        RETURN v_all;
    END counts;

    -- "LOAN 15 > 2, MEMBER 17 > 3": the tables that got more or fewer rows
    FUNCTION difference (p_a IN t_n, p_b IN t_n) RETURN VARCHAR2 IS
        v_out VARCHAR2(4000);
        k     VARCHAR2(128) := p_a.FIRST;
    BEGIN
        WHILE k IS NOT NULL LOOP
            IF p_a(k) <> p_b(k) THEN
                v_out := v_out || ', ' || k || ' ' || p_a(k) || ' > ' || p_b(k);
            END IF;
            k := p_a.NEXT(k);
        END LOOP;
        RETURN SUBSTR(v_out, 3);
    END difference;

    FUNCTION all_rules_on RETURN BOOLEAN IS
        v_off NUMBER;
    BEGIN
        SELECT COUNT(*) INTO v_off FROM user_triggers WHERE status <> 'ENABLED';
        RETURN v_off = 0;
    END all_rules_on;

    -- The file with these two switches. Its output goes to g_out, its error to g_err.
    PROCEDURE run_30 (p_remove IN VARCHAR2, p_instruments IN VARCHAR2) IS
        v_file   BFILE := BFILENAME('STSO_SQL', '30_remove_samples.sql');
        v_sql    CLOB;
        v_to     INTEGER := 1;
        v_from   INTEGER := 1;
        v_lang   INTEGER := DBMS_LOB.DEFAULT_LANG_CTX;
        v_warn   INTEGER;
        v_first  INTEGER;
        v_mine   DBMS_OUTPUT.CHARARR;
        v_its    DBMS_OUTPUT.CHARARR;
        v_a      INTEGER := 1000000;
        v_b      INTEGER := 1000000;
    BEGIN
        DBMS_LOB.CREATETEMPORARY(v_sql, TRUE);
        DBMS_LOB.OPEN(v_file, DBMS_LOB.LOB_READONLY);
        DBMS_LOB.LOADCLOBFROMFILE(v_sql, v_file, DBMS_LOB.LOBMAXSIZE, v_to, v_from, NLS_CHARSET_ID('AL32UTF8'), v_lang, v_warn);
        DBMS_LOB.CLOSE(v_file);
        v_sql := REPLACE(v_sql, 'c_remove       CONSTANT BOOLEAN := FALSE;', 'c_remove       CONSTANT BOOLEAN := ' || p_remove || ';');
        v_sql := REPLACE(v_sql, 'c_instruments  CONSTANT BOOLEAN := FALSE;', 'c_instruments  CONSTANT BOOLEAN := ' || p_instruments || ';');
        v_first := INSTR(v_sql, CHR(10) || 'DECLARE') + 1;
        v_sql := SUBSTR(v_sql, v_first, INSTR(v_sql, CHR(10) || 'END;', -1) + 5 - v_first);

        DBMS_OUTPUT.GET_LINES(v_mine, v_a);
        g_err := NULL;
        g_out := ' ';
        BEGIN
            EXECUTE IMMEDIATE v_sql;
        EXCEPTION
            WHEN OTHERS THEN g_err := SQLERRM;
        END;
        DBMS_OUTPUT.GET_LINES(v_its, v_b);
        FOR i IN 1 .. v_a LOOP
            DBMS_OUTPUT.PUT_LINE(v_mine(i));
        END LOOP;
        DBMS_OUTPUT.PUT_LINE(CHR(10) || '--- 30_remove_samples.sql, ' || p_remove || ' and ' || p_instruments || ' ---');
        FOR i IN 1 .. v_b LOOP
            g_out := g_out || v_its(i) || CHR(10);
            DBMS_OUTPUT.PUT_LINE('      | ' || v_its(i));
        END LOOP;
    END run_30;
BEGIN
    -- SQL Workshop: signed in to APEX, but not in the teachers' app
    stub_session.sign_in('MAKER@STSO.EXAMPLE.COM', '7001', '4500');
    SELECT COUNT(*) INTO v_n FROM member;
    v_big := v_n > 100;
    v_most := CASE WHEN v_big THEN 164 ELSE 17 END;   -- the last made-up student

    -- ---------- while nobody else is on the list of teachers ----------
    run_30('FALSE', 'FALSE');
    yes('S01 without a real teacher the made-up ones stay', said('Stays: Tan Mei Ling (tan_ml). Nobody else is on the list of teachers yet.')
        AND said('Stays: Wong Kah Hoe (wong_kh). Nobody else') AND g_err IS NULL);

    -- ---------- what the school added and changed ----------
    INSERT INTO teacher (full_name, username, email, phone_no) VALUES ('Zt Guru', 'zt_guru', 'zt.guru@example.com', '012-7999000') RETURNING teacher_id INTO v_teacher;
    INSERT INTO member (full_name, class_name, section_id) VALUES ('Zt Murid', '4 Zt', 1) RETURNING member_id INTO v_real;
    INSERT INTO member (full_name, class_name, section_id) VALUES ('Lee Kai Wen', '1 Zt', 2) RETURNING member_id INTO v_same;     -- also the name of a made-up student
    UPDATE member SET full_name = 'Zt Nama Baru' WHERE ic_no = '091203-08-0009' RETURNING member_id INTO v_changed;               -- was Yap Jun Hao
    UPDATE instrument SET remark = 'Zt new strings' WHERE instrument_code = 'Violin-4';
    SELECT MIN(i.instrument_code) INTO v_code
      FROM instrument i
     WHERE i.section_id = 5 AND i.condition_grade = 'Good' AND i.remark IS NULL
       AND NOT EXISTS (SELECT 1 FROM loan_item li JOIN loan l ON l.loan_id = li.loan_id
                        WHERE li.instrument_code = i.instrument_code AND li.return_date IS NULL AND l.status IN ('Pending', 'Approved'));
    INSERT INTO loan (member_id, request_date, due_date) VALUES (v_real, v_today, LAST_DAY(ADD_MONTHS(v_today, 4))) RETURNING loan_id INTO v_loan;
    INSERT INTO loan_item (loan_id, instrument_code) VALUES (v_loan, v_code);
    UPDATE loan SET status = 'Approved', teacher_id = 3, decision_date = v_today WHERE loan_id = v_loan;
    UPDATE loan_item SET borrow_date = v_today, borrow_sign = 'Zt Murid' WHERE loan_id = v_loan;
    INSERT INTO payment (loan_id, paid_date) VALUES (v_loan, v_today);
    -- a made-up student with a login, a committee PIN and an email, and one who asked again
    EXECUTE IMMEDIATE 'INSERT INTO committee_access (member_id, pin_salt, pin_hash) SELECT 1, ''AB'', ''CD'' FROM dual WHERE NOT EXISTS (SELECT 1 FROM committee_access WHERE member_id = 1)';
    INSERT INTO member_account (member_id, email, pw_salt, pw_hash, pw_rounds)
        SELECT member_id, 'zt.sample' || member_id || '@moe-dl.edu.my', 'AB', 'CD', 1 FROM member
         WHERE member_id IN (16, 17) AND member_id NOT IN (SELECT member_id FROM member_account);
    UPDATE member_account SET last_login = CASE member_id WHEN 17 THEN v_today END WHERE member_id IN (16, 17);
    INSERT INTO loan (member_id, request_date, due_date) VALUES (13, v_today, LAST_DAY(ADD_MONTHS(v_today, 4))) RETURNING loan_id INTO v_n;
    INSERT INTO loan_item (loan_id, instrument_code) SELECT v_n, MAX(instrument_code) FROM instrument WHERE section_id = 5 AND condition_grade = 'Good' AND instrument_code <> v_code;
    COMMIT;
    IF v_big THEN
        INSERT INTO instrument_origin (instrument_code, paid_by, noted_on, noted_by) VALUES ('Cello-2', 'PIBG', v_today, 'Zt Guru');
        stso_store.start_check('Zt Guru', v_check);
        stso_store.finish_check(v_check, 'Zt Guru');
        COMMIT;
    END IF;
    stso_guard.print_start_codes;   -- as on the day when the second step goes live: one for everybody on the list
    v_start := counts;

    -- ---------- as the file is: only a list ----------
    run_30('FALSE', 'FALSE');
    v_now := counts;
    yes('S02 as it is, the script changes nothing', g_err IS NULL AND difference(v_start, v_now) IS NULL AND all_rules_on, g_err || difference(v_start, v_now));
    yes('S03 and says so', said('NOTHING WAS CHANGED.'));
    yes('S04 a student whose name was changed stays', said('Stays: member ' || v_changed || ', with the IC number of a made-up student and another name.'));
    yes('S05 and one with a made-up name and no IC number', said('Stays: member ' || v_same || ', with the name of a made-up student and another IC number, or none.'));
    yes('S06 a loan that is newer than the sample data is pointed out', said('LOOK: these loans go too') AND said('loan ' || v_n || ' of ') AND said(', Chan Hao Ran, Pending: '));
    yes('S38 the list says who has a login, and which one was used', REGEXP_LIKE(g_out, 'Foo Hui Min, [^:]+: ([0-9]+ loans?, )?a login' || CHR(10))
        AND REGEXP_LIKE(g_out, 'Hafiz bin Osman, [^:]+: ([0-9]+ loans?, )?a login that somebody used' || CHR(10)));
    yes('S07 an instrument that was changed stays', said('Stays: Violin-4. It was changed since.'));
    yes('S08 and one that a real student has', said('Stays: ' || v_code || ', because of a loan that stays'));
    yes('S09 and one with a note about who paid', REGEXP_LIKE(g_out, 'Stays: Cello-2, because of [a-z, ]*a note about who paid for it[.]'));
    yes('S10 the teacher who approved that loan stays', said('Stays: Nurul Aina binti Hassan (nurul_ah), because of a loan that stays'));
    yes('S11 no IC number and no phone number is in the list', NOT REGEXP_LIKE(g_out, '[0-9]{6}-[0-9]{2}-[0-9]{4}|01[0-9]-[0-9]{7}'));

    -- ---------- when an earlier run was cut off, or something goes wrong ----------
    EXECUTE IMMEDIATE 'ALTER TRIGGER trg_loan_rules DISABLE';
    run_30('FALSE', 'FALSE');
    yes('S12 a rule that an earlier run left off is on again', all_rules_on AND said('An earlier run was cut off. The rule that keeps decided loans is on again.'));

    EXECUTE IMMEDIATE 'CREATE TRIGGER zs_fails BEFORE DELETE ON member BEGIN RAISE_APPLICATION_ERROR(-20001, ''Zt says no.''); END;';
    run_30('TRUE', 'TRUE');
    v_now := counts;
    yes('S13 an error in the middle: nothing is gone', difference(v_start, v_now) IS NULL, difference(v_start, v_now));
    yes('S14 the script says why', g_err LIKE '%NOTHING WAS CHANGED%Zt says no.%');
    yes('S15 and the rule is on', all_rules_on);
    EXECUTE IMMEDIATE 'DROP TRIGGER zs_fails';

    -- ---------- the people ----------
    run_30('TRUE', 'FALSE');
    v_now := counts;
    yes('S16 the people are gone', g_err IS NULL AND said('DONE. These rows are gone, and the rule that keeps decided loans is on again.'));
    SELECT COUNT(*), COUNT(CASE WHEN member_id = v_changed THEN 1 END) INTO v_n, v_m
      FROM member WHERE member_id <= 17 OR (v_most = 164 AND member_id BETWEEN 21 AND 164);
    yes('S17 every made-up student, but not the one whose name was changed', v_n = 1 AND v_m = 1, v_n || ' ' || v_m);
    SELECT COUNT(*) INTO v_n FROM member WHERE member_id IN (v_real, v_same);
    yes('S18 the real ones are here', v_n = 2);
    SELECT COUNT(*), MAX(l.status || ' ' || li.instrument_code || ' ' || li.borrow_sign || ' ' || p.rate_code) INTO v_n, v_text
      FROM loan l JOIN loan_item li ON li.loan_id = l.loan_id JOIN payment p ON p.loan_id = l.loan_id WHERE l.member_id = v_real;
    yes('S19 with the loan, its instrument and the payment', v_n = 1 AND v_text = 'Approved ' || v_code || ' Zt Murid LONG', v_text);
    SELECT COUNT(*) INTO v_n FROM loan l WHERE l.member_id = v_changed;
    yes('S20 and the loans of the student whose name was changed', v_n >= 1);
    SELECT COUNT(*) INTO v_n FROM loan l WHERE NOT EXISTS (SELECT 1 FROM loan_item li WHERE li.loan_id = l.loan_id);
    yes('S21 no loan lost its instruments', v_n = 0, v_n);
    yes('S22 nothing else changed', v_now('INSTRUMENT') = v_start('INSTRUMENT') AND v_now('SECTION') = v_start('SECTION') AND v_now('RENTAL_RATE') = v_start('RENTAL_RATE')
        AND v_now('CLUB_LOAN') = v_start('CLUB_LOAN') AND v_now('CLUB_LOAN_ITEM') = v_start('CLUB_LOAN_ITEM') AND v_now('STOCK_CHECK') = v_start('STOCK_CHECK')
        AND v_now('STOCK_CHECK_ITEM') = v_start('STOCK_CHECK_ITEM') AND v_now('DAMAGE_REPORT') = v_start('DAMAGE_REPORT') AND v_now('LOAN_TERMS') = v_start('LOAN_TERMS'),
        difference(v_start, v_now));
    SELECT COUNT(*) INTO v_n FROM committee_access;
    yes('S23 the committee PIN went with its student', v_n = 0, v_n);
    v_n := NULL;
    BEGIN
        DELETE FROM loan WHERE loan_id = v_loan;
        ROLLBACK;
    EXCEPTION
        WHEN OTHERS THEN v_n := SQLCODE;
    END;
    yes('S24 a decided loan is kept again', v_n = -20008 AND all_rules_on, v_n);
    SELECT COUNT(*), COUNT(CASE WHEN what = 'samples_out' AND kind = 'job' THEN 1 END), MAX(CASE WHEN what = 'samples_out' THEN detail END) INTO v_n, v_m, v_text
      FROM activity_log WHERE app_user = 'MAKER@STSO.EXAMPLE.COM' AND what IN ('samples_out', 'row_remove');
    yes('S25 one line under Activity, and not one for every row', v_n = 1 AND v_m = 1 AND REGEXP_LIKE(v_text, '^[0-9]+ students, [0-9]+ teachers? and 0 instruments$'), v_n || ' ' || v_m || ' ' || v_text);
    SELECT COUNT(*) INTO v_n
      FROM teacher t
     WHERE t.teacher_id <= 5 AND NOT EXISTS (SELECT 1 FROM loan l WHERE l.teacher_id = t.teacher_id) AND NOT EXISTS (SELECT 1 FROM teacher_access a WHERE a.teacher_id = t.teacher_id)
       AND NOT EXISTS (SELECT 1 FROM loan_agreement_teacher a WHERE a.teacher_id = t.teacher_id)
       AND NOT EXISTS (SELECT 1 FROM payment_proof p WHERE p.verified_by = t.teacher_id);
    SELECT COUNT(*) INTO v_m FROM teacher WHERE teacher_id IN (3, v_teacher);
    yes('S26 the made-up teachers that nothing refers to are gone, also with a start code, and the others are here', v_n = 0 AND v_m = 2, v_n || ' ' || v_m);

    -- ---------- the instruments ----------
    run_30('TRUE', 'TRUE');
    v_now := counts;
    yes('S27 the instruments are gone too', g_err IS NULL AND v_now('INSTRUMENT') < v_start('INSTRUMENT') / 2, g_err || ' ' || v_now('INSTRUMENT'));
    SELECT COUNT(*) INTO v_n FROM instrument WHERE instrument_code IN ('Violin-4', v_code, 'Cello-2');
    yes('S28 but not one that was changed, that somebody has or that has a note', v_n = 3, v_n);
    SELECT COUNT(*), LISTAGG(i.instrument_code, ', ' ON OVERFLOW TRUNCATE) WITHIN GROUP (ORDER BY i.instrument_code) INTO v_n, v_text
      FROM instrument i
     WHERE i.instrument_code <> 'Violin-4' AND i.condition_grade IN ('Good', 'Written Off')
       AND NOT EXISTS (SELECT 1 FROM loan_item x WHERE x.instrument_code = i.instrument_code) AND NOT EXISTS (SELECT 1 FROM loan_agreement_item x WHERE x.instrument_code = i.instrument_code)
       AND NOT EXISTS (SELECT 1 FROM club_loan_item x WHERE x.instrument_code = i.instrument_code) AND NOT EXISTS (SELECT 1 FROM instrument_origin x WHERE x.instrument_code = i.instrument_code)
       AND NOT EXISTS (SELECT 1 FROM damage_report x WHERE x.instrument_code = i.instrument_code) AND i.remark IS NULL;
    yes('S29 every other one is gone', v_n = 0, v_text);
    IF v_big THEN
        yes('S30 all that is left of the large data', v_now('MEMBER') = 3 AND v_now('LOAN') = v_now('PAYMENT') AND v_now('LOAN') = 2 AND v_now('INSTRUMENT') = 4,
            'members ' || v_now('MEMBER') || ', loans ' || v_now('LOAN') || ', payments ' || v_now('PAYMENT') || ', instruments ' || v_now('INSTRUMENT'));
        SELECT COUNT(*) INTO v_n FROM stock_check_item WHERE check_id = v_check;
        yes('S31 the stock check keeps the lines of what is still here', v_n = 4, v_n);
    END IF;

    run_30('TRUE', 'TRUE');
    yes('S32 a third run finds nothing more', g_err IS NULL AND said('STUDENTS: 0 of ') AND said('INSTRUMENTS: 0 of ') AND all_rules_on);
    v_start := v_now;
    v_now := counts;
    yes('S33 and changes nothing, not even the log', difference(v_start, v_now) IS NULL, difference(v_start, v_now));

    -- ---------- the school's own lists come in ----------
    SELECT JSON_ARRAYAGG(JSON_ARRAY('Zt ' || TO_CHAR(TO_DATE(LEVEL, 'J'), 'JSP'), MOD(LEVEL, 5) + 1 || ' Zt', CASE MOD(LEVEL, 2) WHEN 0 THEN 'Violin' ELSE 'Cello' END) RETURNING CLOB)
      INTO g_out FROM dual CONNECT BY LEVEL <= 160;
    stso_lists.add_new('students', g_out, 160, 160, v_n);
    yes('S34 160 students from a list', v_n = 160, v_n);
    SELECT JSON_ARRAYAGG(JSON_ARRAY('Violin-' || LEVEL, 'Violin', 'Zt', 'ZT-' || LEVEL, '700') RETURNING CLOB) INTO g_out FROM dual CONNECT BY LEVEL <= 40;
    SELECT 40 - COUNT(*) INTO v_m FROM instrument WHERE instrument_code LIKE 'Violin-%';
    stso_lists.add_new('instruments', g_out, 40, v_m, v_n);
    yes('S35 and violins with the codes that the made-up ones had. What stayed is left alone', v_n = v_m AND v_n BETWEEN 30 AND 39, v_n);
    ROLLBACK;

    :n_pass := g_pass;
    :n_fail := g_fail;
EXCEPTION
    WHEN OTHERS THEN
        DBMS_OUTPUT.PUT_LINE('FAIL  this ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE);
END;
/

-- The real teacher signs in, and an almost empty store breaks nothing
DECLARE
    g_pass   PLS_INTEGER := NVL(:n_pass, 0);
    g_fail   PLS_INTEGER := NVL(:n_fail, 1);
    v_code   VARCHAR2(9);
    v_until  DATE;
    v_token  VARCHAR2(64);
    v_error  VARCHAR2(400);
    v_codes  stso_guard.t_codes;
    v_id     NUMBER;
    v_html   CLOB;

    PROCEDURE yes (p_name IN VARCHAR2, p_true IN BOOLEAN, p_got IN VARCHAR2 DEFAULT NULL) IS
    BEGIN
        IF p_true THEN g_pass := g_pass + 1; ELSE g_fail := g_fail + 1; END IF;
        DBMS_OUTPUT.PUT_LINE(CASE WHEN p_true THEN 'PASS  ' ELSE 'FAIL  ' END || p_name || CASE WHEN p_true THEN NULL ELSE '  (' || SUBSTR(p_got, 1, 1500) || ')' END);
    END yes;
BEGIN
    apex_application.g_flow_id := 166554;
    apex_application.g_flow_step_id := 1;
    stub_session.sign_in('ZT.GURU@EXAMPLE.COM', '7002');
    SELECT teacher_id INTO v_id FROM teacher WHERE username = 'zt_guru';
    stso_guard.make_start(v_id, NULL, v_code, v_until);
    stso_guard.use_start('ZT.GURU@EXAMPLE.COM', '7002', v_code, v_error);
    v_codes := stso_guard.new_codes('ZT.GURU@EXAMPLE.COM', 20);
    stso_guard.sign_in('ZT.GURU@EXAMPLE.COM', '7002', v_codes(1), '0', 'Test', v_token, v_error);
    COMMIT;
    v_html := stso_todo.render;
    yes('S36 the To do list opens', INSTR(v_html, 'data-guard') = 0 AND DBMS_LOB.GETLENGTH(v_html) > 500, DBMS_LOB.SUBSTR(v_html, 600, 1));
    FOR r IN (SELECT COLUMN_VALUE AS job FROM sys.odcivarchar2list('todo_summary', 'proof_list', 'login_list', 'sign_list', 'sign_find', 'store_codes', 'store_repairs', 'store_check',
                                                                  'club_now', 'club_list', 'club_free', 'asset_list', 'mail_list', 'guard_people', 'guard_log', 'list_start')) LOOP
        apex_application.g_x01 := r.job;
        apex_application.g_x02 := NULL;
        apex_application.g_x03 := NULL;
        apex_application.g_x04 := NULL;
        apex_json.initialize_clob_output;
        stso_todo.ajax;
        v_html := apex_json.get_clob_output;
        apex_json.free_output;
        yes('S37 ' || r.job || ' answers', INSTR(v_html, '"ok":true') + INSTR(v_html, '"ok" : true') + INSTR(v_html, '"ok": true') > 0, DBMS_LOB.SUBSTR(v_html, 600, 1));
    END LOOP;
    DBMS_OUTPUT.PUT_LINE(CHR(10) || 'Result: ' || g_pass || ' passed, ' || g_fail || ' failed');
EXCEPTION
    WHEN OTHERS THEN
        DBMS_OUTPUT.PUT_LINE('FAIL  this ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE);
END;
/
