-- =====================================================================
-- STSO Inventory & Loan Database
-- 17_sign_and_store_tests.sql  (testing the signature and the store jobs, optional)
--
-- Tests stso_sign (15_loan_signature.sql) and stso_store with its trigger
-- (16_store_checks.sql). Not part of run_all.sql, because it needs both.
-- No ORDS calls. Run after 16_store_checks.sql on the sample data
-- (04_sample_data.sql), with server output on.
-- Every test runs inside a savepoint and is rolled back. Nothing here
-- commits: procedures that commit are only called on paths that return
-- before their COMMIT (401/403), or not at all. The jobs behind the buttons
-- (teacher_ajax) do commit, so tests/oracle/ajax_tests.sql checks those on
-- the throw-away database that GitHub starts.
--
-- Sample members used: 8 Priya a/p Raj Kumar (no committee post, no loans)
--                      4 Muhammad Haziq bin Rahman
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
    today  DATE          := TRUNC(stso_auth.now_myt);
    mon    VARCHAR2(7)   := TO_CHAR(ADD_MONTHS(TRUNC(stso_auth.now_myt), 2), 'YYYY-MM');
    st     PLS_INTEGER;
    l      NUMBER;
    l2     NUMBER;
    d      DATE;
    err    VARCHAR2(400);
    c      VARCHAR2(20);
    c2     VARCHAR2(20);
    c3     VARCHAR2(20);
    n      NUMBER;
    n2     NUMBER;
    k      NUMBER;
    k2     NUMBER;
    tea    NUMBER;
    who    VARCHAR2(80);
    tok    VARCHAR2(64);
    v      VARCHAR2(4000);
    j      CLOB;
    a      loan_agreement%ROWTYPE;
    g      loan_agreement_parent%ROWTYPE;
    t      loan_agreement_teacher%ROWTYPE;
    r      damage_report%ROWTYPE;
    i      instrument%ROWTYPE;
    s      stock_check_item%ROWTYPE;

    PROCEDURE fail (p_why IN VARCHAR2) IS
    BEGIN
        RAISE_APPLICATION_ERROR(-20999, p_why);
    END fail;

    -- one call that has to be refused with this error
    PROCEDURE refused (p_code IN NUMBER, p_call IN VARCHAR2) IS
    BEGIN
        EXECUTE IMMEDIATE 'BEGIN ' || p_call || '; END;';
        fail('accepted: ' || p_call);
    EXCEPTION
        WHEN OTHERS THEN
            IF SQLCODE <> p_code THEN RAISE; END IF;
    END refused;

    -- an instrument in good order that nobody holds or asked for
    FUNCTION free_code (p_not IN VARCHAR2 DEFAULT '-') RETURN VARCHAR2 IS
        v_code VARCHAR2(20);
    BEGIN
        SELECT MIN(i.instrument_code) INTO v_code
          FROM instrument i
         WHERE i.condition_grade = 'Good'
           AND i.instrument_code <> p_not
           AND NOT EXISTS (SELECT 1
                             FROM loan_item li
                             JOIN loan lo ON lo.loan_id = li.loan_id
                            WHERE li.instrument_code = i.instrument_code
                              AND li.return_date IS NULL
                              AND lo.status IN ('Pending', 'Approved'));
        RETURN v_code;
    END free_code;

    -- member 8 asks for these, signed by hand, for 2 months: request l, due d
    PROCEDURE ask (p_codes IN VARCHAR2) IS
    BEGIN
        DELETE FROM loan WHERE member_id = 8 AND status = 'Pending';
        stso_sign.sign_request(8, p_codes, mon, 'for practice', stso_sign.c_terms, '1', ink, NULL, l, d, err);
        IF err IS NOT NULL THEN fail('request refused: ' || err); END IF;
    END ask;

    -- a free instrument goes home with member 8: c, on request l
    PROCEDURE lend IS
    BEGIN
        SELECT MIN(teacher_id) INTO tea FROM teacher;
        SELECT full_name INTO who FROM teacher WHERE teacher_id = tea;
        c := free_code;
        ask(c);
        stso_todo.approve(l, tea);
        stso_todo.hand_over(l, c);
    END lend;

    -- a loan of member 8 that came back on this day, with its signed slip: l
    PROCEDURE old_loan (p_back IN DATE) IS
    BEGIN
        SELECT MIN(teacher_id) INTO tea FROM teacher;
        c := free_code;
        INSERT INTO loan (member_id, request_date, due_date)
        VALUES (8, p_back - 40, LAST_DAY(p_back)) RETURNING loan_id INTO l;
        INSERT INTO loan_item (loan_id, instrument_code) VALUES (l, c);
        INSERT INTO loan_agreement (loan_id, terms_version, signed_name, signed_at, signed_how, signature_path, due_date, fee_rm)
        VALUES (l, stso_sign.c_terms, 'Priya a/p Raj Kumar', p_back - 40, 'Drawn', ink, LAST_DAY(p_back), 10);
        INSERT INTO loan_agreement_parent (loan_id, full_name, relation, signed_at, signed_how, signature_path)
        VALUES (l, 'Raj Kumar a/l Suppiah', 'Father', p_back - 40, 'Drawn', ink);
        UPDATE loan SET status = 'Approved', teacher_id = tea, decision_date = p_back - 39 WHERE loan_id = l;
        UPDATE loan_item SET borrow_date = p_back - 38, borrow_sign = 'Priya a/p Raj Kumar' WHERE loan_id = l;
        UPDATE loan_item SET return_date = p_back, return_sign = 'Test' WHERE loan_id = l;
        UPDATE loan SET status = 'Closed' WHERE loan_id = l;
    END old_loan;

    -- a member signs in with a password of their own: tok
    PROCEDURE sign_in (p_member IN NUMBER, p_email IN VARCHAR2, p_temp_only IN BOOLEAN DEFAULT FALSE) IS
        v_temp VARCHAR2(9);
        v_exp  DATE;
        v_m    NUMBER;
        v_mc   VARCHAR2(1);
        v_ls   NUMBER;
        v_new  VARCHAR2(64);
    BEGIN
        DELETE FROM member_account WHERE member_id = p_member OR email = p_email;
        stso_auth.create_login(p_member, p_email, 'zt_test', v_temp, v_exp);
        stso_auth.login(p_email, v_temp, '0', st, tok, v_m, v_exp, v_mc, v_ls, err);
        IF st <> 200 THEN fail('sign-in failed: ' || st || ' ' || err); END IF;
        IF NOT p_temp_only THEN
            stso_auth.change_password(tok, v_temp, 'cello strings 9', st, v_new, v_m, v_exp, err);
            IF st <> 200 THEN fail('password change failed: ' || st || ' ' || err); END IF;
            tok := v_new;
        END IF;
    END sign_in;

    -- the JSON body that write_result sends for the last api_* call
    FUNCTION last_json RETURN CLOB IS
        v_json CLOB;
    BEGIN
        APEX_JSON.INITIALIZE_CLOB_OUTPUT;
        stso_sign.write_result;
        v_json := APEX_JSON.GET_CLOB_OUTPUT;
        APEX_JSON.FREE_OUTPUT;
        RETURN v_json;
    END last_json;
