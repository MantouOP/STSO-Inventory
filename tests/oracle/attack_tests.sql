-- =====================================================================
-- Plays the attacker: somebody with a teacher's password, a student who wants to see
-- what belongs to another one, somebody who guesses, and text that tries to become a
-- command in every field of every form and every button.
--
-- Run by tests/oracle/run.sh as the last test, on the throw-away database, after 22 and
-- 24_close_old_routes.sql. Never run this on oracleapex.com: it locks accounts.
-- What has to hold is in docs/TEACHER_SIGN_IN.md and docs/LOGIN_API.md.
-- =====================================================================
SET SERVEROUTPUT ON SIZE UNLIMITED FORMAT WRAPPED

CREATE OR REPLACE PACKAGE att AS
    mei     CONSTANT VARCHAR2(40) := 'TAN.MEILING@STSO.EXAMPLE.COM';
    priya   CONSTANT VARCHAR2(40) := 'zt.priya@moe-dl.edu.my';       -- member 8, from ajax_tests.sql
    pass_   CONSTANT VARCHAR2(40) := 'cello strings 9';
    evil    sys.odcivarchar2list;       -- what somebody types who wants to break in
    secrets sys.odcivarchar2list := sys.odcivarchar2list();   -- must not be in any table as they are
    PROCEDURE secret (p IN VARCHAR2);
    -- Signs the teacher in for real, with a start code and a page of codes
    PROCEDURE teacher (p_session IN VARCHAR2);
    -- A new token of this student, whatever happened before
    FUNCTION  token (p_member IN NUMBER, p_email IN VARCHAR2, p_password IN VARCHAR2) RETURN VARCHAR2;
    -- Errors that mean that text was read as SQL or PL/SQL. They are counted, then forgotten.
    FUNCTION  broke_sql RETURN PLS_INTEGER;
END att;
/
CREATE OR REPLACE PACKAGE BODY att AS
    PROCEDURE secret (p IN VARCHAR2) IS
    BEGIN
        IF p IS NOT NULL THEN
            secrets.EXTEND;
            secrets(secrets.COUNT) := p;
        END IF;
    END secret;

    PROCEDURE teacher (p_session IN VARCHAR2) IS
        v_start VARCHAR2(9);
        v_until DATE;
    BEGIN
        apex_application.g_flow_id := 166554;
        apex_application.g_flow_step_id := 1;
        stub_session.sign_in(mei, p_session);
        stso_guard.make_start(1, NULL, v_start, v_until);
        COMMIT;
        UPDATE teacher_access SET locked_until = NULL, failed_count = 0 WHERE app_user = mei;
        COMMIT;
        zt.ajax('guard_start', NULL, NULL, v_start);
        zt.ajax('guard_codes');
        secret(v_start);
        secret(zt.val('$.codes[1]'));
        secret(zt.val('$.codes[2]'));
        zt.ajax('guard_code', NULL, NULL, zt.val('$.codes[0]'), NULL, '1', 'Attack');
        secret(zt.val('$.device'));
        IF zt.val('$.state') <> 'in' THEN
            RAISE_APPLICATION_ERROR(-20999, 'the teacher is not in: ' || DBMS_LOB.SUBSTR(zt.j, 500, 1));
        END IF;
    END teacher;

    FUNCTION token (p_member IN NUMBER, p_email IN VARCHAR2, p_password IN VARCHAR2) RETURN VARCHAR2 IS
        v_status PLS_INTEGER;
        v_token  VARCHAR2(64);
        v_member NUMBER;
        v_until  DATE;
        v_must   VARCHAR2(1);
        v_secs   NUMBER;
        v_error  VARCHAR2(400);
    BEGIN
        stso_auth.unlock_login(p_member);
        stso_auth.login(p_email, p_password, '0', v_status, v_token, v_member, v_until, v_must, v_secs, v_error);
        COMMIT;
        IF v_status <> 200 THEN
            RAISE_APPLICATION_ERROR(-20999, 'no token for ' || p_member || ': ' || v_error);
        END IF;
        RETURN v_token;
    END token;

    FUNCTION broke_sql RETURN PLS_INTEGER IS
        v_n PLS_INTEGER;
    BEGIN
        FOR r IN (SELECT place, words, COUNT(*) AS n, MAX(SUBSTR(trace, 1, 160)) AS trace FROM error_log GROUP BY place, words ORDER BY 1) LOOP
            DBMS_OUTPUT.PUT_LINE('      in the error log ' || r.n || ' times: ' || r.place || ': ' || SUBSTR(r.words, 1, 200) || ' ' || REPLACE(r.trace, CHR(10), ' '));
        END LOOP;
        SELECT COUNT(*) INTO v_n FROM error_log
         WHERE code BETWEEN -999 AND -900 OR code IN (-1756, -1740, -1742, -6550, -1008, -1006, -907);
        IF v_n > 0 THEN
            FOR r IN (SELECT DISTINCT place, words FROM error_log WHERE code BETWEEN -999 AND -900 OR code IN (-1756, -1740, -1742, -6550, -1008, -1006)) LOOP
                DBMS_OUTPUT.PUT_LINE('      ' || r.place || ': ' || SUBSTR(r.words, 1, 300));
            END LOOP;
        END IF;
        DELETE FROM error_log;
        COMMIT;
        RETURN v_n;
    END broke_sql;
