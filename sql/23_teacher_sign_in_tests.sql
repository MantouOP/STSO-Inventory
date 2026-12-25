-- =====================================================================
-- STSO Inventory & Loan Database
-- 23_teacher_sign_in_tests.sql  (testing 22_teacher_sign_in.sql, optional)
--
-- Not part of run_all.sql. No ORDS calls. Run after 22 on the sample data
-- (04_sample_data.sql), with server output on. Every test runs inside a savepoint
-- and is rolled back, and nobody's set-up is touched: the accounts are made up. The jobs
-- behind the windows (teacher_ajax) do commit, so tests/oracle/ajax_tests.sql and
-- attack_tests.sql check those on the throw-away database that GitHub starts.
--
-- Expected result: all tests PASS.
-- =====================================================================
SET SERVEROUTPUT ON

DECLARE
    c_a  CONSTANT VARCHAR2(40) := 'ZT.ONE@STSO.EXAMPLE.COM';
    c_b  CONSTANT VARCHAR2(40) := 'ZT.TWO@STSO.EXAMPLE.COM';
    c_wrong CONSTANT VARCHAR2(20) := 'ZZZZ-ZZZZ';

    g_pass  PLS_INTEGER := 0;
    g_fail  PLS_INTEGER := 0;
    t1      NUMBER;          -- two made-up teachers
    t2      NUMBER;
    code    VARCHAR2(9);
    code2   VARCHAR2(9);
    until_  DATE;
    err     VARCHAR2(400);
    tok     VARCHAR2(64);
    tok2    VARCHAR2(64);
    tok3    VARCHAR2(64);
    codes   stso_guard.t_codes;
    n       PLS_INTEGER;
    words   VARCHAR2(1000);

    PROCEDURE yes (p_name IN VARCHAR2, p_true IN BOOLEAN) IS
    BEGIN
        IF p_true THEN g_pass := g_pass + 1; ELSE g_fail := g_fail + 1; END IF;
        DBMS_OUTPUT.PUT_LINE(CASE WHEN p_true THEN 'PASS  ' ELSE 'FAIL  ' END || p_name);
    END yes;

    PROCEDURE same (p_name IN VARCHAR2, p_is IN VARCHAR2, p_want IN VARCHAR2) IS
        v_same BOOLEAN := p_is = p_want OR (p_is IS NULL AND p_want IS NULL);
    BEGIN
        yes(p_name || CASE WHEN NOT NVL(v_same, FALSE) THEN '  (got "' || p_is || '", wanted "' || p_want || '")' END, NVL(v_same, FALSE));
    END same;

    -- everything about the two made-up teachers as it was at the start
    PROCEDURE again IS
    BEGIN
        ROLLBACK TO with_teachers;
        err := NULL; tok := NULL; tok2 := NULL; tok3 := NULL;
    END again;

    -- This account is set up with printed codes, and is in the session given: codes(1) is used.
    PROCEDURE ready (p_user IN VARCHAR2, p_teacher IN NUMBER, p_session IN VARCHAR2) IS
        v_token VARCHAR2(64);
    BEGIN
        stso_guard.make_start(p_teacher, 'ZT', code, until_);
        stso_guard.use_start(p_user, p_session, code, err);
        codes := stso_guard.new_codes(p_user, stso_guard.c_page_codes);
        stso_guard.sign_in(p_user, p_session, codes(1), '0', NULL, v_token, err);
        IF err IS NOT NULL OR stso_guard.state_of(p_user, p_session) <> 'in' THEN
            RAISE_APPLICATION_ERROR(-20999, 'the set-up of the test failed: ' || err);
        END IF;
    END ready;

    PROCEDURE wrong (p_user IN VARCHAR2, p_times IN PLS_INTEGER) IS
        v_token VARCHAR2(64);
    BEGIN
        FOR i IN 1 .. p_times LOOP
            stso_guard.sign_in(p_user, 'S9', c_wrong, '0', NULL, v_token, err);
        END LOOP;
    END wrong;

    -- time passes for this account
    PROCEDURE later (p_user IN VARCHAR2, p_minutes IN NUMBER) IS
    BEGIN
        UPDATE teacher_access SET locked_until = locked_until - p_minutes / 1440 WHERE app_user = p_user;
        UPDATE teacher_pass   SET expires_at = expires_at - p_minutes / 1440 WHERE app_user = p_user;
        UPDATE teacher_device SET expires_at = expires_at - p_minutes / 1440, used_at = used_at - p_minutes / 1440 WHERE app_user = p_user;
        UPDATE teacher_start  SET expires_at = expires_at - p_minutes / 1440 WHERE teacher_id IN (t1, t2);
    END later;