~';

    PROCEDURE expect_error (p_name IN VARCHAR2, p_code IN NUMBER, p_sql IN VARCHAR2) IS
    BEGIN
        SAVEPOINT before_test;
        EXECUTE IMMEDIATE p_sql;
        ROLLBACK TO before_test;
        g_fail := g_fail + 1;
        DBMS_OUTPUT.PUT_LINE('FAIL  ' || p_name || '  (Oracle accepted it)');
    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK TO before_test;
            IF SQLCODE = p_code THEN
                g_pass := g_pass + 1;
                DBMS_OUTPUT.PUT_LINE('PASS  ' || p_name || CHR(10) || '      ' || SQLERRM);
            ELSE
                g_fail := g_fail + 1;
                DBMS_OUTPUT.PUT_LINE('FAIL  ' || p_name || '  (expected ' || p_code
                                     || ', got ' || SQLERRM || ')');
            END IF;
    END expect_error;

    PROCEDURE expect_ok (p_name IN VARCHAR2, p_sql IN VARCHAR2) IS
    BEGIN
        SAVEPOINT before_test;
        EXECUTE IMMEDIATE p_sql;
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
    stso_auth.g_test_rounds := 200;   -- short password hashes keep the run short

    DBMS_OUTPUT.PUT_LINE('--- Signing for a loan (stso_sign) ---');

    expect_ok('S01 only a drawing counts as a signature',
        c_decl || q'~BEGIN
               IF stso_sign.drawing_ok(ink) <> 'Y' OR stso_sign.drawing_ok(RPAD('M1 1', 4000, 'L10 10')) <> 'Y' THEN
                   fail('a drawing was refused');
               END IF;
               IF stso_sign.drawing_ok(NULL) <> 'N' OR stso_sign.drawing_ok('M10 10') <> 'N'
                  OR stso_sign.drawing_ok('M1 1L2 2L3 3L4 4') <> 'N' THEN
                   fail('a dot or a slip of the finger was accepted');
               END IF;
               IF stso_sign.drawing_ok(ink || '"/><script>') <> 'N' OR stso_sign.drawing_ok(ink || ' ') <> 'N'
                  OR stso_sign.drawing_ok(ink || 'L1000 5') <> 'N' OR stso_sign.drawing_ok(ink || 'L-1 5') <> 'N'
                  OR stso_sign.drawing_ok(LOWER(ink)) <> 'N' OR stso_sign.drawing_ok('L1 1' || ink) <> 'N'
                  OR stso_sign.drawing_ok(RPAD('M1 1', 4006, 'L10 10')) <> 'N' THEN
                   fail('something that is not a drawing was accepted');
               END IF;
           END;~');

    expect_ok('S02 a signed request keeps the slip as the student saw it, also when a price or a condition changes later',
        c_decl || q'~BEGIN
               c  := free_code;
               c2 := free_code(c);
               ask(c || ',' || c2);
               UPDATE instrument SET price_rm = price_rm + 100, condition_grade = 'Fair' WHERE instrument_code = c;
               SELECT * INTO a FROM loan_agreement WHERE loan_id = l;
               IF a.terms_version <> stso_sign.c_terms OR a.signed_name <> 'Priya a/p Raj Kumar' OR a.signed_how <> 'Drawn'
                  OR a.signature_path <> ink OR ABS(a.signed_at - stso_auth.now_myt) > 2/1440 THEN
                   fail('wrong name, time or drawing');
               END IF;
               SELECT fee_rm INTO n FROM rental_rate WHERE rate_code = 'SHORT';
               IF d <> LAST_DAY(ADD_MONTHS(today, 2)) OR a.due_date <> d OR a.fee_rm <> n THEN
                   fail('wrong date or fee: ' || a.due_date || ' ' || a.fee_rm);
               END IF;
               SELECT COUNT(*), COUNT(CASE WHEN x.price_rm = p.price_rm - CASE p.instrument_code WHEN c THEN 100 ELSE 0 END THEN 1 END)
                 INTO n, n2
                 FROM loan_agreement_item x JOIN instrument p ON p.instrument_code = x.instrument_code
                WHERE x.loan_id = l;
               IF n <> 2 OR n2 <> 2 THEN fail('wrong instruments or prices: ' || n || ' ' || n2); END IF;
               SELECT COUNT(*) INTO n FROM loan_agreement_item WHERE loan_id = l AND condition_grade = 'Good';
               IF n <> 2 THEN fail('the condition of that day is lost'); END IF;
               SELECT COUNT(*) INTO n FROM loan WHERE loan_id = l AND member_id = 8 AND status = 'Pending';
               IF n <> 1 THEN fail('the request itself is missing'); END IF;
           END;~');

    expect_ok('S03 typing the full name counts too, in any case and with extra spaces',
        c_decl || q'~BEGIN
               DELETE FROM loan WHERE member_id = 8 AND status = 'Pending';
               stso_sign.sign_request(8, free_code, mon, NULL, stso_sign.c_terms, '1', NULL, '  PRIYA  a/p raj kumar ', l, d, err);
               IF err IS NOT NULL THEN fail(err); END IF;
               SELECT * INTO a FROM loan_agreement WHERE loan_id = l;
               IF a.signed_how <> 'Typed' OR a.signature_path IS NOT NULL OR a.signed_name <> 'Priya a/p Raj Kumar' THEN
                   fail('stored as ' || a.signed_how || ', ' || a.signed_name);
               END IF;
           END;~');

    expect_ok('S04 without the agreement, the tick or a signature nothing is sent',
        c_decl || q'~
               PROCEDURE no (p_terms VARCHAR2, p_agree VARCHAR2, p_drawn VARCHAR2, p_typed VARCHAR2, p_says VARCHAR2) IS
               BEGIN
                   stso_sign.sign_request(8, free_code, mon, NULL, p_terms, p_agree, p_drawn, p_typed, l, d, err);
                   IF err IS NULL OR err NOT LIKE p_says OR l IS NOT NULL THEN fail('expected ' || p_says || ' got ' || err); END IF;
                   SELECT COUNT(*) INTO n FROM loan WHERE member_id = 8 AND status = 'Pending';
                   IF n <> 0 THEN fail('a request was stored: ' || p_says); END IF;
               END no;
           BEGIN
               DELETE FROM loan WHERE member_id = 8 AND status = 'Pending';
               no(NULL,              '1',  ink,      NULL,          'This page is out of date%');
               no('2020-1',          '1',  ink,      NULL,          'This page is out of date%');
               no(stso_sign.c_terms, '0',  ink,      NULL,          'Tick the box%');
               no(stso_sign.c_terms, NULL, ink,      NULL,          'Tick the box%');
               no(stso_sign.c_terms, '1',  NULL,     NULL,          'Sign in the box first.');
               no(stso_sign.c_terms, '1',  'M10 10', NULL,          'That does not look like a signature%');
               no(stso_sign.c_terms, '1',  NULL,     'Lim Jia Hui', 'Type your full name%');
               no(stso_sign.c_terms, '1',  NULL,     '   ',         'Type your full name%');
           END;~');

    expect_ok('S05 a signature does not get around the borrowing rules, and is not kept without a request',
        c_decl || q'~BEGIN
               DELETE FROM loan WHERE member_id = 8 AND status = 'Pending';
               SELECT COUNT(*) INTO n FROM loan_agreement;
               stso_sign.sign_request(8, 'Violin-1,Violin-2,Violin-3', mon, NULL, stso_sign.c_terms, '1', ink, NULL, l, d, err);
               IF NVL(err, '-') <> 'One request covers at most 2 instruments.' OR l IS NOT NULL THEN fail('3 instruments: ' || err); END IF;
               stso_sign.sign_request(8, 'Kazoo-9', mon, NULL, stso_sign.c_terms, '1', ink, NULL, l, d, err);
               IF NVL(err, '-') <> 'Kazoo-9 is not in the instrument list.' THEN fail('unknown instrument: ' || err); END IF;
               stso_sign.sign_request(8, free_code, '2020-01', NULL, stso_sign.c_terms, '1', ink, NULL, l, d, err);
               IF NVL(err, '-') <> 'Choose a return month within the next 12 months.' THEN fail('past month: ' || err); END IF;
               stso_sign.sign_request(999999, free_code, mon, NULL, stso_sign.c_terms, '1', ink, NULL, l, d, err);
               IF NVL(err, '-') <> 'Please sign in again.' THEN fail('unknown member: ' || err); END IF;
               SELECT COUNT(*) INTO n2 FROM loan_agreement;
               IF n <> n2 THEN fail('a slip was kept without a request'); END IF;
           END;~');

    expect_ok('S06 withdrawing a request deletes its slip',
        c_decl || q'~BEGIN
               ask(free_code);
               stso_sign.sign_as_parent(l, stso_sign.c_terms, 'Raj Kumar a/l Suppiah', 'Father', ink, '1', err);
               IF err IS NOT NULL THEN fail(err); END IF;
               DELETE FROM loan WHERE loan_id = l;
               SELECT (SELECT COUNT(*) FROM loan_agreement WHERE loan_id = l)
                    + (SELECT COUNT(*) FROM loan_agreement_parent WHERE loan_id = l)
                    + (SELECT COUNT(*) FROM loan_agreement_item WHERE loan_id = l) INTO n FROM dual;
               IF n <> 0 THEN fail('the slip is still there'); END IF;
           END;~');

    expect_ok('S06b nobody came for one of two: the slip keeps both, and says which one was not collected',
        c_decl || q'~BEGIN
               SELECT MIN(teacher_id) INTO tea FROM teacher;
               c  := free_code;
               c2 := free_code(c);
               ask(c || ',' || c2);
               stso_todo.approve(l, tea);
               stso_todo.hand_over(l, c);
               stso_todo.not_collected(l, v);
               IF v <> c2 THEN fail('free again: ' || v); END IF;
               sign_in(8, 'zt.priya@moe-dl.edu.my');
               st := stso_sign.api_signature(tok, TO_CHAR(l));
               j := last_json;
               SELECT COUNT(*), SUM(CASE WHEN x.code = c2 AND x.gone = 1 THEN 1 WHEN x.code = c AND x.gone IS NULL THEN 10 END) INTO n, n2
                 FROM JSON_TABLE(j, '$.items[*]' COLUMNS (code VARCHAR2(20) PATH '$.instrument_code', gone NUMBER PATH '$.not_collected')) x;
               IF n <> 2 OR n2 <> 11 THEN fail(n || ' lines, ' || n2); END IF;
           END;~');

    expect_ok('S07 a signed slip cannot be changed or deleted, not even by hand',
        c_decl || q'~BEGIN
               ask(free_code);
               refused(-2290, 'INSERT INTO loan_agreement_parent (loan_id, full_name, relation, signed_at, signed_how) VALUES ('
                              || l || ', ''Raj Kumar'', ''Father'', DATE ''2026-12-24'', ''Drawn'')');   -- drawn, but no drawing
               stso_sign.sign_as_parent(l, stso_sign.c_terms, 'Raj Kumar a/l Suppiah', 'Father', ink, '1', err);
               IF err IS NOT NULL THEN fail(err); END IF;
               SELECT MIN(teacher_id) INTO tea FROM teacher;
               stso_sign.approve_signed(l, tea, ink2, NULL);
               FOR r IN (SELECT COLUMN_VALUE AS name FROM sys.odcivarchar2list('loan_agreement', 'loan_agreement_item',
                                                                               'loan_agreement_parent', 'loan_agreement_teacher')) LOOP
                   refused(-20403, 'DELETE FROM ' || r.name || ' WHERE loan_id = ' || l);
                   refused(-20403, 'UPDATE ' || r.name || ' SET loan_id = loan_id WHERE loan_id = ' || l);
               END LOOP;
               refused(-20403, 'UPDATE loan_agreement SET signature_path = NULL WHERE loan_id = ' || l);
           END;~');

    expect_ok('S08 signatures are kept for good: years later the slip is still complete',
        c_decl || q'~BEGIN
               old_loan(today - 1500);
               sign_in(8, 'zt.priya@moe-dl.edu.my');
               st := stso_sign.api_signature(tok, TO_CHAR(l));
               IF st <> 200 THEN fail('the slip: ' || st); END IF;
               j := last_json;
               SELECT JSON_VALUE(j, '$.status') || ', ' || JSON_VALUE(j, '$.signature' RETURNING VARCHAR2(4000)) || ', '
                      || JSON_VALUE(j, '$.parent_signature' RETURNING VARCHAR2(4000)) INTO v FROM dual;
               IF NVL(v, '-') <> 'Closed, ' || ink || ', ' || ink THEN fail('after four years: ' || v); END IF;
           END;~');

    expect_ok('S09 students see their own slip, and nobody else''s',
        c_decl || q'~BEGIN
               c := free_code;
               ask(c);
               sign_in(8, 'zt.priya@moe-dl.edu.my');
               st := stso_sign.api_signature(tok, TO_CHAR(l));
               IF st <> 200 THEN fail('own slip: ' || st); END IF;
               j := last_json;
               SELECT JSON_VALUE(j, '$.signature' RETURNING VARCHAR2(4000)) INTO v FROM dual;
               IF NVL(v, '-') <> ink THEN fail('drawing: ' || v); END IF;
               SELECT JSON_VALUE(j, '$.items[0].instrument_code') || ' ' || JSON_VALUE(j, '$.how') || ' ' || JSON_VALUE(j, '$.ok')
                      || ' ' || JSON_VALUE(j, '$.due_date') INTO v FROM dual;
               IF NVL(v, '-') <> c || ' Drawn true ' || TO_CHAR(d, 'YYYY-MM-DD') THEN fail('slip: ' || v); END IF;
               SELECT JSON_VALUE(j, '$.terms.en' RETURNING VARCHAR2(4000)) INTO v FROM dual;
               IF NVL(v, '-') NOT LIKE '%The borrower MUST pay the cost of repair%' THEN fail('agreement: ' || v); END IF;
               SELECT JSON_VALUE(j, '$.name') || ', ' || JSON_VALUE(j, '$.class_name') || ', ' || JSON_VALUE(j, '$.status') || ', ' || JSON_VALUE(j, '$.changed')
                      || ', ' || JSON_VALUE(j, '$.items[0].condition') || ', ' || JSON_VALUE(j, '$.request_date') INTO v FROM dual;
               IF v <> 'Priya a/p Raj Kumar, 4 Amanah, Pending, false, Good, ' || TO_CHAR(today, 'YYYY-MM-DD') THEN fail('the rest of the slip: ' || v); END IF;
               SELECT JSON_VALUE(j, '$.adult') || JSON_VALUE(j, '$.parent_name') || JSON_VALUE(j, '$.parent_signed_at') INTO v FROM dual;
               IF NVL(v, '-') <> 'false' THEN fail('nobody has signed as the parent yet: ' || v); END IF;
               stso_sign.sign_as_parent(l, stso_sign.c_terms, 'Raj Kumar a/l Suppiah', 'Father', ink, '1', err);
               st := stso_sign.api_signature(tok, TO_CHAR(l));
               j := last_json;
               SELECT JSON_VALUE(j, '$.parent_name') || ', ' || JSON_VALUE(j, '$.parent_relation') || ', ' || JSON_VALUE(j, '$.parent_how') || ', '
                      || SUBSTR(JSON_VALUE(j, '$.parent_signed_at'), 1, 10) || ', ' || JSON_VALUE(j, '$.parent_signature' RETURNING VARCHAR2(4000)) INTO v FROM dual;
               IF NVL(v, '-') <> 'Raj Kumar a/l Suppiah, Father, Drawn, ' || TO_CHAR(today, 'YYYY-MM-DD') || ', ' || ink THEN fail('the parent on the slip: ' || v); END IF;

               sign_in(4, 'zt.haziq@moe-dl.edu.my');
               st := stso_sign.api_signature(tok, TO_CHAR(l));
               j := last_json;
               IF st <> 404 OR INSTR(j, 'Priya') > 0 OR INSTR(j, ink) > 0 THEN fail('another student got ' || st); END IF;
               IF stso_sign.api_parent(tok, TO_CHAR(l), stso_sign.c_terms, 'Raj Kumar', 'Father', ink, '1') <> 404 THEN fail('another student can sign as the parent'); END IF;
               IF stso_sign.api_signature(tok, 'x'' OR 1=1 --') <> 404 OR stso_sign.api_signature(tok, NULL) <> 404 THEN
                   fail('a made-up number');
               END IF;
           END;~');

    expect_ok('S10 signed out answers 401; on the temporary password 403',
        c_decl || q'~BEGIN
               ask(free_code);
               IF stso_sign.api_signature(RPAD('A', 64, 'B'), TO_CHAR(l)) <> 401
                  OR stso_sign.api_parent(RPAD('A', 64, 'B'), TO_CHAR(l), stso_sign.c_terms, 'Raj Kumar', 'Father', ink, '1') <> 401
                  OR stso_sign.api_request(NULL, free_code, mon, NULL, stso_sign.c_terms, '1', ink, NULL) <> 401 THEN
                   fail('a made-up token was accepted');
               END IF;
               sign_in(8, 'zt.priya@moe-dl.edu.my', TRUE);
               IF stso_sign.api_signature(tok, TO_CHAR(l)) <> 403
                  OR stso_sign.api_parent(tok, TO_CHAR(l), stso_sign.c_terms, 'Raj Kumar', 'Father', ink, '1') <> 403
                  OR stso_sign.api_request(tok, free_code, mon, NULL, stso_sign.c_terms, '1', ink, NULL) <> 403 THEN
                   fail('the temporary password is enough');
               END IF;
               j := last_json;
               SELECT JSON_VALUE(j, '$.must_change') INTO v FROM dual;
               IF NVL(v, '-') <> 'true' THEN fail('must_change is missing'); END IF;
           END;~');

    expect_ok('S11 the agreement is here in English and in Malay, with the same clauses',
        c_decl || q'~BEGIN
               SELECT REGEXP_COUNT(text_en, CHR(10)), REGEXP_COUNT(text_ms, CHR(10)) INTO n, n2
                 FROM loan_terms WHERE terms_version = stso_sign.c_terms;
               IF n < 5 OR n2 <> n THEN fail('clauses: ' || n || ' and ' || n2); END IF;
               -- after the introduction every line is "Heading: text"
               SELECT REGEXP_COUNT(text_en, CHR(10) || '[^:' || CHR(10) || ']{3,40}: '),
                      REGEXP_COUNT(text_ms, CHR(10) || '[^:' || CHR(10) || ']{3,40}: ') INTO k, k2
                 FROM loan_terms WHERE terms_version = stso_sign.c_terms;
               IF k <> n OR k2 <> n THEN fail('headings: ' || k || ' and ' || k2 || ' of ' || n); END IF;
           END;~');

    expect_ok('S12 a parent or guardian signs on the same screen, drawn or typed; a student of 18 says so instead',
        c_decl || q'~BEGIN
               DELETE FROM loan WHERE member_id = 8 AND status = 'Pending';
               stso_sign.sign_request(8, free_code, mon, NULL, stso_sign.c_terms, '1', ink, NULL, l, d, err,
                                      'now', '  Raj  Kumar a/l Suppiah ', 'Father', ink, '1');
               IF err IS NOT NULL THEN fail(err); END IF;
               SELECT * INTO g FROM loan_agreement_parent WHERE loan_id = l;
               IF g.full_name <> 'Raj Kumar a/l Suppiah' OR g.relation <> 'Father' OR g.signed_how <> 'Drawn' OR g.signature_path <> ink
                  OR ABS(g.signed_at - stso_auth.now_myt) > 2/1440 THEN
                   fail('kept as ' || g.full_name || ', ' || g.relation || ', ' || g.signed_how);
               END IF;

               DELETE FROM loan WHERE loan_id = l;
               stso_sign.sign_request(8, free_code, mon, NULL, stso_sign.c_terms, '1', ink, NULL, l, d, err,
                                      'now', 'Meena a/p Gopal', 'Guardian', NULL, '1');
               IF err IS NOT NULL THEN fail(err); END IF;
               SELECT * INTO g FROM loan_agreement_parent WHERE loan_id = l;
               IF g.signed_how <> 'Typed' OR g.signature_path IS NOT NULL THEN fail('typed, kept as ' || g.signed_how); END IF;

               DELETE FROM loan WHERE loan_id = l;
               stso_sign.sign_request(8, free_code, mon, NULL, stso_sign.c_terms, '1', ink, NULL, l, d, err, 'adult');
               IF err IS NOT NULL THEN fail(err); END IF;
               SELECT * INTO a FROM loan_agreement WHERE loan_id = l;
               SELECT COUNT(*) INTO n FROM loan_agreement_parent WHERE loan_id = l;
               IF a.adult <> 'Y' OR n <> 0 THEN fail('18 or older, kept as ' || a.adult || ' with ' || n || ' parents'); END IF;
           END;~');

    expect_ok('S13 when something is wrong with the part of the parent, nothing is sent',
        c_decl || q'~
               PROCEDURE no (p_choice VARCHAR2, p_name VARCHAR2, p_relation VARCHAR2, p_drawn VARCHAR2, p_agree VARCHAR2, p_says VARCHAR2) IS
               BEGIN
                   stso_sign.sign_request(8, free_code, mon, NULL, stso_sign.c_terms, '1', ink, NULL, l, d, err,
                                          p_choice, p_name, p_relation, p_drawn, p_agree);
                   IF err IS NULL OR err NOT LIKE p_says OR l IS NOT NULL THEN fail('expected ' || p_says || ' got ' || err); END IF;
                   SELECT COUNT(*) INTO n FROM loan WHERE member_id = 8 AND status = 'Pending';
                   IF n <> 0 THEN fail('a request was stored: ' || p_says); END IF;
               END no;
           BEGIN
               DELETE FROM loan WHERE member_id = 8 AND status = 'Pending';
               no('now', NULL,                     'Father', ink,      '1',  'Type the full name%');
               no('now', ' R ',                    'Father', ink,      '1',  'Type the full name%');
               no('now', '012-345 6789',           'Father', ink,      '1',  'Type the full name%');
               no('now', RPAD('Raj', 81, 'j'),     'Father', ink,      '1',  'Type the full name%');
               no('now', '<b>Raj Kumar</b>',       'Father', ink,      '1',  'Type the full name%');
               no('now', 'priya  A/P RAJ kumar',   'Mother', ink,      '1',  '%not your own.');
               no('now', 'Raj Kumar a/l Suppiah',  'Friend', ink,      '1',  'Choose mother, father or guardian.');
               no('now', 'Raj Kumar a/l Suppiah',  NULL,     ink,      '1',  'Choose mother, father or guardian.');
               no('now', 'Raj Kumar a/l Suppiah',  'Father', 'M10 10', '1',  'That does not look like a signature%');
               no('now', 'Raj Kumar a/l Suppiah',  'Father', ink,      NULL, 'The parent or guardian has to tick%');
               no('soon', NULL, NULL, NULL, NULL, 'Choose if a parent or guardian signs%');
           END;~');

    expect_ok('S14 a parent signs later: under the same words, once, and only while the request is open',
        c_decl || q'~
               PROCEDURE no (p_terms VARCHAR2, p_name VARCHAR2, p_says VARCHAR2) IS
               BEGIN
                   stso_sign.sign_as_parent(l, p_terms, p_name, 'Father', ink, '1', err);
                   IF err IS NULL OR err NOT LIKE p_says THEN fail('expected ' || p_says || ' got ' || err); END IF;
               END no;
           BEGIN
               ask(free_code);
               no('2020-1', 'Raj Kumar a/l Suppiah', 'This page is out of date%');
               no(NULL, 'Raj Kumar a/l Suppiah', 'This page is out of date%');
               no(stso_sign.c_terms, 'Priya a/p Raj Kumar', '%not your own.');
               SELECT COUNT(*) INTO n FROM loan_agreement_parent WHERE loan_id = l;
               IF n <> 0 THEN fail('something was kept'); END IF;
               stso_sign.sign_as_parent(l, stso_sign.c_terms, 'Raj Kumar a/l Suppiah', 'Father', NULL, '1', err);
               IF err IS NOT NULL THEN fail(err); END IF;
               no(stso_sign.c_terms, 'Somebody Else', 'A parent or guardian has already signed%');

               ask(free_code);
               SELECT MIN(teacher_id) INTO tea FROM teacher;
               UPDATE loan SET status = 'Rejected', teacher_id = tea, decision_date = today WHERE loan_id = l;
               no(stso_sign.c_terms, 'Raj Kumar a/l Suppiah', 'This request is over%');

               INSERT INTO loan (member_id, request_date, due_date) VALUES (8, today, LAST_DAY(ADD_MONTHS(today, 2))) RETURNING loan_id INTO l;
               no(stso_sign.c_terms, 'Raj Kumar a/l Suppiah', 'This request was not signed on the website%');
               l := 999999;
               no(stso_sign.c_terms, 'Raj Kumar a/l Suppiah', 'This request was not signed on the website%');
           END;~');

    expect_ok('S15 a teacher signs when approving: drawn or typed, once, and never without the approval',
        c_decl || q'~
               PROCEDURE no (p_code NUMBER, p_teacher NUMBER, p_drawn VARCHAR2, p_typed VARCHAR2) IS
               BEGIN
                   refused(p_code, 'stso_sign.approve_signed(' || l || ', ' || NVL(TO_CHAR(p_teacher), 'NULL') || ', '''
                                   || p_drawn || ''', ''' || p_typed || ''')');
                   SELECT COUNT(*) INTO n  FROM loan WHERE loan_id = l AND status = 'Pending';
                   SELECT COUNT(*) INTO n2 FROM loan_agreement_teacher WHERE loan_id = l;
                   IF n <> 1 OR n2 <> 0 THEN fail('something was kept'); END IF;
               END no;
           BEGIN
               SELECT MIN(teacher_id) INTO tea FROM teacher;
               SELECT full_name INTO who FROM teacher WHERE teacher_id = tea;
               ask(free_code);
               no(-20404, tea,    NULL,     NULL);
               no(-20404, tea,    'M10 10', NULL);
               no(-20404, tea,    NULL,     'Somebody Else');
               no(-20101, NULL,   ink2,     NULL);
               no(-20101, 999999, ink2,     NULL);
               stso_sign.approve_signed(l, tea, ink2, NULL);
               SELECT * INTO t FROM loan_agreement_teacher WHERE loan_id = l;
               IF t.teacher_id <> tea OR t.full_name <> who OR t.signed_how <> 'Drawn' OR t.signature_path <> ink2
                  OR ABS(t.signed_at - stso_auth.now_myt) > 2/1440 THEN
                   fail('kept as ' || t.full_name || ', ' || t.signed_how);
               END IF;
               SELECT COUNT(*) INTO n FROM loan WHERE loan_id = l AND status = 'Approved' AND teacher_id = tea AND decision_date = today;
               IF n <> 1 THEN fail('it is not approved'); END IF;
               refused(-20102, 'stso_sign.approve_signed(' || l || ', ' || tea || ', ''' || ink2 || ''', NULL)');

               ask(free_code);
               stso_sign.approve_signed(l, tea, NULL, '  ' || LOWER(who) || ' ');
               SELECT * INTO t FROM loan_agreement_teacher WHERE loan_id = l;
               IF t.signed_how <> 'Typed' OR t.signature_path IS NOT NULL OR t.full_name <> who THEN fail('typed, kept as ' || t.signed_how); END IF;
           END;~');

    expect_ok('S16 the slip says which teacher signed and when, but a student never gets that drawing',
        c_decl || q'~BEGIN
               SELECT MIN(teacher_id) INTO tea FROM teacher;
               SELECT full_name INTO who FROM teacher WHERE teacher_id = tea;
               ask(free_code);
               sign_in(8, 'zt.priya@moe-dl.edu.my');
               st := stso_sign.api_signature(tok, TO_CHAR(l));
               j := last_json;
               SELECT JSON_VALUE(j, '$.teacher_name') || JSON_VALUE(j, '$.teacher_signed_at') INTO v FROM dual;
               IF v IS NOT NULL THEN fail('nobody has approved it yet: ' || v); END IF;
               stso_sign.approve_signed(l, tea, ink2, NULL);
               st := stso_sign.api_signature(tok, TO_CHAR(l));
               j := last_json;
               SELECT JSON_VALUE(j, '$.teacher_name') || ', ' || JSON_VALUE(j, '$.teacher_how') || ', ' || SUBSTR(JSON_VALUE(j, '$.teacher_signed_at'), 1, 10) INTO v FROM dual;
               IF st <> 200 OR NVL(v, '-') <> who || ', Drawn, ' || TO_CHAR(today, 'YYYY-MM-DD') THEN fail('the teacher on the slip: ' || v); END IF;
               IF INSTR(j, ink2) > 0 THEN fail('the student got the drawing of the teacher'); END IF;

               -- a request on paper: the student did not sign on the website, the teacher does
               c := free_code;
               INSERT INTO loan (member_id, request_date, due_date) VALUES (8, today, LAST_DAY(ADD_MONTHS(today, 2))) RETURNING loan_id INTO l;
               INSERT INTO loan_item (loan_id, instrument_code) VALUES (l, c);
               stso_sign.approve_signed(l, tea, NULL, who);
               st := stso_sign.api_signature(tok, TO_CHAR(l));
               j := last_json;
               SELECT JSON_VALUE(j, '$.signed_at') || JSON_VALUE(j, '$.teacher_name') INTO v FROM dual;
               IF st <> 200 OR NVL(v, '-') <> who THEN fail('a request on paper: ' || st || ' ' || v); END IF;
           END;~');

    DBMS_OUTPUT.PUT_LINE(CHR(10) || '--- Damage and repairs (stso_store, trg_damage_log) ---');

    expect_ok('D01 every damaged instrument has one open report, and nothing else has one',
        c_decl || q'~BEGIN
               SELECT COUNT(*) INTO n FROM instrument x
                WHERE (x.condition_grade = 'Damaged' AND 1 <> (SELECT COUNT(*) FROM damage_report q
                                                                WHERE q.instrument_code = x.instrument_code AND q.closed_on IS NULL))
                   OR (x.condition_grade <> 'Damaged' AND EXISTS (SELECT 1 FROM damage_report q
                                                                   WHERE q.instrument_code = x.instrument_code AND q.closed_on IS NULL));
               IF n <> 0 THEN fail(n || ' instruments do not match their reports'); END IF;
           END;~');

    expect_ok('D02 a teacher reports damage: what, when, who, and who had it last; students do not see the words',
        c_decl || q'~BEGIN
               lend;
               stso_todo.mark_returned(l, c, tea, NULL, NULL);
               UPDATE instrument SET remark = 'Blue case' WHERE instrument_code = c;
               stso_store.report_damage(' ' || LOWER(c) || ' ', '  Crack near the bridge ', 'Tan Mei Ling');
               SELECT * INTO r FROM damage_report WHERE instrument_code = c AND closed_on IS NULL;
               IF r.what <> 'Crack near the bridge' OR r.reported_by <> 'Tan Mei Ling' OR r.reported_on <> today OR NVL(r.loan_id, 0) <> l THEN
                   fail('report: ' || r.what || ', ' || r.reported_by || ', loan ' || r.loan_id);
               END IF;
               SELECT * INTO i FROM instrument WHERE instrument_code = c;
               IF i.condition_grade <> 'Damaged' OR i.remark <> 'Blue case' THEN fail('instrument: ' || i.condition_grade || ', ' || i.remark); END IF;
               DELETE FROM loan WHERE member_id = 8 AND status = 'Pending';
               stso_sign.sign_request(8, c, mon, NULL, stso_sign.c_terms, '1', ink, NULL, l, d, err);
               IF NVL(err, '-') <> c || ' is damaged and cannot be lent.' THEN fail('it can still be borrowed: ' || err); END IF;
           END;~');

    expect_ok('D03 reports that make no sense are refused',
        c_decl || q'~BEGIN
               c := free_code;
               refused(-20502, 'stso_store.report_damage(''' || c || ''', ''  '', ''T'')');
               refused(-20501, 'stso_store.report_damage(''Kazoo-9'', ''dent'', ''T'')');
               stso_store.report_damage(c, 'dent', 'T');
               refused(-20503, 'stso_store.report_damage(''' || c || ''', ''dent'', ''T'')');
               UPDATE instrument SET condition_grade = 'Written Off' WHERE instrument_code = c;
               refused(-20503, 'stso_store.report_damage(''' || c || ''', ''dent'', ''T'')');
               lend;
               refused(-20504, 'stso_store.report_damage(''' || c || ''', ''dent'', ''T'')');
           END;~');

    expect_ok('D04 taking one back as Damaged on the To do list opens the report by itself',
        c_decl || q'~BEGIN
               lend;
               stso_todo.mark_returned(l, c, tea, 'Damaged', 'One string missing');
               SELECT * INTO r FROM damage_report WHERE instrument_code = c AND closed_on IS NULL;
               IF r.what <> 'One string missing' OR r.loan_id <> l OR r.reported_by <> who OR r.reported_on <> today THEN
                   fail('report: ' || r.what || ', loan ' || r.loan_id || ', ' || r.reported_by);
               END IF;
           END;~');

    expect_ok('D05 a repair closes the report with its cost, and clears the note about the damage',
        c_decl || q'~BEGIN
               lend;
               stso_todo.mark_returned(l, c, tea, 'Damaged', 'One string missing');
               stso_store.mark_repaired(c, 'Fair', ' New A string ', 45.505, 'Wong Kah Hoe');
               SELECT * INTO r FROM damage_report WHERE instrument_code = c;
               IF r.closed_on <> today OR r.closed_by <> 'Wong Kah Hoe' OR r.outcome <> 'Repaired' OR r.cost_rm <> 45.51
                  OR r.repair_note <> 'New A string' THEN
                   fail('report: ' || r.outcome || ', ' || r.cost_rm || ', ' || r.repair_note || ', ' || r.closed_by);
               END IF;
               SELECT * INTO i FROM instrument WHERE instrument_code = c;
               IF i.condition_grade <> 'Fair' OR i.remark IS NOT NULL THEN fail('instrument: ' || i.condition_grade || ', ' || i.remark); END IF;
               IF stso_store.state_of(c) <> 'free' THEN fail('it cannot be lent'); END IF;
           END;~');

    expect_ok('D06 a repair keeps a remark that is not about the damage',
        c_decl || q'~BEGIN
               c := free_code;
               UPDATE instrument SET remark = 'Blue case' WHERE instrument_code = c;
               stso_store.report_damage(c, 'dent', 'T');
               stso_store.mark_repaired(c, 'Good', NULL, NULL, 'T');
               SELECT remark INTO v FROM instrument WHERE instrument_code = c;
               IF NVL(v, '-') <> 'Blue case' THEN fail('remark: ' || v); END IF;
           END;~');

    expect_ok('D07 repairs that make no sense are refused',
        c_decl || q'~BEGIN
               c := free_code;
               refused(-20505, 'stso_store.mark_repaired(''' || c || ''', ''Good'', NULL, NULL, ''T'')');
               stso_store.report_damage(c, 'dent', 'T');
               refused(-20506, 'stso_store.mark_repaired(''' || c || ''', ''Damaged'', NULL, NULL, ''T'')');
               refused(-20506, 'stso_store.mark_repaired(''' || c || ''', NULL, NULL, NULL, ''T'')');
               refused(-20507, 'stso_store.mark_repaired(''' || c || ''', ''Good'', NULL, -1, ''T'')');
               refused(-20507, 'stso_store.mark_repaired(''' || c || ''', ''Good'', NULL, 100000, ''T'')');
           END;~');

    expect_ok('D08 a change on the Instruments page is logged too: damaged, repaired, written off',
        c_decl || q'~BEGIN
               c := free_code;
               UPDATE instrument SET condition_grade = 'Damaged', remark = 'Dent in the bell' WHERE instrument_code = c;
               SELECT * INTO r FROM damage_report WHERE instrument_code = c AND closed_on IS NULL;
               IF r.what <> 'Dent in the bell' OR r.reported_by IS NULL OR r.loan_id IS NOT NULL THEN fail('opened: ' || r.what); END IF;
               UPDATE instrument SET condition_grade = 'Good', remark = NULL WHERE instrument_code = c;
               SELECT * INTO r FROM damage_report WHERE instrument_code = c;
               IF r.closed_on <> today OR r.outcome <> 'Repaired' THEN fail('closed: ' || r.outcome); END IF;
               UPDATE instrument SET condition_grade = 'Damaged' WHERE instrument_code = c;
               SELECT * INTO r FROM damage_report WHERE instrument_code = c AND closed_on IS NULL;
               IF r.what <> 'No note was written.' THEN fail('without a note: ' || r.what); END IF;
               UPDATE instrument SET condition_grade = 'Written Off' WHERE instrument_code = c;
               SELECT COUNT(*), COUNT(CASE outcome WHEN 'Written off' THEN 1 END) INTO n, n2 FROM damage_report WHERE instrument_code = c;
               IF n <> 2 OR n2 <> 1 THEN fail('written off: ' || n || ' reports, ' || n2); END IF;
           END;~');

    expect_error('D09 one instrument cannot have two open reports', -1,
        c_decl || q'~BEGIN
               c := free_code;
               stso_store.report_damage(c, 'dent', 'T');
               INSERT INTO damage_report (instrument_code, what, reported_on, reported_by) VALUES (c, 'again', today, 'T');
           END;~');

    expect_ok('D10 the scanner knows where an instrument is, from free to written off',
        c_decl || q'~
               PROCEDURE is_now (p_state VARCHAR2) IS
               BEGIN
                   IF stso_store.state_of(c) <> p_state THEN fail('expected ' || p_state || ', got ' || stso_store.state_of(c)); END IF;
               END is_now;
           BEGIN
               SELECT MIN(teacher_id) INTO tea FROM teacher;
               c := free_code;
               is_now('free');
               ask(c);
               is_now('waiting');
               stso_todo.approve(l, tea);
               is_now('collect');
               stso_todo.hand_over(l, c);
               is_now('out');
               UPDATE loan SET request_date = today - 60, decision_date = today - 50, due_date = LAST_DAY(ADD_MONTHS(today, -1)) WHERE loan_id = l;
               is_now('late');
               stso_todo.mark_returned(l, c, tea, 'Damaged', NULL);
               is_now('damaged');
               UPDATE instrument SET condition_grade = 'Written Off' WHERE instrument_code = c;
               is_now('gone');
           END;~');

    DBMS_OUTPUT.PUT_LINE(CHR(10) || '--- Stock checks (stso_store) ---');

    expect_ok('K01 a stock check lists everything that is not written off, and where it should be; a second teacher joins it',
        c_decl || q'~BEGIN
               DELETE FROM stock_check WHERE finished_at IS NULL;
               lend;
               ask(free_code);                      -- approved, but still on the shelf
               stso_todo.approve(l, tea);
               SELECT instrument_code INTO c2 FROM loan_item WHERE loan_id = l;
               stso_store.start_check('Tan Mei Ling', k);
               SELECT COUNT(*) INTO n  FROM stock_check_item WHERE check_id = k;
               SELECT COUNT(*) INTO n2 FROM instrument WHERE condition_grade <> 'Written Off';
               IF n <> n2 THEN fail(n || ' listed, ' || n2 || ' instruments'); END IF;
               SELECT COUNT(*) INTO n  FROM stock_check_item WHERE check_id = k AND expected = 'Loan';
               SELECT COUNT(*) INTO n2 FROM v_open_items WHERE borrow_date IS NOT NULL;
               IF n <> n2 THEN fail(n || ' expected out, ' || n2 || ' are out'); END IF;
               SELECT * INTO s FROM stock_check_item WHERE check_id = k AND instrument_code = c;
               IF s.expected <> 'Loan' OR s.seen_at IS NOT NULL THEN fail(c || ' is with a student'); END IF;
               SELECT * INTO s FROM stock_check_item WHERE check_id = k AND instrument_code = c2;
               IF s.expected <> 'Store' THEN fail(c2 || ' is not collected yet'); END IF;
               stso_store.start_check('Wong Kah Hoe', k2);
               IF k2 <> k THEN fail('a second check was started'); END IF;
           END;~');

    expect_ok('K02 ticks: several at once, in any case, only once, and a wrong one can be taken off',
        c_decl || q'~BEGIN
               DELETE FROM stock_check WHERE finished_at IS NULL;
               stso_store.start_check('T', k);
               c  := free_code;
               c2 := free_code(c);
               stso_store.tick(k, LOWER(c) || ', ' || c2 || ',Kazoo-9');
               SELECT COUNT(*) INTO n FROM stock_check_item WHERE check_id = k AND seen_at IS NOT NULL;
               IF n <> 2 THEN fail(n || ' ticked instead of 2'); END IF;
               UPDATE stock_check_item SET seen_at = today - 1 WHERE check_id = k AND instrument_code = c;
               stso_store.tick(k, c);
               SELECT * INTO s FROM stock_check_item WHERE check_id = k AND instrument_code = c;
               IF s.seen_at <> today - 1 THEN fail('the first time was overwritten'); END IF;
               stso_store.tick(k, c, 'N');
               SELECT * INTO s FROM stock_check_item WHERE check_id = k AND instrument_code = c;
               IF s.seen_at IS NOT NULL THEN fail('the tick is still there'); END IF;
           END;~');

    expect_ok('K03 an instrument that was added during the count can be ticked too',
        c_decl || q'~BEGIN
               DELETE FROM stock_check WHERE finished_at IS NULL;
               stso_store.start_check('T', k);
               INSERT INTO instrument (instrument_code, section_id, brand, price_rm) SELECT 'ZT-1', MIN(section_id), 'Test', 100 FROM section;
               stso_store.tick(k, 'zt-1');
               SELECT * INTO s FROM stock_check_item WHERE check_id = k AND instrument_code = 'ZT-1';
               IF s.expected <> 'Store' OR s.seen_at IS NULL THEN fail('not ticked'); END IF;
               DELETE FROM instrument WHERE instrument_code = 'ZT-1';
               SELECT COUNT(*) INTO n FROM stock_check_item WHERE instrument_code = 'ZT-1';
               IF n <> 0 THEN fail('the count kept a deleted instrument'); END IF;
           END;~');

    expect_ok('K04 the list follows what goes out, comes back, breaks or is written off while they count',
        c_decl || q'~BEGIN
               DELETE FROM stock_check WHERE finished_at IS NULL;
               lend;
               c2 := c;                             -- out before the count, comes back during it
               l2 := l;
               stso_store.start_check('T', k);
               c := free_code;                      -- counted, then goes home with a student
               stso_store.tick(k, c);
               ask(c);
               stso_todo.approve(l, tea);
               stso_todo.hand_over(l, c);
               stso_todo.mark_returned(l2, c2, tea, 'Damaged', 'dent');
               c3 := free_code;                     -- written off, so it is not looked for
               UPDATE instrument SET condition_grade = 'Written Off' WHERE instrument_code = c3;
               stso_store.catch_up(k);
               SELECT * INTO s FROM stock_check_item WHERE check_id = k AND instrument_code = c2;
               IF s.expected <> 'Store' OR s.seen_at IS NULL OR s.condition_grade <> 'Damaged' THEN fail('the one that came back: ' || s.expected || ', ' || s.condition_grade); END IF;
               SELECT * INTO s FROM stock_check_item WHERE check_id = k AND instrument_code = c;
               IF s.expected <> 'Loan' OR s.seen_at IS NOT NULL THEN fail('the one that went out: ' || s.expected); END IF;
               SELECT COUNT(*) INTO n FROM stock_check_item WHERE check_id = k AND instrument_code = c3;
               IF n <> 0 THEN fail('the one that was written off is still listed'); END IF;
           END;~');

    expect_ok('K05 a finished count stays as it was; only then a new one can start',
        c_decl || q'~BEGIN
               DELETE FROM stock_check WHERE finished_at IS NULL;
               stso_store.start_check('Tan Mei Ling', k);
               c := free_code;
               stso_store.tick(k, c);
               stso_store.finish_check(k, 'Wong Kah Hoe');
               SELECT COUNT(*) INTO n FROM stock_check
                WHERE check_id = k AND started_by = 'Tan Mei Ling' AND finished_by = 'Wong Kah Hoe' AND finished_at >= started_at;
               IF n <> 1 THEN fail('not finished'); END IF;
               refused(-20509, 'stso_store.tick(' || k || ', ''' || c || ''', ''N'')');
               refused(-20509, 'stso_store.finish_check(' || k || ', ''T'')');
               refused(-20509, 'stso_store.cancel_check(' || k || ')');
               UPDATE instrument SET condition_grade = 'Damaged' WHERE instrument_code = c;
               stso_store.start_check('T', k2);
               IF k2 = k THEN fail('the finished count was opened again'); END IF;
               SELECT * INTO s FROM stock_check_item WHERE check_id = k AND instrument_code = c;
               IF s.condition_grade <> 'Good' OR s.seen_at IS NULL THEN fail('the finished count changed'); END IF;
           END;~');

    expect_ok('K06 cancelling a count leaves nothing behind',
        c_decl || q'~BEGIN
               DELETE FROM stock_check WHERE finished_at IS NULL;
               stso_store.start_check('T', k);
               stso_store.cancel_check(k);
               SELECT (SELECT COUNT(*) FROM stock_check WHERE check_id = k)
                    + (SELECT COUNT(*) FROM stock_check_item WHERE check_id = k) INTO n FROM dual;
               IF n <> 0 THEN fail('something is left'); END IF;
           END;~');

    expect_error('K07 the table itself refuses a second open count', -1,
        c_decl || q'~BEGIN
               DELETE FROM stock_check WHERE finished_at IS NULL;
               stso_store.start_check('T', k);
               INSERT INTO stock_check (started_at, started_by) VALUES (today, 'T');
           END;~');

    stso_auth.g_test_rounds := NULL;
    DBMS_OUTPUT.PUT_LINE(CHR(10) || 'Result: ' || g_pass || ' passed, ' || g_fail || ' failed');
EXCEPTION
    WHEN OTHERS THEN
        stso_auth.g_test_rounds := NULL;
        RAISE;
END;
/