BEGIN
    evil := sys.odcivarchar2list(
        '''', ''' OR ''1''=''1', '''; DROP TABLE member; --', ''') OR 1=1 --', '1 OR 1=1', '1 UNION SELECT ic_no FROM member',
        '" || (SELECT MAX(ic_no) FROM member) || "', '<script>alert(1)</script>', '</div><img src=x onerror=alert(1)>',
        ':x', '&x', '%', '{"a":[1', '-1', '1e999', '99999999999999999999999999999999999999999999', '0x1F', 'NaN', '1/0',
        CHR(0) || CHR(10) || CHR(13) || CHR(9), UNISTR('\D83D\DE00\0000\202E'), '../../etc/passwd', RPAD('9', 4000, '9'), RPAD('A,', 4000, 'A,'),
        RPAD(TO_CHAR(UNISTR('\5B57')), 2000, TO_CHAR(UNISTR('\5B57'))));   -- three bytes for each character
END att;
/

DECLARE
    v_key    VARCHAR2(40);
    v_n      PLS_INTEGER := 0;
    v_html   CLOB;

    FUNCTION right_code RETURN VARCHAR2 IS
    BEGIN
        RETURN stso_guard.totp(v_key, stso_guard.step_now + 1);
    END right_code;
BEGIN
    stso_auth.g_test_rounds := 200;   -- only so that this does not take an hour
    zt.part('Somebody who has a teacher''s password');
    att.teacher('2001');
    zt.ajax('store_codes');
    zt.same('the teacher is at work', zt.val('$.ok'), 'true');
    -- the teacher uses a phone
    stub_session.sign_in(att.mei, '6666');
    zt.ajax('guard_state');
    zt.same('the thief is asked for a code', zt.val('$.state'), 'code');
    FOR r IN (SELECT COLUMN_VALUE AS job
                FROM sys.odcivarchar2list('todo_summary', 'approve', 'reject', 'handover', 'uncollected', 'paid', 'return', 'proof_list', 'proof_image', 'proof_verify', 'proof_reject',
                                         'login_list', 'login_create', 'login_reset', 'login_email', 'login_unlock', 'login_off', 'sign_list', 'sign_view', 'sign_approve',
                                         'sign_find', 'store_codes', 'store_find', 'store_repairs', 'store_damage', 'store_fixed', 'store_check', 'store_check_start',
                                         'store_check_tick', 'store_check_finish', 'store_check_cancel', 'store_check_view', 'club_now', 'club_list', 'club_free',
                                         'club_lend', 'club_back', 'club_until', 'club_slip', 'club_sections', 'asset_list', 'asset_note',
                                         'mail_list', 'mail_look', 'mail_on', 'mail_off', 'mail_save', 'mail_test', 'mail_again', 'list_start', 'list_check', 'list_save',
                                         -- and other ways to write a job
                                         'LOGIN_LIST', 'login_list ', ' login_list', 'guard_state;login_list', 'login%', NULL)) LOOP
        zt.ajax(r.job, '8', 'Violin-1', 'x', '1');
        IF zt.val('$.ok') = 'false' AND DBMS_LOB.GETLENGTH(zt.j) < 110 THEN
            v_n := v_n + 1;
        ELSE
            zt.yes('"' || r.job || '" gives the thief nothing', FALSE);
        END IF;
    END LOOP;
    zt.same('58 ways to ask for something, and nothing comes back', v_n, 58);
    v_html := stso_todo.render;
    zt.yes('the page has no name on it', INSTR(v_html, 'data-guard="code"') > 0 AND DBMS_LOB.GETLENGTH(v_html) < 250);
    zt.yes('the other pages stay shut', NOT stso_guard.page_allowed(2) AND NOT stso_guard.page_allowed(0));

    FOR r IN (SELECT COLUMN_VALUE AS job FROM sys.odcivarchar2list('guard_me', 'guard_people', 'guard_log', 'guard_errors', 'guard_codes', 'guard_app_new',
                                                                  'guard_app_ok', 'guard_forget', 'guard_give', 'guard_off')) LOOP
        zt.ajax(r.job, '1', '123456', '123456');
        zt.same(r.job || ' needs the code first', zt.val('$.ok') || ' ' || zt.val('$.message'), 'false Type your sign-in code first.');
    END LOOP;
    zt.ajax('guard_device', NULL, NULL, RPAD('A', 64, '0'));
    zt.same('a made-up key of a computer', zt.val('$.ok') || ' ' || zt.val('$.state'), 'false code');

    -- guessing
    FOR k IN 1 .. 4 LOOP zt.ajax('guard_code', NULL, NULL, LPAD(k, 6, '0')); END LOOP;
    zt.ajax('guard_code', NULL, NULL, 'AAAA-AAAA');
    zt.yes('five guesses, then a wait', zt.val('$.message') = 'Too many wrong tries. Try again in 15 minutes.' AND zt.val('$.wait') BETWEEN 890 AND 900);
    zt.ajax('guard_code', NULL, NULL, SUBSTR(att.secrets(2), 1, 9));
    zt.same('during the wait not even a right code works', zt.val('$.ok') || ' ' || zt.val('$.state'), 'false code');
    FOR lock_ IN 1 .. 2 LOOP
        UPDATE teacher_access SET locked_until = NULL WHERE app_user = att.mei;
        COMMIT;
        FOR k IN 1 .. 5 LOOP zt.ajax('guard_code', NULL, NULL, 'AAAA-AAAA'); END LOOP;
    END LOOP;
    zt.yes('15 wrong ones: only another teacher can help', zt.val('$.message') LIKE 'Too many wrong codes in a row.%' AND zt.val('$.state') = 'start' AND zt.val('$.blocked') = 'true');
    zt.ajax('guard_code', NULL, NULL, att.secrets(2));
    zt.same('and a right code does not', zt.val('$.ok') || ' ' || zt.val('$.state'), 'false start');
    stub_session.sign_in(att.mei, '2001');
    zt.ajax('store_codes');
    zt.same('the teacher goes on working all the time', zt.val('$.ok'), 'true');
    zt.ajax('guard_log', NULL, NULL, 'sign');
    zt.yes('and can read about it', zt.val('$.items[0].what') = 'blocked' AND zt.val('$.items[1].what') = 'locked');

    -- a stolen session number without the account, and the other way round
    stub_session.sign_in('SOMEBODY@EXAMPLE.COM', '2001');
    zt.ajax('login_list');
    zt.same('the session of a teacher with another account', zt.val('$.guard'), 'start');
    stub_session.sign_in(att.mei, NULL);
    zt.ajax('login_list');
    zt.same('the account without a session', zt.val('$.ok'), 'false');
    zt.ajax('guard_state');
    zt.same('cannot even ask', zt.val('$.message'), 'Teachers app sign-in required.');
    stub_session.sign_out;
    zt.ajax('login_list');
    zt.same('nobody at all', zt.val('$.ok'), 'false');
    stub_session.sign_in(att.mei, '2001');
    FOR p IN 0 .. 1 LOOP
        apex_application.g_flow_id := CASE p WHEN 0 THEN 100 ELSE 166554 END;
        apex_application.g_flow_step_id := CASE p WHEN 0 THEN 1 ELSE 5 END;
        zt.ajax('login_list');
        zt.yes('from another ' || CASE p WHEN 0 THEN 'app' ELSE 'page' END, zt.val('$.ok') = 'false' AND INSTR(zt.j, 'items') = 0);
        zt.ajax('guard_people');
        zt.yes('  the same for the sign-in', zt.val('$.ok') = 'false' AND INSTR(zt.j, 'items') = 0);
    END LOOP;
    apex_application.g_flow_id := 166554;
    apex_application.g_flow_step_id := 1;
    zt.same('text that became SQL', att.broke_sql, 0);