BEGIN
    SAVEPOINT before_tests;
    INSERT INTO teacher (full_name, username, email, phone_no)
    VALUES ('Zt One', 'zt.one', 'zt.one@stso.example.com', '012-000 0001') RETURNING teacher_id INTO t1;
    INSERT INTO teacher (full_name, username, email, phone_no)
    VALUES ('Zt Two', 'zt.two', 'zt.two@stso.example.com', '012-000 0002') RETURNING teacher_id INTO t2;
    SAVEPOINT with_teachers;

    DBMS_OUTPUT.PUT_LINE('--- The numbers of a phone app ---');
    -- RFC 6238, appendix B, for the key "12345678901234567890"
    FOR r IN (SELECT 59 AS secs, '287082' AS want FROM dual UNION ALL SELECT 1111111109, '081804' FROM dual UNION ALL
              SELECT 1111111111, '050471' FROM dual UNION ALL SELECT 1234567890, '005924' FROM dual UNION ALL
              SELECT 2000000000, '279037' FROM dual UNION ALL SELECT 20000000000, '353130' FROM dual) LOOP
        same('G01 the example of the standard for second ' || r.secs,
             stso_guard.totp('3132333435363738393031323334353637383930', FLOOR(r.secs / 30)), r.want);
    END LOOP;
    same('G02 the key as a phone app wants it', stso_guard.base32('3132333435363738393031323334353637383930'), 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    yes('G03 the clock: steps of 30 seconds since 1970', stso_guard.step_now BETWEEN 59000000 AND 100000000);

    DBMS_OUTPUT.PUT_LINE(CHR(10) || '--- Start codes ---');
    same('G04 a new account starts with a start code', stso_guard.state_of(c_a, 'S1'), 'start');
    stso_guard.sign_in(c_a, 'S1', '123456', '0', NULL, tok, err);
    same('G05 and nothing else gets it in', err, 'Type your start code first.');
    stso_guard.make_start(t1, 'ZT', code, until_);
    yes('G06 a start code is easy to read out', REGEXP_LIKE(code, '^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$'));
    SELECT COUNT(*) INTO n FROM teacher_start WHERE teacher_id = t1 AND INSTR(code_hash, REPLACE(code, '-')) = 0 AND LENGTH(code_hash) = 64;
    same('G07 only a hash of it is kept', n, 1);
    stso_guard.use_start(c_a, 'S1', LOWER(REPLACE(code, '-', ' ')), err);
    same('G08 it works in small letters and with a space', err || stso_guard.state_of(c_a, 'S1'), 'setup');
    same('G09 only in this session', stso_guard.state_of(c_a, 'S2'), 'start');
    stso_guard.use_start(c_a, 'S2', code, err);
    same('G10 again, when the page was closed half way', err || stso_guard.state_of(c_a, 'S2'), 'setup');
    same('G11 and then the first page is out', stso_guard.state_of(c_a, 'S1'), 'start');
    again;

    stso_guard.make_start(t1, 'ZT', code, until_);
    stso_guard.make_start(t1, 'ZT', code2, until_);
    stso_guard.use_start(c_a, 'S1', code, err);
    yes('G12 a new start code replaces the one before', err LIKE 'That code is not right.%');
    stso_guard.use_start(c_a, 'S1', code2, err);
    same('G13 the new one works', err, NULL);
    again;

    stso_guard.make_start(t1, 'ZT', code, until_);
    later(c_a, 8 * 1440);
    stso_guard.use_start(c_a, 'S1', code, err);
    yes('G14 after 7 days it does not work any more', err LIKE 'That code is not right.%');
    again;

    stso_guard.make_start(t2, 'ZT', code, until_);
    stso_guard.use_start(c_a, 'S1', code, err);
    same('G15 the account of one teacher does not take the start code of another', err,
         'This account belongs to Zt One. Sign out, and sign in with your own account to use that code.');
    stso_guard.use_start('ZT.OTHER@GMAIL.EXAMPLE.COM', 'S1', code, err);
    same('G16 an account that nobody knows yet does', err, NULL);
    again;

    ready(c_a, t1, 'S1');
    stso_guard.make_start(t2, 'ZT', code, until_);
    stso_guard.use_start(c_a, 'S1', code, err);
    yes('G17 also not after the set-up', err LIKE 'This account belongs to Zt One.%' AND stso_guard.state_of(c_a, 'S1') = 'in');
    again;

    FOR i IN 1 .. 5 LOOP stso_guard.use_start(c_a, 'S1', c_wrong, err); END LOOP;
    same('G18 five wrong start codes lock for 15 minutes', err, 'Too many wrong tries. Try again in 15 minutes.');
    stso_guard.make_start(t1, 'ZT', code, until_);
    stso_guard.use_start(c_a, 'S1', code, err);
    yes('G19 and then the right one has to wait too', err LIKE 'Too many wrong tries.%' AND stso_guard.state_of(c_a, 'S1') = 'start');
    later(c_a, 15);
    stso_guard.use_start(c_a, 'S1', code, err);
    same('G20 after that it works', err, NULL);
    again;

    DBMS_OUTPUT.PUT_LINE(CHR(10) || '--- Printed codes ---');
    ready(c_a, t1, 'S1');
    SELECT COUNT(*) INTO n FROM teacher_start WHERE teacher_id = t1;
    same('G21 when the set-up is finished the start code is gone', n, 0);
    same('G22 a page has 20 codes', codes.COUNT, 20);
    SELECT COUNT(*) INTO n FROM teacher_code WHERE app_user = c_a AND LENGTH(code_hash) = 64 AND code_hash NOT LIKE '%' || REPLACE(codes(2), '-') || '%';
    same('G23 only hashes of them are kept', n, 20);
    same('G24 another session has to type a code', stso_guard.state_of(c_a, 'S2'), 'code');
    stso_guard.sign_in(c_a, 'S2', codes(1), '0', NULL, tok, err);
    same('G25 a code works once', err || ' ' || stso_guard.state_of(c_a, 'S2'), 'That code was used already. Take the next one. code');
    SELECT failed_count INTO n FROM teacher_access WHERE app_user = c_a;
    same('G26 and that does not count as a wrong try', n, 0);
    stso_guard.sign_in(c_a, 'S2', ' ' || LOWER(REPLACE(codes(2), '-')) || ' ', '0', NULL, tok, err);
    same('G27 the next one lets this session in', err || stso_guard.state_of(c_a, 'S2'), 'in');
    same('G28 not another account with the same session number', stso_guard.state_of(c_b, 'S2'), 'start');
    code := codes(3);
    codes := stso_guard.new_codes(c_a, 10);
    stso_guard.sign_in(c_a, 'S3', code, '0', NULL, tok, err);
    yes('G29 new codes stop the old page', err LIKE 'That code is not right.%' AND codes.COUNT = 10);
    again;

    DBMS_OUTPUT.PUT_LINE(CHR(10) || '--- A phone app ---');
    stso_guard.make_start(t1, 'ZT', code, until_);
    stso_guard.use_start(c_a, 'S1', code, err);
    stso_guard.keep_key(c_a, '123456', err);
    same('G30 no key without scanning first', err, 'Start again: scan the square with your phone first.');
    words := stso_guard.new_key(c_a);
    yes('G31 the key for the phone', REGEXP_LIKE(words, '^[A-Z2-7]{32}$'));
    SELECT new_key INTO tok FROM teacher_access WHERE app_user = c_a;
    same('G32 is the one that is kept', stso_guard.base32(tok), words);
    stso_guard.keep_key(c_a, CASE stso_guard.totp(tok, stso_guard.step_now) WHEN '000000' THEN '000001' ELSE '000000' END, err);
    yes('G33 the phone has to show the right numbers first', err LIKE 'Those 6 numbers do not match.%');
    n := stso_guard.step_now;
    stso_guard.keep_key(c_a, stso_guard.totp(tok, n), err);
    same('G34 then it is connected', err, NULL);
    code := stso_guard.totp(tok, n);
    stso_guard.sign_in(c_a, 'S1', code, '0', NULL, tok2, err);
    same('G35 the same numbers do not work twice', err, 'That code was used already. Wait until your phone shows the next one.');
    stso_guard.sign_in(c_a, 'S1', stso_guard.totp(tok, n + 1), '0', NULL, tok2, err);
    same('G36 the next ones do', err || stso_guard.state_of(c_a, 'S1'), 'in');
    stso_guard.sign_in(c_a, 'S2', stso_guard.totp(tok, n - 5), '0', NULL, tok2, err);
    yes('G37 old ones do not', err LIKE 'That code is not right.%');
    stso_guard.sign_in(c_a, 'S2', stso_guard.totp(tok, n + 9), '0', NULL, tok2, err);
    yes('G38 nor those of later', err LIKE 'That code is not right.%');
    again;

    DBMS_OUTPUT.PUT_LINE(CHR(10) || '--- Wrong codes ---');
    ready(c_a, t1, 'S1');
    wrong(c_a, 4);
    same('G39 a warning before the last try', err, 'That code is not right. Check it and try again. One more wrong code, and you have to wait 15 minutes.');
    wrong(c_a, 1);
    same('G40 the fifth locks for 15 minutes', err, 'Too many wrong tries. Try again in 15 minutes.');
    stso_guard.sign_in(c_a, 'S2', codes(2), '0', NULL, tok, err);
    yes('G41 also for the right code', err LIKE 'Too many wrong tries.%' AND stso_guard.state_of(c_a, 'S2') = 'code');
    same('G42 who is in already can go on', stso_guard.state_of(c_a, 'S1'), 'in');
    later(c_a, 15);
    wrong(c_a, 5);
    same('G43 the second time on one day for an hour', err, 'Too many wrong tries. Try again in 60 minutes.');
    later(c_a, 60);
    wrong(c_a, 5);
    yes('G44 after 15 in a row the account is blocked', err LIKE 'Too many wrong codes in a row. Ask another teacher%' AND stso_guard.state_of(c_a, 'S2') = 'start');
    stso_guard.sign_in(c_a, 'S2', codes(2), '0', NULL, tok, err);
    yes('G45 a right code does not help any more', err LIKE 'Too many wrong codes in a row.%');
    stso_guard.make_start(t1, 'ZT', code, until_);
    stso_guard.use_start(c_a, 'S2', code, err);
    same('G46 a new start code does, at once', err || stso_guard.state_of(c_a, 'S2'), 'setup');
    same('G47 and ends every other session', stso_guard.state_of(c_a, 'S1'), 'start');
    again;

    ready(c_a, t1, 'S1');
    wrong(c_a, 4);
    stso_guard.sign_in(c_a, 'S2', codes(2), '0', NULL, tok, err);
    wrong(c_a, 4);
    yes('G48 a right code starts the count again', err LIKE '%One more wrong code%');
    again;

    DBMS_OUTPUT.PUT_LINE(CHR(10) || '--- A remembered computer ---');
    ready(c_a, t1, 'S1');
    stso_guard.sign_in(c_a, 'S2', codes(2), '1', 'Firefox on <b>Windows</b>', tok, err);
    yes('G49 gets a key', REGEXP_LIKE(tok, '^[0-9A-F]{64}$'));
    SELECT COUNT(*), MAX(label) INTO n, words FROM teacher_device WHERE app_user = c_a AND token_hash <> tok;
    same('G50 only its hash is kept, and its name without HTML', n || ' ' || words, '1 Firefox on bWindowsb');
    stso_guard.device_in(c_a, 'S3', LOWER(tok), NULL, tok2, err);
    yes('G51 the key opens a new session without a code, and changes', err IS NULL AND stso_guard.state_of(c_a, 'S3') = 'in' AND tok2 <> tok);
    stso_guard.device_in(c_a, 'S4', tok, NULL, tok3, err);
    same('G52 the key before that works for one more minute, for a second tab', err || tok3 || stso_guard.state_of(c_a, 'S4'), 'in');
    later(c_a, 2);
    stso_guard.device_in(c_a, 'S5', tok, NULL, tok3, err);
    yes('G53 after that somebody has a copy: the computer is forgotten', err LIKE 'This computer is not remembered%' AND stso_guard.state_of(c_a, 'S5') = 'code');
    stso_guard.device_in(c_a, 'S5', tok2, NULL, tok, err);
    yes('G54 with its new key too', err LIKE 'This computer is not remembered%');
    SELECT COUNT(*) INTO n FROM activity_log WHERE app_user = c_a AND what = 'device_old';
    same('G55 and that is in the log', n, 1);
    again;

    ready(c_a, t1, 'S1');
    ready(c_b, t2, 'S1');
    stso_guard.sign_in(c_b, 'S2', codes(2), '1', NULL, tok, err);
    stso_guard.device_in(c_a, 'S3', tok, NULL, tok2, err);
    yes('G56 the key of one teacher does not open the account of another', err IS NOT NULL AND tok2 IS NULL AND stso_guard.state_of(c_a, 'S3') = 'code');
    later(c_b, 31 * 1440);
    stso_guard.device_in(c_b, 'S3', tok, NULL, tok2, err);
    yes('G57 after 30 days it does not work', err IS NOT NULL AND tok2 IS NULL);
    FOR r IN (SELECT 'x' AS bad FROM dual UNION ALL SELECT RPAD('Z', 64, 'Z') FROM dual UNION ALL SELECT NULL FROM dual
              UNION ALL SELECT ''' OR 1=1 --' FROM dual UNION ALL SELECT RPAD('A', 4000, 'A') FROM dual) LOOP
        stso_guard.device_in(c_b, 'S3', r.bad, NULL, tok2, err);
        yes('G58 something that is no key: ' || NVL(SUBSTR(r.bad, 1, 12), 'nothing'), err IS NOT NULL AND tok2 IS NULL AND stso_guard.state_of(c_b, 'S3') = 'code');
    END LOOP;
    again;

    ready(c_a, t1, 'S1');
    FOR i IN 2 .. 13 LOOP stso_guard.sign_in(c_a, 'S' || i, codes(i), '1', 'C' || i, tok, err); END LOOP;
    SELECT COUNT(*) INTO n FROM teacher_device WHERE app_user = c_a;
    same('G59 at most 10 computers are remembered', n, 10);
    again;

    DBMS_OUTPUT.PUT_LINE(CHR(10) || '--- How long it lasts, and taking it away ---');
    ready(c_a, t1, 'S1');
    later(c_a, 12 * 60);
    same('G60 after 12 hours a code again', stso_guard.state_of(c_a, 'S1'), 'code');
    again;
    stso_guard.make_start(t1, 'ZT', code, until_);
    stso_guard.use_start(c_a, 'S1', code, err);
    later(c_a, 60);
    same('G61 a set-up that was left open ends after an hour', stso_guard.state_of(c_a, 'S1'), 'start');
    again;

    ready(c_a, t1, 'S1');
    stso_guard.fresh_code(c_a, c_wrong, err);
    yes('G62 a wrong code before something important', err LIKE 'That code is not right.%');
    stso_guard.fresh_code(c_a, codes(5), err);
    same('G63 a right one', err, NULL);
    stso_guard.fresh_code(c_a, codes(5), err);
    yes('G64 once', err LIKE 'That code was used already.%');
    stso_guard.turn_off(t1);
    same('G65 a teacher who is turned off is out at once', stso_guard.state_of(c_a, 'S1'), 'start');
    SELECT COUNT(*) INTO n FROM teacher_code WHERE app_user = c_a;
    same('G66 and has no codes left', n, 0);
    again;

    ready(c_a, t1, 'S1');
    stso_guard.make_start(t1, 'ZT', code, until_);
    stso_guard.use_start('ZT.ONE.NEW@STSO.EXAMPLE.COM', 'S7', code, err);
    same('G67 a teacher with a new account leaves the old one', err || stso_guard.state_of(c_a, 'S1'), 'start');
    again;

    ready(c_a, t1, 'S1');
    DELETE FROM teacher WHERE teacher_id = t1;
    same('G68 a teacher who is taken off the list is out', stso_guard.state_of(c_a, 'S1'), 'start');
    again;

    DBMS_OUTPUT.PUT_LINE(CHR(10) || '--- The two logs ---');
    ready(c_a, t1, 'S1');
    SELECT LISTAGG(what, ' ') WITHIN GROUP (ORDER BY log_id) INTO words FROM activity_log WHERE app_user = c_a;
    same('G69 the activity log has every step', words, 'in_start codes_new in_code');
    SELECT MAX(who) INTO words FROM activity_log WHERE app_user = c_a AND what = 'in_code';
    same('G70 with the name of the teacher', words, 'Zt One');
    BEGIN
        UPDATE activity_log SET who = 'Somebody else' WHERE app_user = c_a;
        n := SQL%ROWCOUNT;
    EXCEPTION
        WHEN OTHERS THEN n := -1;
    END;
    same('G71 nobody can change a line', n, -1);
    BEGIN
        DELETE FROM activity_log WHERE app_user = c_a;
        n := SQL%ROWCOUNT;
    EXCEPTION
        WHEN OTHERS THEN n := -1;
    END;
    same('G72 or take one out', n, -1);
    ROLLBACK TO before_tests;

    n := stso_log.error('zt', -1, 'ORA-00001: (''990101-08-1234'', ''Zt One'') and 990101081234, in one' || CHR(10) || 'second line', NULL);
    SELECT MAX(l.words) INTO words FROM error_log l WHERE l.error_id = n;
    same('G73 the error log leaves the values of a row out', words, 'ORA-00001: (''...'', ''...'') and ..., in one');
    DELETE FROM error_log WHERE place = 'zt';
    COMMIT;   -- only this: everything else was rolled back

    DBMS_OUTPUT.PUT_LINE(CHR(10) || 'Result: ' || g_pass || ' passed, ' || g_fail || ' failed');
EXCEPTION
    WHEN OTHERS THEN
        ROLLBACK;
        DBMS_OUTPUT.PUT_LINE('FAIL  stopped: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE);
END;
/