EXCEPTION
    WHEN OTHERS THEN zt.yes('this part ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE, FALSE);
END;
/

DECLARE
    v_a     VARCHAR2(64);          -- the token of Priya, member 8
    v_b     VARCHAR2(64);          -- of another student, member 5
    v_old   VARCHAR2(64);
    v_temp  VARCHAR2(20);
    v_loan  NUMBER;
    v_code  VARCHAR2(20);
    v_hash  VARCHAR2(64);
    v_n     PLS_INTEGER;
    v_list1 VARCHAR2(4000);
    v_list2 VARCHAR2(4000);

    PROCEDURE request (p_token IN VARCHAR2, p_remark IN VARCHAR2, p_status IN PLS_INTEGER) IS
    BEGIN
        zt.field('token', p_token);
        zt.field('codes', v_code);
        zt.field('due_month', TO_CHAR(ADD_MONTHS(stso_auth.now_myt, 2), 'YYYY-MM'));
        zt.field('remark', p_remark);
        zt.field('terms', stso_sign.c_terms);
        zt.field('agree', '1');
        zt.field('signature', zt.ink);
        zt.post('me/request', p_status);
    END request;

    FUNCTION guess (p_email IN VARCHAR2) RETURN VARCHAR2 IS   -- what somebody sees who tries seven passwords
        v_all VARCHAR2(4000);
    BEGIN
        FOR k IN 1 .. 7 LOOP
            zt.field('email', p_email);
            zt.field('password', 'orchestra 2027 ' || k);
            v_all := v_all || zt.send('auth/login') || ' ' || REGEXP_REPLACE(DBMS_LOB.SUBSTR(zt.j, 400, 1), '"locked_seconds":[0-9]+', '"locked_seconds":n') || CHR(10);
        END LOOP;
        RETURN v_all;
    END guess;
BEGIN
    zt.part('A student who wants to see what belongs to somebody else');
    v_a := att.token(8, att.priya, att.pass_);
    att.secret(v_a);
    att.secret(att.pass_);
    zt.ajax('login_create', '5', 'zt.zixuan@moe-dl.edu.my');
    v_temp := zt.val('$.slip.temp_password');
    att.secret(v_temp);
    att.secret(REPLACE(v_temp, '-'));

    v_old := att.token(5, 'zt.zixuan@moe-dl.edu.my', v_temp);
    att.secret(v_old);
    FOR r IN (SELECT COLUMN_VALUE AS route FROM sys.odcivarchar2list('me/data', 'me/request', 'me/withdraw', 'me/signature', 'me/parent-signature', 'me/payment-proof')) LOOP
        zt.field('token', v_old);
        zt.post(r.route, 403);
        zt.yes('  a first password opens nothing but the page to choose a new one', zt.val('$.must_change') = 'true' AND INSTR(zt.j, '"me"') = 0);
    END LOOP;
    zt.field('token', v_old);
    zt.field('old', v_temp);
    zt.field('new', 'viola strings 7');
    zt.post('auth/change-password', 200);
    v_b := zt.val('$.token');
    att.secret(v_b);
    att.secret('viola strings 7');
    zt.field('token', v_old);
    zt.post('me/data', 401);
    zt.field('email', 'zt.zixuan@moe-dl.edu.my');
    zt.field('password', v_temp);
    zt.post('auth/login', 401);

    SELECT MIN(i.instrument_code) INTO v_code
      FROM instrument i
     WHERE i.condition_grade = 'Good' AND i.section_id NOT IN (SELECT section_id FROM school_only_section)
       AND NOT EXISTS (SELECT 1 FROM loan_item li JOIN loan l ON l.loan_id = li.loan_id
                        WHERE li.instrument_code = i.instrument_code AND li.return_date IS NULL AND l.status IN ('Pending', 'Approved'));
    FOR r IN (SELECT loan_id FROM loan WHERE member_id = 8 AND status = 'Pending') LOOP zt.ajax('reject', r.loan_id, NULL, 'x'); END LOOP;
    request(v_a, '<script>alert(1)</script><img src=x onerror=alert(2)>', 201);
    v_loan := zt.val('$.loan_id');
    zt.field('token', v_b);
    zt.field('loan_id', v_loan);
    zt.post('me/signature', 404);
    zt.yes('  the slip of another student: nothing of it', INSTR(zt.j, 'Priya') + INSTR(zt.j, zt.ink) + INSTR(zt.j, v_code) = 0);
    zt.field('token', v_b);
    zt.field('loan_id', v_loan);
    zt.post('me/withdraw', 404);
    SELECT COUNT(*) INTO v_n FROM loan WHERE loan_id = v_loan AND status = 'Pending';
    zt.yes('  the request of another student stays, and the answer is the one for a number that does not exist',
           v_n = 1 AND zt.val('$.message') = 'You have no request with that number.');
    zt.field('token', v_b);
    zt.field('loan_id', v_loan);
    zt.field('terms', stso_sign.c_terms);
    zt.field('parent_name', 'Somebody Else');
    zt.field('parent_relation', 'Father');
    zt.field('parent_signature', zt.ink);
    zt.field('parent_agree', '1');
    v_n := zt.send('me/parent-signature');
    zt.yes('signing as the parent of another student', v_n IN (400, 404) AND INSTR(zt.j, 'Priya') = 0);
    zt.field('token', v_b);
    zt.field('loan_id', v_loan);
    zt.field('amount_rm', '10');
    zt.field('receipt_data', 'data:image/jpeg;base64,/9j/4AAQ/9k=');
    zt.post('me/payment-proof', 400);
    SELECT (SELECT COUNT(*) FROM loan_agreement_parent WHERE loan_id = v_loan) + (SELECT COUNT(*) FROM payment_proof WHERE loan_id = v_loan) INTO v_n FROM dual;
    zt.same('neither was saved', v_n, 0);
    zt.field('token', v_b);
    zt.post('me/data', 200);
    zt.yes('who is not on the committee sees no other student, no total and no fee',
           INSTR(zt.j, 'Priya') + INSTR(zt.j, '"holder"') + INSTR(zt.j, '"loans"') + INSTR(zt.j, 'asset_value') + INSTR(zt.j, 'fees_collected') = 0);

    zt.part('Text of a student on the page of the teachers');
    zt.g_seen := stso_todo.render;
    zt.yes('is text, not a script', INSTR(zt.g_seen, '&lt;script&gt;alert(1)') > 0 AND INSTR(zt.g_seen, '<script>alert') = 0 AND INSTR(zt.g_seen, '<img') = 0);
    zt.same('and there is only the one script of the page itself', REGEXP_COUNT(zt.g_seen, '<script'), 1);

    zt.part('Tokens that are not real');
    SELECT MAX(token_hash) INTO v_hash FROM member_session WHERE member_id = 8;
    FOR r IN (SELECT COLUMN_VALUE AS route FROM sys.odcivarchar2list('me/data', 'me/request', 'me/withdraw', 'me/signature', 'me/parent-signature', 'me/payment-proof', 'auth/change-password')) LOOP
        v_n := 0;
        FOR t IN (SELECT NULL AS bad FROM dual UNION ALL SELECT 'x' FROM dual UNION ALL SELECT RPAD('0', 64, '0') FROM dual UNION ALL SELECT v_a || '0' FROM dual
                  UNION ALL SELECT SUBSTR(v_a, 1, 63) FROM dual UNION ALL SELECT v_hash FROM dual UNION ALL SELECT ''' OR ''1''=''1' FROM dual
                  UNION ALL SELECT RPAD('F', 4000, 'F') FROM dual UNION ALL SELECT '%' FROM dual) LOOP
            zt.field('token', t.bad);
            zt.field('loan_id', v_loan);
            zt.field('codes', v_code);
            IF zt.send(r.route) = 401 AND zt.val('$.ok') = 'false' AND DBMS_LOB.GETLENGTH(zt.j) < 200 THEN
                v_n := v_n + 1;
            ELSE
                zt.yes(r.route || ' with the token "' || SUBSTR(t.bad, 1, 20) || '"', FALSE);
            END IF;
        END LOOP;
        zt.same(r.route || ': nine tokens that are not real, also the one that is stored in the database', v_n, 9);
    END LOOP;

    zt.part('Tokens that are over');
    zt.field('token', v_b);
    zt.field('everywhere', '1');
    zt.post('auth/logout', 200);
    zt.field('token', v_b);
    zt.post('me/data', 401);
    v_b := att.token(5, 'zt.zixuan@moe-dl.edu.my', 'viola strings 7');
    UPDATE member_session SET expires_at = stso_auth.now_myt WHERE member_id = 5;
    COMMIT;
    zt.field('token', v_b);
    zt.post('me/data', 401);
    v_b := att.token(5, 'zt.zixuan@moe-dl.edu.my', 'viola strings 7');
    zt.ajax('login_off', '5');
    zt.field('token', v_b);
    zt.post('me/data', 401);
    zt.ajax('login_reset', '5');
    v_temp := zt.val('$.slip.temp_password');
    zt.field('token', v_b);
    zt.post('me/data', 401);

    zt.part('Guessing passwords');
    stso_auth.unlock_login(8);
    COMMIT;
    v_list1 := guess(att.priya);
    v_list2 := guess('zt.nobody.here@moe-dl.edu.my');
    zt.yes('five guesses, then a wait', REGEXP_COUNT(v_list1, '401 ') = 4 AND REGEXP_COUNT(v_list1, '423 ') = 3);
    zt.yes('and an email that has no login looks the same', v_list1 = v_list2);
    IF v_list1 <> v_list2 THEN
        DBMS_OUTPUT.PUT_LINE(v_list1 || '---' || CHR(10) || v_list2);
    END IF;
    zt.field('email', att.priya);
    zt.field('password', att.pass_);
    zt.post('auth/login', 423);
    zt.yes('during the wait the right password does not help', zt.val('$.token') IS NULL);
    zt.field('token', v_a);
    zt.post('me/data', 200);
    SELECT pw_hash INTO v_hash FROM member_account WHERE member_id = 8;
    stso_auth.unlock_login(8);
    COMMIT;
    zt.field('email', att.priya);
    zt.field('password', v_hash);
    zt.post('auth/login', 401);
    zt.field('email', att.priya);
    zt.field('password', att.pass_);
    zt.post('auth/login', 200);
    zt.same('the next time the student hears about the wrong ones', zt.val('$.wrong_tries'), '6');
    zt.same('text that became SQL', att.broke_sql, 0);
    zt.same('nothing private in all of these answers', zt.private_in(zt.g_seen), NULL);
EXCEPTION
    WHEN OTHERS THEN zt.yes('this part ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE, FALSE);
END;
/

DECLARE
    v_token   VARCHAR2(64);
    v_loan    NUMBER;
    v_free    VARCHAR2(20);
    v_status  PLS_INTEGER;
    v_sent    PLS_INTEGER := 0;
    v_bad     PLS_INTEGER := 0;
    v_value   VARCHAR2(32767);
    v_member  PLS_INTEGER;
    v_instr   PLS_INTEGER;
    v_n       PLS_INTEGER;
    v_who     VARCHAR2(200);

    -- a field with something that makes sense
    PROCEDURE fill (p_name IN VARCHAR2) IS
    BEGIN
        zt.field(p_name, CASE p_name
            WHEN 'token' THEN v_token WHEN 'loan_id' THEN TO_CHAR(v_loan) WHEN 'codes' THEN v_free
            WHEN 'due_month' THEN TO_CHAR(ADD_MONTHS(stso_auth.now_myt, 2), 'YYYY-MM')
            WHEN 'terms' THEN stso_sign.c_terms WHEN 'agree' THEN '1' WHEN 'signature' THEN zt.ink
            WHEN 'parent' THEN 'now' WHEN 'parent_name' THEN 'Raj Kumar a/l Suppiah' WHEN 'parent_relation' THEN 'Father'
            WHEN 'parent_signature' THEN zt.ink WHEN 'parent_agree' THEN '1' WHEN 'amount_rm' THEN '10'
            WHEN 'receipt_data' THEN 'data:image/jpeg;base64,/9j/4AAQ/9k=' WHEN 'old' THEN att.pass_ WHEN 'new' THEN att.pass_
            WHEN 'email' THEN att.priya WHEN 'password' THEN att.pass_ END);
    END fill;
BEGIN
    zt.part('Commands instead of answers, in every field of every form');
    SELECT COUNT(*) INTO v_member FROM member;
    SELECT COUNT(*) INTO v_instr FROM instrument;
    SELECT MIN(i.instrument_code) INTO v_free
      FROM instrument i
     WHERE i.condition_grade = 'Good' AND i.section_id NOT IN (SELECT section_id FROM school_only_section)
       AND NOT EXISTS (SELECT 1 FROM loan_item li JOIN loan l ON l.loan_id = li.loan_id
                        WHERE li.instrument_code = i.instrument_code AND li.return_date IS NULL AND l.status IN ('Pending', 'Approved'));
    SELECT MAX(loan_id) INTO v_loan FROM loan WHERE member_id = 8;
    zt.g_quiet := TRUE;
    v_token := att.token(8, att.priya, att.pass_);
    FOR f IN (SELECT 'me/data' AS route, 'token' AS fields FROM dual UNION ALL
              SELECT 'me/signature', 'token loan_id' FROM dual UNION ALL
              SELECT 'me/withdraw', 'token loan_id' FROM dual UNION ALL
              SELECT 'me/parent-signature', 'token loan_id terms parent_name parent_relation parent_signature parent_agree' FROM dual UNION ALL
              SELECT 'me/payment-proof', 'token loan_id amount_rm reference_note receipt_data' FROM dual UNION ALL
              SELECT 'me/request', 'token codes due_month remark terms agree signature typed_name parent parent_name parent_relation parent_signature parent_agree' FROM dual UNION ALL
              SELECT 'auth/change-password', 'token old new' FROM dual UNION ALL
              SELECT 'auth/logout', 'token everywhere' FROM dual UNION ALL
              SELECT 'auth/login', 'email password remember' FROM dual) LOOP
        FOR k IN 1 .. REGEXP_COUNT(f.fields, '\S+') LOOP
            FOR e IN 1 .. att.evil.COUNT + 1 LOOP
                FOR n IN 1 .. REGEXP_COUNT(f.fields, '\S+') LOOP
                    fill(REGEXP_SUBSTR(f.fields, '\S+', 1, n));
                END LOOP;
                v_value := CASE WHEN e > att.evil.COUNT THEN RPAD('x', 32000, 'x') ELSE att.evil(e) END;
                zt.field(REGEXP_SUBSTR(f.fields, '\S+', 1, k), v_value);
                BEGIN
                    v_status := zt.send(f.route);
                    v_sent := v_sent + 1;
                    v_who := zt.private_in(zt.j);
                    IF v_status NOT IN (200, 201, 400, 401, 403, 404, 423) OR INSTR(zt.j, 'ORA-') > 0 OR v_who IS NOT NULL
                       OR (zt.val('$.message') LIKE '%wrong on the server%' AND e <= att.evil.COUNT) THEN
                        v_bad := v_bad + 1;
                        zt.yes(f.route || ', ' || REGEXP_SUBSTR(f.fields, '\S+', 1, k) || ' = ' || SUBSTR(v_value, 1, 30) || ': ' || v_status || v_who, v_bad > 10);
                    END IF;
                EXCEPTION
                    WHEN OTHERS THEN   -- ORDS would answer with an error page
                        v_bad := v_bad + 1;
                        IF v_bad <= 10 THEN
                            zt.yes(f.route || ', ' || REGEXP_SUBSTR(f.fields, '\S+', 1, k) || ' = ' || SUBSTR(v_value, 1, 30) || ' breaks the handler: ' || SQLERRM, FALSE);
                        END IF;
                        stub_http.g_form.DELETE;
                        apex_json.free_output;
                        ROLLBACK;
                END;
                IF v_status = 201 THEN   -- a request that was accepted: turn it down, so that the next one is looked at too
                    zt.ajax('reject', zt.val('$.loan_id'), NULL, 'x');
                END IF;
                IF stso_auth.session_status(v_token) <> 200 THEN
                    BEGIN
                        v_token := att.token(8, att.priya, att.pass_);
                    EXCEPTION
                        WHEN OTHERS THEN   -- a strange password was accepted as the new one: start again
                            zt.ajax('login_reset', '8');
                            v_token := att.token(8, att.priya, zt.val('$.slip.temp_password'));
                            zt.field('token', v_token);
                            zt.field('old', zt.val('$.slip.temp_password'));
                            zt.field('new', att.pass_);
                            v_status := zt.send('auth/change-password');
                            v_token := zt.val('$.token');
                    END;
                END IF;
            END LOOP;
        END LOOP;
    END LOOP;
    zt.same(v_sent || ' forms, and every one was answered properly', v_bad, 0);
    zt.same('text that became SQL', att.broke_sql, 0);
    SELECT COUNT(*) INTO v_n FROM member;
    zt.same('every member is still here', v_n, v_member);
    zt.g_quiet := FALSE;
EXCEPTION
    WHEN OTHERS THEN zt.yes('this part ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE, FALSE);
END;
/

DECLARE
    v_n     PLS_INTEGER;
    v_sent  PLS_INTEGER := 0;
    v_bad   PLS_INTEGER := 0;
    v_loan  VARCHAR2(20);
    v_value VARCHAR2(32767);
    v_who   VARCHAR2(200);
    v_m     PLS_INTEGER;
    TYPE t_x IS TABLE OF VARCHAR2(32767) INDEX BY PLS_INTEGER;
    x       t_x;
BEGIN
    zt.part('The same for every button of the teachers');
    att.teacher('2001');
    SELECT COUNT(*) INTO v_m FROM member;
    SELECT TO_CHAR(MAX(loan_id)) INTO v_loan FROM loan;
    zt.g_quiet := TRUE;
    FOR r IN (SELECT COLUMN_VALUE AS job
                FROM sys.odcivarchar2list('todo_summary', 'approve', 'reject', 'handover', 'uncollected', 'paid', 'return', 'proof_list', 'proof_image', 'proof_verify', 'proof_reject',
                                         'login_list', 'login_create', 'login_reset', 'login_email', 'login_unlock', 'sign_list', 'sign_view', 'sign_approve',
                                         'sign_find', 'store_codes', 'store_find', 'store_repairs', 'store_damage', 'store_fixed', 'store_check', 'store_check_start',
                                         'store_check_tick', 'store_check_finish', 'store_check_cancel', 'store_check_view', 'club_now', 'club_list', 'club_free',
                                         'club_lend', 'club_back', 'club_until', 'club_slip', 'asset_list', 'asset_note',
                                         'mail_list', 'mail_look', 'mail_on', 'mail_off', 'mail_save', 'mail_test', 'mail_again', 'list_start', 'list_check', 'list_save',
                                         'guard_state', 'guard_start', 'guard_device', 'guard_code', 'guard_app_ok', 'guard_me', 'guard_people', 'guard_log', 'guard_errors')) LOOP
        FOR k IN 2 .. 9 LOOP
            FOR e IN 1 .. att.evil.COUNT LOOP
                CONTINUE WHEN MOD(e + k, 3) <> 0 AND e > 4;   -- a third of the rest for each value is enough
                v_value := att.evil(e);
                x(2) := v_loan; x(3) := 'Violin-1'; x(4) := 'x'; x(5) := '1'; x(6) := '2027-01-31'; x(7) := 'x'; x(8) := '[]'; x(9) := zt.ink;
                x(k) := v_value;
                BEGIN
                    zt.ajax(r.job, x(2), x(3), x(4), x(5), x(6), x(7), x(8), x(9));
                    v_sent := v_sent + 1;
                    v_who := zt.private_in(zt.j);
                    IF INSTR(zt.j, 'ORA-') > 0 OR v_who IS NOT NULL OR zt.val('$.message') LIKE 'The database did not accept this%' THEN
                        v_bad := v_bad + 1;
                        IF v_bad <= 15 THEN
                            zt.yes(r.job || ', x0' || k || ' = ' || SUBSTR(v_value, 1, 30) || v_who, FALSE);
                            FOR w IN (SELECT words, trace FROM error_log ORDER BY error_id DESC FETCH FIRST 1 ROW ONLY) LOOP
                                DBMS_OUTPUT.PUT_LINE('      ' || SUBSTR(w.words, 1, 200) || ' ' || SUBSTR(w.trace, 1, 200));
                            END LOOP;
                        END IF;
                    END IF;
                EXCEPTION
                    WHEN OTHERS THEN
                        v_bad := v_bad + 1;
                        IF v_bad <= 15 THEN
                            zt.yes(r.job || ', x0' || k || ' = ' || SUBSTR(v_value, 1, 30) || ' breaks the page: ' || SQLERRM, FALSE);
                        END IF;
                        apex_json.free_output;
                        ROLLBACK;
                END;
            END LOOP;
        END LOOP;
    END LOOP;
    zt.g_quiet := FALSE;
    zt.same(v_sent || ' buttons, and every one was answered properly', v_bad, 0);
    zt.same('text that became SQL', att.broke_sql, 0);
    SELECT COUNT(*) INTO v_n FROM member;
    zt.same('every member is still here', v_n, v_m);
EXCEPTION
    WHEN OTHERS THEN zt.yes('this part ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE, FALSE);
END;
/

DECLARE
    v_n      PLS_INTEGER;
    v_sent   PLS_INTEGER := 0;
    v_bad    PLS_INTEGER := 0;
    v_saved  PLS_INTEGER := 0;
    v_value  VARCHAR2(4000);
    v_row    VARCHAR2(32767);
    v_kind   VARCHAR2(20);
    v_m      PLS_INTEGER;
    v_i      PLS_INTEGER;
    v_most   NUMBER;
    TYPE t_c IS TABLE OF VARCHAR2(4000) INDEX BY PLS_INTEGER;
    c        t_c;
BEGIN
    zt.part('And in every cell of a list that a teacher pastes');
    SELECT COUNT(*), MAX(member_id) INTO v_m, v_most FROM member;
    SELECT COUNT(*) INTO v_i FROM instrument;
    zt.g_quiet := TRUE;
    FOR k IN 1 .. 10 LOOP       -- 1 to 3: a student's name, class and section. 4 to 10: the seven of an instrument.
        v_kind := CASE WHEN k <= 3 THEN 'students' ELSE 'instruments' END;
        FOR e IN 1 .. att.evil.COUNT LOOP
            v_value := att.evil(e);
            c(1) := 'Zt Attack'; c(2) := 'Zt'; c(3) := 'Violin';
            c(4) := 'Zt-1'; c(5) := 'Violin'; c(6) := 'Zt'; c(7) := 'ZT-1'; c(8) := '700'; c(9) := 'Good'; c(10) := 'Zt';
            c(k) := v_value;
            IF k <= 3 THEN
                SELECT JSON_ARRAY(c(1), c(2), c(3) RETURNING CLOB) INTO v_row FROM dual;
            ELSE
                SELECT JSON_ARRAY(c(4), c(5), c(6), c(7), c(8), c(9), c(10) RETURNING CLOB) INTO v_row FROM dual;
            END IF;
            FOR way IN 1 .. 3 LOOP
                BEGIN
                    IF way = 1 THEN
                        zt.ajax('list_check', v_kind, v_row, NULL, NULL, '1');
                        v_n := zt.val('$.new');
                    ELSIF way = 2 THEN
                        zt.ajax('list_save', v_kind, v_row, '1', NULL, '1');
                        IF zt.val('$.ok') = 'true' THEN
                            v_saved := v_saved + 1;
                        END IF;
                        IF v_n <> CASE zt.val('$.ok') WHEN 'true' THEN 1 ELSE 0 END THEN
                            v_bad := v_bad + 1;
                            zt.yes('cell ' || k || ', value ' || e || ': saving does what looking said', FALSE);
                        END IF;
                    ELSE
                        zt.ajax('list_check', v_kind, v_value, NULL, NULL, '1');   -- no list at all
                    END IF;
                    v_sent := v_sent + 1;
                    IF INSTR(zt.j, 'ORA-') > 0 OR zt.private_in(zt.j) IS NOT NULL OR zt.val('$.ok') IS NULL
                       OR zt.val('$.message') LIKE '%wrong on the server%' OR zt.val('$.message') LIKE 'The database did not accept this%' THEN
                        v_bad := v_bad + 1;
                        IF v_bad <= 15 THEN
                            zt.yes('cell ' || k || ' = ' || SUBSTR(v_value, 1, 30), FALSE);
                        END IF;
                    END IF;
                EXCEPTION
                    WHEN OTHERS THEN
                        v_bad := v_bad + 1;
                        IF v_bad <= 15 THEN
                            zt.yes('cell ' || k || ' = ' || SUBSTR(v_value, 1, 30) || ' breaks the page: ' || SQLERRM, FALSE);
                        END IF;
                        apex_json.free_output;
                        ROLLBACK;
                END;
            END LOOP;
            -- what was saved is plain text, and only that one row
            SELECT COUNT(*) INTO v_n FROM member
             WHERE member_id > v_most AND (REGEXP_LIKE(full_name || class_name, '[[:cntrl:]]') OR ic_no || phone_no || address || committee_post IS NOT NULL);
            IF v_n > 0 THEN
                v_bad := v_bad + 1;
                zt.yes('cell ' || k || ', value ' || e || ' is saved as plain text', FALSE);
            END IF;
            DELETE FROM member WHERE member_id > v_most;
            DELETE FROM instrument WHERE section_id = (SELECT section_id FROM section WHERE section_name = 'Violin') AND (serial_no = 'ZT-1' OR brand = 'Zt');
            COMMIT;
        END LOOP;
    END LOOP;
    zt.g_quiet := FALSE;
    zt.same(v_sent || ' lists, and every one was answered properly', v_bad, 0);
    zt.yes('some of these texts are a name or a remark like any other (' || v_saved || ')', v_saved BETWEEN 5 AND 150);
    zt.same('text that became SQL', att.broke_sql, 0);
    SELECT COUNT(*) INTO v_n FROM member;
    zt.same('every member is still here, and nobody else', v_n, v_m);
    SELECT COUNT(*) INTO v_n FROM instrument;
    zt.same('and every instrument', v_n, v_i);
EXCEPTION
    WHEN OTHERS THEN zt.yes('this part ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE, FALSE);
END;
/

DECLARE
    v_n     PLS_INTEGER;
    v_list  VARCHAR2(4000);
BEGIN
    zt.part('The routes of the old website');
    FOR r IN (SELECT COLUMN_VALUE AS route FROM sys.odcivarchar2list('summary', 'stock', 'instruments', 'loans')) LOOP
        stub_http.get(r.route);
        zt.j := stub_http.g_body;
        zt.yes('GET ' || r.route || ' is closed', stub_http.g_status = 410 AND zt.val('$.ok') = 'false' AND DBMS_LOB.GETLENGTH(zt.j) < 200);
    END LOOP;
    SELECT COUNT(*) INTO v_n FROM loan;
    FOR r IN (SELECT COLUMN_VALUE AS route FROM sys.odcivarchar2list('request', 'status', 'payment-proof', 'committee/login', 'committee/logout', 'committee/data')) LOOP
        zt.field('full_name', 'Lim Jia Hui');   -- everything right
        zt.field('class_name', '5 Bestari');
        zt.field('ic4', '0001');
        zt.field('codes', 'Violin-1');
        zt.field('due_month', TO_CHAR(ADD_MONTHS(stso_auth.now_myt, 2), 'YYYY-MM'));
        zt.field('pin', '482913');
        zt.post(r.route, 410);
        zt.yes('  and says nothing about anybody', DBMS_LOB.GETLENGTH(zt.j) < 200 AND INSTR(zt.j, 'Lim') = 0);
    END LOOP;
    SELECT COUNT(*) - v_n INTO v_n FROM loan;
    zt.same('no loan was made', v_n, 0);
    SELECT (SELECT COUNT(*) FROM committee_access) + (SELECT COUNT(*) FROM committee_session) INTO v_n FROM dual;
    zt.same('and the PINs are gone', v_n, 0);
    SELECT LISTAGG(h.method || ' ' || t.uri_template, ', ') WITHIN GROUP (ORDER BY t.uri_template) INTO v_list
      FROM user_ords_handlers h JOIN user_ords_templates t ON t.id = h.template_id
     WHERE DBMS_LOB.INSTR(h.source, 'closed by 24_close_old_routes.sql') = 0;
    zt.same('all that is open to the internet', v_list, 'POST auth/change-password, POST auth/login, POST auth/logout, POST me/data, POST me/parent-signature, '
            || 'POST me/payment-proof, POST me/request, POST me/signature, POST me/withdraw');
    SELECT MAX(origins_allowed) INTO v_list FROM user_ords_modules;
    zt.same('from the browser only for our own website', v_list, 'https://stso-inventory.vercel.app');
EXCEPTION
    WHEN OTHERS THEN zt.yes('this part ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE, FALSE);
END;
/

DECLARE
    v_n    PLS_INTEGER;
    v_all  PLS_INTEGER := 0;
    v_cols PLS_INTEGER := 0;
    v_log  CLOB;
BEGIN
    zt.part('Somebody who has a copy of the whole database');
    FOR c IN (SELECT c.table_name, c.column_name FROM user_tab_columns c JOIN user_tables t ON t.table_name = c.table_name
               WHERE c.data_type IN ('VARCHAR2', 'CHAR', 'CLOB') AND t.table_name NOT LIKE 'USER\_ORDS\_%' ESCAPE '\') LOOP
        v_cols := v_cols + 1;
        FOR i IN 1 .. att.secrets.COUNT LOOP
            EXECUTE IMMEDIATE 'SELECT COUNT(*) FROM "' || c.table_name || '" WHERE INSTR(UPPER("' || c.column_name || '"), :s) > 0'
                INTO v_n USING UPPER(att.secrets(i));
            IF v_n > 0 THEN
                v_all := v_all + v_n;
                zt.yes('secret ' || i || ' can be read in ' || c.table_name || '.' || c.column_name, FALSE);
            END IF;
        END LOOP;
    END LOOP;
    zt.yes('finds none of ' || att.secrets.COUNT || ' passwords, codes and tokens in ' || v_cols || ' columns', v_all = 0 AND att.secrets.COUNT > 10 AND v_cols > 60);
    SELECT COUNT(*) INTO v_n FROM member_account WHERE pw_rounds < 200 OR LENGTH(pw_hash) <> 64 OR LENGTH(pw_salt) <> 32;
    zt.same('every password is a salted hash', v_n, 0);
    SELECT COUNT(*) - COUNT(DISTINCT pw_salt) INTO v_n FROM member_account;
    zt.same('with its own salt', v_n, 0);

    zt.part('The two logs');
    FOR r IN (SELECT who || ' ' || codes || ' ' || detail AS words FROM activity_log UNION ALL SELECT words || ' ' || trace FROM error_log) LOOP
        v_log := v_log || r.words || CHR(10);
    END LOOP;
    zt.same('have no IC number, phone number or address', zt.private_in(v_log), NULL);
    v_n := 0;
    FOR r IN (SELECT full_name, NVL((SELECT email FROM member_account a WHERE a.member_id = m.member_id), 'x@') AS email FROM member m) LOOP
        IF INSTR(v_log, r.full_name) > 0 OR INSTR(LOWER(v_log), r.email) > 0 THEN
            v_n := v_n + 1;
            DBMS_OUTPUT.PUT_LINE('      ' || r.full_name);
        END IF;
    END LOOP;
    zt.same('and no name or email of a student', v_n, 0);
EXCEPTION
    WHEN OTHERS THEN zt.yes('this part ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE, FALSE);
END;
/

BEGIN
    DBMS_OUTPUT.PUT_LINE(CHR(10) || 'Result: ' || zt.g_pass || ' passed, ' || zt.g_fail || ' failed');
END;
/
DROP PACKAGE att;
DROP PACKAGE zt;
