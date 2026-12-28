-- =====================================================================
-- STSO Inventory & Loan Database
-- 14_login_tests.sql  (testing the student sign-in, optional)
--
-- Tests stso_auth (13_student_login.sql): the password hash, the teachers'
-- login buttons, sign-in, lockout, sessions and the borrowing form for a
-- signed-in member. Not part of run_all.sql, because it needs 13.
-- No ORDS calls. Run after 13_student_login.sql on the sample data
-- (04_sample_data.sql), with server output on.
-- Every test runs inside a savepoint and is rolled back. Nothing here
-- commits: the api_* functions that commit are only called on paths that
-- return before their COMMIT (401/403), or not at all.
--
-- Sample members used: 1 Lim Jia Hui (5 Bestari, President, holds 2 instruments,
--                        request 12 pending)
--                      4 Muhammad Haziq bin Rahman (no committee post)
--                      8 Priya a/p Raj Kumar (no committee post, no loans)
-- Test logins use emails starting with zt. and are always rolled back.
-- Hashes use 200 rounds here to keep the run short; L39 checks the real default.
-- Expected result: all tests PASS.
-- =====================================================================
SET SERVEROUTPUT ON

DECLARE
    g_pass PLS_INTEGER := 0;
    g_fail PLS_INTEGER := 0;

    -- Shared declarations for every test block. Each test adds only its BEGIN ... END.
    c_decl CONSTANT VARCHAR2(32767) := q'~
DECLARE
    em    VARCHAR2(40) := 'zt.priya@moe-dl.edu.my';
    pw    VARCHAR2(40) := 'cello strings 9';
    st    PLS_INTEGER;
    t     VARCHAR2(64);
    t2    VARCHAR2(64);
    t3    VARCHAR2(64);
    m     NUMBER;
    e     DATE;
    e2    DATE;
    mc    VARCHAR2(1);
    ls    NUMBER;
    err   VARCHAR2(400);
    tmp   VARCHAR2(9);
    tmp2  VARCHAR2(9);
    te    DATE;
    n     NUMBER;
    n0    NUMBER;
    l     NUMBER;
    d     DATE;
    c     VARCHAR2(20);
    j     CLOB;
    a     member_account%ROWTYPE;
    now_d DATE := stso_auth.now_myt;

    PROCEDURE fail (p_why IN VARCHAR2) IS
    BEGIN
        RAISE_APPLICATION_ERROR(-20999, p_why);
    END fail;

    -- start without any test login. forget is saved for good, unlike the rest: it only
    -- clears the count of wrong tries of the made-up emails here.
    PROCEDURE fresh IS
    BEGIN
        DELETE FROM member_account WHERE member_id IN (1, 4, 8) OR email LIKE 'zt.%';
        stso_secure.forget('login', 'zt.priya@moe-dl.edu.my');
        stso_secure.forget('login', 'zt.nobody@moe-dl.edu.my');
        stso_secure.forget('login', 'not an email');
    END fresh;

    -- a new login, signed in once with its temporary password: token t (remember on)
    PROCEDURE new_login (p_member IN NUMBER DEFAULT 8, p_email IN VARCHAR2 DEFAULT 'zt.priya@moe-dl.edu.my') IS
    BEGIN
        fresh;
        em := p_email;
        stso_auth.create_login(p_member, em, 'zt_test', tmp, te);
        stso_auth.login(em, tmp, '1', st, t, m, e, mc, ls, err);
        IF st <> 200 OR NVL(mc, '-') <> 'Y' THEN
            fail('first sign-in failed: ' || st || ' ' || err);
        END IF;
    END new_login;

    -- the same, after choosing the own password pw: token t is the new session
    PROCEDURE active_login (p_member IN NUMBER DEFAULT 8, p_email IN VARCHAR2 DEFAULT 'zt.priya@moe-dl.edu.my') IS
    BEGIN
        new_login(p_member, p_email);
        stso_auth.change_password(t, tmp, pw, st, t3, m, e, err);
        IF st <> 200 THEN
            fail('password change failed: ' || st || ' ' || err);
        END IF;
        t := t3;
    END active_login;

    -- one sign-in with the test email; the answer is in st, t2, mc, ls and err
    PROCEDURE attempt (p_password IN VARCHAR2) IS
    BEGIN
        stso_auth.login(em, p_password, '0', st, t2, m, e2, mc, ls, err);
    END attempt;

    -- the JSON body that write_result sends for the last api_* call
    FUNCTION last_json RETURN CLOB IS
        v CLOB;
    BEGIN
        APEX_JSON.INITIALIZE_CLOB_OUTPUT;
        stso_auth.write_result;
        v := APEX_JSON.GET_CLOB_OUTPUT;
        APEX_JSON.FREE_OUTPUT;
        RETURN v;
    END last_json;

    -- a lendable instrument that nobody holds
    FUNCTION free_code RETURN VARCHAR2 IS
        v VARCHAR2(20);
    BEGIN
        SELECT MIN(i.instrument_code) INTO v
          FROM instrument i
         WHERE i.condition_grade IN ('Good', 'Fair')
           AND NOT EXISTS (SELECT 1 FROM v_open_items o WHERE o.instrument_code = i.instrument_code);
        RETURN v;
    END free_code;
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
    stso_auth.g_test_rounds := 200;
    DBMS_OUTPUT.PUT_LINE('DBMS_CRYPTO usable: ' || stso_auth.crypto_available
                         || '  (default rounds outside tests: '
                         || stso_auth.default_rounds || ')');

    -- Known answers from Python: hashlib.pbkdf2_hmac('sha256', P, S, c, 32).hex()
    DBMS_OUTPUT.PUT_LINE(CHR(10) || '--- PBKDF2-HMAC-SHA256 known answers ---');

    expect_ok('L01 RFC 7914 vector (P=passwd, S=salt, c=1), default and DBMS_CRYPTO paths',
        q'~BEGIN
               IF stso_auth.pbkdf2_hex('passwd', '73616C74', 1)
                  <> '55AC046E56E3089FEC1691C22544B605F94185216DDE0465E68B9D57C20DACBC' THEN
                   RAISE_APPLICATION_ERROR(-20999, 'default path wrong');
               END IF;
               IF stso_auth.crypto_available = 'Y'
                  AND stso_auth.pbkdf2_hex('passwd', '73616C74', 1, 'CRYPTO')
                      <> '55AC046E56E3089FEC1691C22544B605F94185216DDE0465E68B9D57C20DACBC' THEN
                   RAISE_APPLICATION_ERROR(-20999, 'DBMS_CRYPTO path wrong');
               END IF;
           END;~');

    expect_ok('L02 RFC 7914 vector on the portable STANDARD_HASH path',
        q'~BEGIN
               IF stso_auth.pbkdf2_hex('passwd', '73616C74', 1, 'PORTABLE')
                  <> '55AC046E56E3089FEC1691C22544B605F94185216DDE0465E68B9D57C20DACBC' THEN
                   RAISE_APPLICATION_ERROR(-20999, 'portable path wrong');
               END IF;
           END;~');

    expect_ok('L03 P=password, S=salt, c=2 and c=1000 on both paths',
        q'~BEGIN
               IF stso_auth.pbkdf2_hex('password', '73616C74', 2)
                  <> 'AE4D0C95AF6B46D32D0ADFF928F06DD02A303F8EF3C251DFD6E2D85A95474C43'
                  OR stso_auth.pbkdf2_hex('password', '73616C74', 2, 'PORTABLE')
                  <> 'AE4D0C95AF6B46D32D0ADFF928F06DD02A303F8EF3C251DFD6E2D85A95474C43' THEN
                   RAISE_APPLICATION_ERROR(-20999, 'c=2 wrong');
               END IF;
               IF stso_auth.pbkdf2_hex('password', '73616C74', 1000)
                  <> '632C2812E46D4604102BA7618E9D6D7D2F8128F6266B4A03264D2A0460B7DCB3'
                  OR stso_auth.pbkdf2_hex('password', '73616C74', 1000, 'PORTABLE')
                  <> '632C2812E46D4604102BA7618E9D6D7D2F8128F6266B4A03264D2A0460B7DCB3' THEN
                   RAISE_APPLICATION_ERROR(-20999, 'c=1000 wrong');
               END IF;
           END;~');

    expect_ok('L04 keys of exactly 64 bytes and of 100 bytes (hashed first) on both paths',
        q'~BEGIN
               IF stso_auth.pbkdf2_hex(RPAD('A', 64, 'A'), '73616C74', 2)
                  <> 'B3801ECE32064B507056E093D2A711546D43C7979F60214B3D360A00132978E7'
                  OR stso_auth.pbkdf2_hex(RPAD('A', 64, 'A'), '73616C74', 2, 'PORTABLE')
                  <> 'B3801ECE32064B507056E093D2A711546D43C7979F60214B3D360A00132978E7' THEN
                   RAISE_APPLICATION_ERROR(-20999, '64-byte key wrong');
               END IF;
               IF stso_auth.pbkdf2_hex(RPAD('stso-', 100, 'stso-'), '000102030405060708090A0B0C0D0E0F', 3)
                  <> '500255A804831B398EAA8BC4EB8DD52EC9448395C4888E0C0C6C0D8AFD8939FA'
                  OR stso_auth.pbkdf2_hex(RPAD('stso-', 100, 'stso-'), '000102030405060708090A0B0C0D0E0F', 3, 'PORTABLE')
                  <> '500255A804831B398EAA8BC4EB8DD52EC9448395C4888E0C0C6C0D8AFD8939FA' THEN
                   RAISE_APPLICATION_ERROR(-20999, '100-byte key wrong');
               END IF;
           END;~');

    expect_ok('L05 a temporary password with a 16-byte salt, c=5, on both paths',
        q'~BEGIN
               IF stso_auth.pbkdf2_hex('KM7Q4RTP', '00112233445566778899AABBCCDDEEFF', 5)
                  <> '2352F64A16ABDE0702C2B5386EEEFC320BFD4B49289BAAA28FD285B8138099D7'
                  OR stso_auth.pbkdf2_hex('KM7Q4RTP', '00112233445566778899AABBCCDDEEFF', 5, 'PORTABLE')
                  <> '2352F64A16ABDE0702C2B5386EEEFC320BFD4B49289BAAA28FD285B8138099D7' THEN
                   RAISE_APPLICATION_ERROR(-20999, 'temporary password vector wrong');
               END IF;
           END;~');

    DBMS_OUTPUT.PUT_LINE(CHR(10) || '--- Teachers create logins ---');

    expect_ok('L06 a new login: email in lower case, temporary password XXXX-XXXX for 7 days, only its hash kept',
        c_decl || q'~BEGIN
               fresh;
               stso_auth.create_login(8, '  ZT.Priya@MOE-DL.edu.my ', 'zt_teacher', tmp, te);
               SELECT * INTO a FROM member_account WHERE member_id = 8;
               IF a.email <> 'zt.priya@moe-dl.edu.my' THEN fail('email not cleaned: ' || a.email); END IF;
               IF NOT REGEXP_LIKE(tmp, '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}$', 'c') THEN
                   fail('bad temporary password ' || tmp);
               END IF;
               IF a.must_change <> 'Y' OR a.created_by <> 'zt_teacher' OR a.failed_count <> 0 THEN
                   fail('wrong account state');
               END IF;
               IF LENGTH(a.pw_hash) <> 64 OR LENGTH(a.pw_salt) <> 32 OR INSTR(a.pw_hash, REPLACE(tmp, '-')) > 0
                  OR a.pw_rounds <> stso_auth.default_rounds THEN
                   fail('password not hashed as expected');
               END IF;
               IF ABS(a.temp_expires - (now_d + 7)) > 2/1440 OR TRUNC(te) <> TRUNC(a.temp_expires) THEN
                   fail('temporary password not valid for 7 days');
               END IF;
           END;~');

    expect_error('L07 an email outside @moe-dl.edu.my is refused', -20302,
        c_decl || q'~BEGIN
               fresh;
               stso_auth.create_login(8, 'zt.priya@gmail.com', 'zt_teacher', tmp, te);
           END;~');

    expect_error('L08 a look-alike domain is refused', -20302,
        c_decl || q'~BEGIN
               fresh;
               stso_auth.create_login(8, 'zt.priya@moe-dl.edu.my.example.com', 'zt_teacher', tmp, te);
           END;~');

    expect_error('L09 the table itself refuses an upper-case email', -2290,
        c_decl || q'~BEGIN
               fresh;
               INSERT INTO member_account (member_id, email, pw_salt, pw_hash, pw_rounds, must_change, created_at)
               VALUES (8, 'ZT.Priya@moe-dl.edu.my', 'AA', 'BB', 1, 'Y', stso_auth.now_myt);
           END;~');

    expect_error('L10 one email cannot belong to two members', -20303,
        c_decl || q'~BEGIN
               fresh;
               stso_auth.create_login(8, 'zt.priya@moe-dl.edu.my', 'zt_teacher', tmp, te);
               stso_auth.create_login(4, 'ZT.PRIYA@moe-dl.edu.my', 'zt_teacher', tmp2, te);
           END;~');

    expect_error('L11 a member with a login cannot get a second one (use Reset password)', -20304,
        c_decl || q'~BEGIN
               fresh;
               stso_auth.create_login(8, 'zt.priya@moe-dl.edu.my', 'zt_teacher', tmp, te);
               stso_auth.create_login(8, 'zt.priya2@moe-dl.edu.my', 'zt_teacher', tmp2, te);
           END;~');

    expect_error('L12 a member who is not on the list gets no login', -20301,
        c_decl || q'~BEGIN
               fresh;
               stso_auth.create_login(999999, 'zt.ghost@moe-dl.edu.my', 'zt_teacher', tmp, te);
           END;~');

    DBMS_OUTPUT.PUT_LINE(CHR(10) || '--- First sign-in and choosing a password ---');

    expect_ok('L13 the temporary password works in any case, with a space or no hyphen; only the token hash is kept',
        c_decl || q'~BEGIN
               fresh;
               stso_auth.create_login(8, em, 'zt_teacher', tmp, te);
               stso_auth.login(' ZT.Priya@moe-dl.edu.my', LOWER(REPLACE(tmp, '-', ' ')), '1', st, t, m, e, mc, ls, err);
               IF st <> 200 OR m <> 8 OR mc <> 'Y' OR NOT REGEXP_LIKE(t, '^[0-9A-F]{64}$') THEN
                   fail('lower case with a space refused: ' || st || ' ' || err);
               END IF;
               stso_auth.login(em, REPLACE(tmp, '-'), '0', st, t2, m, e2, mc, ls, err);
               IF st <> 200 THEN fail('without hyphen refused: ' || err); END IF;
               SELECT COUNT(*) INTO n FROM member_session WHERE token_hash IN (t, t2);
               IF n > 0 THEN fail('raw token stored'); END IF;
               SELECT COUNT(*) INTO n FROM member_session WHERE member_id = 8;
               IF n <> 2 THEN fail('expected 2 sessions, found ' || n); END IF;
           END;~');

    expect_ok('L14 while on the temporary password, data, requests and receipts answer 403 must_change',
        c_decl || q'~BEGIN
               new_login;
               IF stso_auth.session_status(t) <> 403 OR stso_auth.session_member(t) IS NOT NULL
                  OR stso_auth.session_member(t, 'Y') <> 8 THEN
                   fail('session not limited');
               END IF;
               IF stso_auth.api_data(t) <> 403 THEN fail('me/data not blocked'); END IF;
               j := last_json;
               IF NOT REGEXP_LIKE(j, '"must_change"\s*:\s*true') OR REGEXP_LIKE(j, '"ok"\s*:\s*true')
                  OR INSTR(j, '"stock"') > 0 THEN
                   fail('wrong 403 body: ' || DBMS_LOB.SUBSTR(j, 200, 1));
               END IF;
               IF stso_auth.api_request(t, free_code, TO_CHAR(ADD_MONTHS(now_d, 2), 'YYYY-MM'), NULL) <> 403
                  OR stso_auth.api_payment_proof(t, '7', '10', 'x', 'x') <> 403 THEN
                   fail('me/request or me/payment-proof not blocked');
               END IF;
           END;~');

    expect_ok('L15 a new password must be 12-64 characters, not the temporary one, not the email, not an easy guess',
        c_decl || q'~BEGIN
               new_login;
               stso_auth.change_password(t, tmp, 'short one', st, t3, m, e, err);
               IF st <> 400 OR err NOT LIKE '%12 to 64%' THEN fail('too short accepted: ' || err); END IF;
               stso_auth.change_password(t, tmp, RPAD('x', 65, 'x'), st, t3, m, e, err);
               IF st <> 400 OR err NOT LIKE '%12 to 64%' THEN fail('too long accepted: ' || err); END IF;
               stso_auth.change_password(t, tmp, 'Orchestra2027!', st, t3, m, e, err);
               IF st <> 400 OR err NOT LIKE '%too easy%' THEN fail('a listed word accepted: ' || err); END IF;
               stso_auth.change_password(t, tmp, '1234567890123', st, t3, m, e, err);
               IF st <> 400 OR err NOT LIKE '%words%' THEN fail('only numbers accepted: ' || err); END IF;
               stso_auth.change_password(t, tmp, 'abababababab', st, t3, m, e, err);
               IF st <> 400 OR err NOT LIKE '%too easy%' THEN fail('a repeated pattern accepted: ' || err); END IF;
               stso_auth.change_password(t, tmp, 'my zt.priya pass', st, t3, m, e, err);
               IF st <> 400 OR err NOT LIKE '%email%' THEN fail('the email inside accepted: ' || err); END IF;
               -- spaced out to pass the length rule; spaces and hyphens are ignored when compared
               stso_auth.change_password(t, tmp, REGEXP_REPLACE(LOWER(REPLACE(tmp, '-')), '(.)', '\1 '), st, t3, m, e, err);
               IF st <> 400 OR err NOT LIKE '%temporary password%' THEN fail('temporary password reused: ' || err); END IF;
               stso_auth.change_password(t, tmp, 'ZT.PRIYA@MOE-DL.EDU.MY', st, t3, m, e, err);
               IF st <> 400 OR err NOT LIKE '%email%' THEN fail('email as password accepted: ' || err); END IF;
               SELECT * INTO a FROM member_account WHERE member_id = 8;
               IF a.must_change <> 'Y' OR a.failed_count <> 0 OR t3 IS NOT NULL THEN
                   fail('a refused change changed something');
               END IF;
           END;~');

    expect_ok('L16 a wrong current password is refused and counts towards the lockout',
        c_decl || q'~BEGIN
               new_login;
               stso_auth.change_password(t, 'WRONG-PASS', 'a good password', st, t3, m, e, err);
               SELECT failed_count INTO n FROM member_account WHERE member_id = 8;
               IF st <> 400 OR err <> 'Your current password is wrong.' OR n <> 1 THEN
                   fail('wrong current password: ' || st || ' ' || err || ' count ' || n);
               END IF;
           END;~');

    expect_ok('L17 changing the password ends every other session; the new one keeps remember; own password is exact',
        c_decl || q'~BEGIN
               new_login;                                         -- t: remember on
               stso_auth.login(em, tmp, '0', st, t2, m, e2, mc, ls, err);
               stso_auth.change_password(t, tmp, pw, st, t3, m, e, err);
               IF st <> 200 OR t3 IS NULL OR t3 = t THEN fail('change refused: ' || err); END IF;
               IF stso_auth.session_status(t) <> 401 OR stso_auth.session_status(t2) <> 401 THEN
                   fail('old sessions survived');
               END IF;
               IF stso_auth.session_status(t3) <> 200 OR stso_auth.session_member(t3) <> 8 THEN
                   fail('new session not valid');
               END IF;
               IF e < now_d + 29 THEN fail('remember setting not kept'); END IF;
               SELECT * INTO a FROM member_account WHERE member_id = 8;
               IF a.must_change <> 'N' OR a.temp_expires IS NOT NULL THEN fail('still on the temporary password'); END IF;
               attempt(tmp);
               IF st <> 401 THEN fail('temporary password still works'); END IF;
               attempt(UPPER(pw));
               IF st <> 401 THEN fail('own password is not case-sensitive'); END IF;
               attempt(pw);
               IF st <> 200 OR mc <> 'N' THEN fail('own password refused: ' || err); END IF;
           END;~');

    DBMS_OUTPUT.PUT_LINE(CHR(10) || '--- Wrong passwords and lockout ---');

    expect_ok('L18 wrong passwords answer 401 and are counted; a correct sign-in sets the count to 0',
        c_decl || q'~BEGIN
               active_login;
               FOR k IN 1 .. 4 LOOP
                   attempt('wrong password');
                   IF st <> 401 OR err <> 'Email or password is wrong.' OR t2 IS NOT NULL THEN
                       fail('try ' || k || ': ' || st || ' ' || err);
                   END IF;
               END LOOP;
               SELECT failed_count INTO n FROM member_account WHERE member_id = 8;
               IF n <> 4 THEN fail('count is ' || n); END IF;
               attempt(pw);
               SELECT failed_count INTO n FROM member_account WHERE member_id = 8;
               IF st <> 200 OR n <> 0 THEN fail('count not cleared'); END IF;
           END;~');

    expect_ok('L19 the 5th wrong password locks for 15 minutes, even against the right password',
        c_decl || q'~BEGIN
               active_login;
               FOR k IN 1 .. 5 LOOP
                   attempt('wrong password');
               END LOOP;
               IF st <> 423 OR ls <> 900 OR err <> 'Too many wrong tries. Try again in 15 minutes.' THEN
                   fail('not locked: ' || st || ' ' || ls || ' ' || err);
               END IF;
               attempt(pw);
               IF st <> 423 OR ls NOT BETWEEN 840 AND 900 OR t2 IS NOT NULL THEN
                   fail('right password got in while locked: ' || st || ' ' || ls);
               END IF;
               SELECT * INTO a FROM member_account WHERE member_id = 8;
               IF ABS(a.locked_until - (now_d + 15/1440)) > 1/1440 OR a.lock_count <> 1 OR a.lock_day <> TRUNC(now_d) THEN
                   fail('lock not recorded');
               END IF;
           END;~');

    expect_ok('L20 a second lock on the same MYT day lasts 60 minutes',
        c_decl || q'~BEGIN
               active_login;
               FOR k IN 1 .. 5 LOOP attempt('wrong password'); END LOOP;
               UPDATE member_account SET locked_until = stso_auth.now_myt - 1/1440 WHERE member_id = 8;
               FOR k IN 1 .. 4 LOOP
                   attempt('wrong password');
                   IF st <> 401 THEN fail('try ' || k || ' after the lock: ' || st); END IF;
               END LOOP;
               attempt('wrong password');
               IF st <> 423 OR ls <> 3600 OR err <> 'Too many wrong tries. Try again in 60 minutes.' THEN
                   fail('second lock: ' || st || ' ' || ls || ' ' || err);
               END IF;
               SELECT lock_count INTO n FROM member_account WHERE member_id = 8;
               IF n <> 2 THEN fail('lock_count ' || n); END IF;
           END;~');

    expect_ok('L21 a lock on a new day is 15 minutes again',
        c_decl || q'~BEGIN
               active_login;
               FOR k IN 1 .. 5 LOOP attempt('wrong password'); END LOOP;
               UPDATE member_account
                  SET locked_until = stso_auth.now_myt - 1/1440, lock_day = TRUNC(stso_auth.now_myt) - 1
                WHERE member_id = 8;
               FOR k IN 1 .. 5 LOOP attempt('wrong password'); END LOOP;
               IF st <> 423 OR ls <> 900 THEN fail('expected 15 minutes, got ' || ls); END IF;
           END;~');

    expect_ok('L22 an unknown email gets the same 401 as a wrong password, after exactly one hash',
        c_decl || q'~BEGIN
               active_login;
               n0 := stso_auth.g_hash_calls;
               stso_auth.login('zt.nobody@moe-dl.edu.my', 'wrong password', '1', st, t2, m, e2, mc, ls, err);
               IF st <> 401 OR err <> 'Email or password is wrong.' OR t2 IS NOT NULL OR m IS NOT NULL
                  OR stso_auth.g_hash_calls - n0 <> 1 THEN
                   fail('unknown email: ' || st || ' ' || err || ' hashes ' || (stso_auth.g_hash_calls - n0));
               END IF;
               n0 := stso_auth.g_hash_calls;
               attempt('wrong password');
               IF st <> 401 OR err <> 'Email or password is wrong.' OR stso_auth.g_hash_calls - n0 <> 1 THEN
                   fail('wrong password answered differently');
               END IF;
               n0 := stso_auth.g_hash_calls;
               stso_auth.login('not an email', 'x', '0', st, t2, m, e2, mc, ls, err);
               IF st <> 401 OR err <> 'Email or password is wrong.' OR stso_auth.g_hash_calls - n0 <> 1 THEN
                   fail('malformed email answered differently');
               END IF;
           END;~');

    expect_ok('L22b an unknown email locks after 5 tries like a real one, for 15 minutes and then for 60',
        c_decl || q'~BEGIN
               fresh;
               em := 'zt.nobody@moe-dl.edu.my';
               FOR k IN 1 .. 4 LOOP
                   attempt('wrong password');
                   IF st <> 401 OR ls IS NOT NULL THEN fail('try ' || k || ': ' || st); END IF;
               END LOOP;
               attempt('wrong password');
               IF st <> 423 OR ls <> 900 OR err <> 'Too many wrong tries. Try again in 15 minutes.' THEN
                   fail('5th try: ' || st || ' ' || ls || ' ' || err);
               END IF;
               attempt('wrong password');
               IF st <> 423 OR ls NOT BETWEEN 840 AND 900 THEN fail('while locked: ' || st || ' ' || ls); END IF;
               -- a turned-off login does the same
               active_login;
               stso_auth.disable_login(8);
               FOR k IN 1 .. 5 LOOP attempt(pw); END LOOP;
               IF st <> 423 OR ls <> 900 THEN fail('turned off: ' || st || ' ' || ls); END IF;
               fresh;
           END;~');

    expect_ok('L23 an expired temporary password answers 410; a wrong one still answers 401',
        c_decl || q'~BEGIN
               fresh;
               stso_auth.create_login(8, em, 'zt_teacher', tmp, te);
               UPDATE member_account SET temp_expires = stso_auth.now_myt - 1/1440 WHERE member_id = 8;
               attempt(tmp);
               IF st <> 410 OR t2 IS NOT NULL
                  OR err <> 'Your temporary password has expired. Ask an orchestra teacher for a new one.' THEN
                   fail('expired temporary password: ' || st || ' ' || err);
               END IF;
               attempt('WRONG-WRONG');
               IF st <> 401 THEN fail('wrong password on an expired login: ' || st); END IF;
           END;~');

    DBMS_OUTPUT.PUT_LINE(CHR(10) || '--- Teachers reset, unlock, change email, turn off ---');

    expect_ok('L24 a reset gives a new temporary password, clears the lock and ends sessions',
        c_decl || q'~BEGIN
               active_login;
               FOR k IN 1 .. 5 LOOP attempt('wrong password'); END LOOP;
               IF st <> 423 THEN fail('not locked first'); END IF;
               stso_auth.reset_password(8, tmp2, te);
               SELECT * INTO a FROM member_account WHERE member_id = 8;
               IF a.locked_until IS NOT NULL OR a.failed_count <> 0 OR a.lock_count <> 0 OR a.must_change <> 'Y'
                  OR ABS(a.temp_expires - (now_d + 7)) > 2/1440 THEN
                   fail('reset left the old state');
               END IF;
               IF stso_auth.session_status(t) <> 401 THEN fail('session survived the reset'); END IF;
               attempt(pw);
               IF st <> 401 THEN fail('old password still works'); END IF;
               attempt(LOWER(tmp2));
               IF st <> 200 OR mc <> 'Y' THEN fail('new temporary password refused: ' || err); END IF;
           END;~');

    expect_ok('L25 Unlock clears a lock without changing the password',
        c_decl || q'~BEGIN
               active_login;
               FOR k IN 1 .. 5 LOOP attempt('wrong password'); END LOOP;
               stso_auth.unlock_login(8);
               attempt(pw);
               IF st <> 200 THEN fail('still locked: ' || st || ' ' || err); END IF;
           END;~');

    expect_ok('L26 Turn off login refuses sign-in like a wrong password and ends sessions; Reset turns it back on',
        c_decl || q'~BEGIN
               active_login;
               stso_auth.disable_login(8);
               IF stso_auth.session_status(t) <> 401 OR stso_auth.session_member(t) IS NOT NULL THEN
                   fail('session survived');
               END IF;
               attempt(pw);
               SELECT failed_count INTO n FROM member_account WHERE member_id = 8;
               IF st <> 401 OR err <> 'Email or password is wrong.' OR n <> 0 THEN
                   fail('turned-off login: ' || st || ' ' || err);
               END IF;
               stso_auth.reset_password(8, tmp2, te);
               attempt(tmp2);
               IF st <> 200 THEN fail('reset did not turn the login back on: ' || err); END IF;
           END;~');

    expect_ok('L27 a new email is saved in lower case and ends the sessions',
        c_decl || q'~BEGIN
               active_login;
               stso_auth.change_email(8, ' ZT.Priya2@MOE-DL.EDU.MY');
               SELECT COUNT(*) INTO n FROM member_account WHERE member_id = 8 AND email = 'zt.priya2@moe-dl.edu.my';
               IF n <> 1 THEN fail('email not changed'); END IF;
               IF stso_auth.session_status(t) <> 401 THEN fail('session survived'); END IF;
               em := 'zt.priya2@moe-dl.edu.my';
               attempt(pw);
               IF st <> 200 THEN fail('new email refused: ' || err); END IF;
           END;~');

    expect_error('L28 a new email that another member uses is refused', -20303,
        c_decl || q'~BEGIN
               fresh;
               stso_auth.create_login(8, 'zt.priya@moe-dl.edu.my', 'zt_teacher', tmp, te);
               stso_auth.create_login(4, 'zt.haziq@moe-dl.edu.my', 'zt_teacher', tmp2, te);
               stso_auth.change_email(4, 'zt.priya@moe-dl.edu.my');
           END;~');

    expect_error('L29 Reset on a member without a login says to use Create login', -20305,
        c_decl || q'~BEGIN
               fresh;
               stso_auth.reset_password(4, tmp, te);
           END;~');

    DBMS_OUTPUT.PUT_LINE(CHR(10) || '--- Sessions and the committee flag ---');

    expect_ok('L30 sessions last 12 hours, or 30 days with remember; an expired session is refused',
        c_decl || q'~BEGIN
               active_login;
               attempt(pw);                                          -- remember 0
               IF ABS(e2 - (now_d + 12/24)) > 2/1440 THEN fail('not 12 hours'); END IF;
               stso_auth.login(em, pw, '1', st, t3, m, e, mc, ls, err);
               IF ABS(e - (now_d + 30)) > 2/1440 THEN fail('not 30 days'); END IF;
               SELECT COUNT(*) INTO n FROM member_session WHERE member_id = 8 AND remember = 'Y';
               IF n <> 2 THEN fail('remember not stored'); END IF;   -- t (kept from active_login) and t3
               UPDATE member_session SET expires_at = stso_auth.now_myt - 1/1440 WHERE member_id = 8 AND remember = 'N';
               IF stso_auth.session_status(t2) <> 401 THEN fail('expired session accepted'); END IF;
               IF stso_auth.session_status(t3) <> 200 THEN fail('valid session refused'); END IF;
           END;~');

    expect_ok('L31 signing out ends the session; made-up tokens are refused',
        c_decl || q'~BEGIN
               active_login;
               stso_auth.logout(LOWER(t));
               IF stso_auth.session_status(t) <> 401 THEN fail('still signed in'); END IF;
               stso_auth.logout('not a token');
               stso_auth.logout(NULL);
               IF stso_auth.session_status(RPAD('A', 64, 'B')) <> 401
                  OR stso_auth.session_status('x'' OR 1=1 --') <> 401
                  OR stso_auth.session_status(NULL) <> 401 THEN
                   fail('fake token accepted');
               END IF;
           END;~');

    expect_ok('L31b sign out everywhere ends every browser of this member and nobody else''s',
        c_decl || q'~BEGIN
               active_login;
               attempt(pw);
               t3 := t2;
               stso_auth.create_login(4, 'zt.haziq@moe-dl.edu.my', 'zt_teacher', tmp2, te);
               stso_auth.login('zt.haziq@moe-dl.edu.my', tmp2, '0', st, t2, m, e, mc, ls, err);
               stso_auth.logout(RPAD('A', 64, 'B'), '1');
               IF stso_auth.session_status(t) <> 200 THEN fail('a made-up token signed somebody out'); END IF;
               stso_auth.logout(t3, '1');
               IF stso_auth.session_status(t) <> 401 OR stso_auth.session_status(t3) <> 401 THEN fail('still signed in somewhere'); END IF;
               IF stso_auth.session_status(t2) <> 403 THEN fail('somebody else was signed out too'); END IF;
           END;~');

    expect_ok('L31c nobody is signed in on more than 10 browsers: the oldest one signs out',
        c_decl || q'~BEGIN
               active_login;
               UPDATE member_session SET created_at = created_at - 1 WHERE member_id = 8;
               FOR k IN 1 .. 9 LOOP attempt(pw); END LOOP;
               IF stso_auth.session_status(t) <> 200 THEN fail('signed out too early'); END IF;
               attempt(pw);
               SELECT COUNT(*) INTO n FROM member_session WHERE member_id = 8;
               IF stso_auth.session_status(t) <> 401 OR stso_auth.session_status(t2) <> 200 OR n <> 10 THEN fail(n || ' sessions'); END IF;
           END;~');

    expect_ok('L31d wrong tries are kept for the next sign-in to show, and then start at 0 again',
        c_decl || q'~BEGIN
               active_login;
               FOR k IN 1 .. 3 LOOP attempt('wrong password'); END LOOP;
               SELECT wrong_since INTO n FROM member_account WHERE member_id = 8;
               IF n <> 3 THEN fail('counted ' || n); END IF;
               attempt(pw);
               SELECT wrong_since INTO n FROM member_account WHERE member_id = 8;
               IF st <> 200 OR n <> 0 THEN fail('after a right one: ' || n); END IF;
           END;~');

    expect_ok('L32 committee = committee_post now: me/data adds holders and the register, and drops them at once',
        c_decl || q'~BEGIN
               active_login(1, 'zt.lim@moe-dl.edu.my');
               IF stso_auth.is_committee(1) <> 'Y' THEN fail('President is not committee'); END IF;
               IF stso_auth.api_data(t) <> 200 THEN fail('me/data refused'); END IF;
               j := last_json;
               IF NOT REGEXP_LIKE(j, '"committee"\s*:\s*true') OR NOT REGEXP_LIKE(j, '"post"\s*:\s*"President"')
                  OR INSTR(j, '"loans"') = 0 OR INSTR(j, '"holder_class"') = 0 OR INSTR(j, '"requests"') = 0
                  OR INSTR(j, '"summary"') = 0 OR INSTR(j, 'zt.lim@moe-dl.edu.my') = 0
                  OR INSTR(j, '"asset_value_rm"') = 0 OR INSTR(j, '"fees_collected_rm"') = 0 THEN
                   fail('committee body: ' || DBMS_LOB.SUBSTR(j, 300, 1));
               END IF;
               UPDATE member SET committee_post = NULL WHERE member_id = 1;
               IF stso_auth.is_committee(1) <> 'N' THEN fail('still committee'); END IF;
               IF stso_auth.api_data(t) <> 200 THEN fail('session should stay valid'); END IF;
               j := last_json;
               IF NOT REGEXP_LIKE(j, '"committee"\s*:\s*false') OR NOT REGEXP_LIKE(j, '"post"\s*:\s*null')
                  OR INSTR(j, '"loans"') > 0 OR INSTR(j, '"holder_class"') > 0 OR INSTR(j, '"holder"') > 0
                  OR INSTR(j, '"asset_value_rm"') > 0 OR INSTR(j, '"fees_collected_rm"') > 0 THEN
                   fail('member body still has committee data');
               END IF;
           END;~');

    expect_ok('L33 deleting a member deletes the login and its sessions',
        c_decl || q'~BEGIN
               active_login;
               DELETE FROM member WHERE member_id = 8;
               SELECT COUNT(*) INTO n FROM member_account WHERE member_id = 8;
               IF n <> 0 OR stso_auth.session_status(t) <> 401 THEN fail('login survived the member'); END IF;
           END;~');

    DBMS_OUTPUT.PUT_LINE(CHR(10) || '--- The borrowing form for a signed-in member ---');

    expect_ok('L34 submit_request_for adds a Pending request for the member until the end of the month',
        c_decl || q'~BEGIN
               DELETE FROM loan WHERE member_id = 8 AND status = 'Pending';
               c := free_code;
               stso_auth.submit_request_for(8, c, TO_CHAR(ADD_MONTHS(now_d, 2), 'YYYY-MM'), '  for practice ', l, d, err);
               IF err IS NOT NULL OR l IS NULL THEN fail('refused: ' || err); END IF;
               IF d <> LAST_DAY(TRUNC(ADD_MONTHS(now_d, 2))) THEN fail('wrong due date'); END IF;
               SELECT COUNT(*) INTO n FROM loan
                WHERE loan_id = l AND member_id = 8 AND status = 'Pending' AND request_date = TRUNC(now_d);
               IF n <> 1 THEN fail('loan not stored'); END IF;
               SELECT COUNT(*) INTO n FROM loan_item WHERE loan_id = l AND instrument_code = c AND remark = 'for practice';
               IF n <> 1 THEN fail('item not stored'); END IF;
           END;~');

    expect_ok('L35 one waiting request at a time, and the message says how to get out of it',
        c_decl || q'~BEGIN
               DELETE FROM loan WHERE member_id = 8 AND status = 'Pending';
               c := free_code;
               stso_auth.submit_request_for(8, c, TO_CHAR(ADD_MONTHS(now_d, 2), 'YYYY-MM'), NULL, l, d, err);
               IF err IS NOT NULL THEN fail('first request refused: ' || err); END IF;
               stso_auth.submit_request_for(8, c, TO_CHAR(ADD_MONTHS(now_d, 3), 'YYYY-MM'), NULL, n, d, err);
               IF err IS NULL OR err <> 'Your request ' || l || ' is still waiting for a teacher. '
                                        || 'To ask for something else, withdraw it under My Request first.' THEN
                   fail('second request: ' || err);
               END IF;
           END;~');

    expect_ok('L35b a waiting request can be withdrawn: it is gone, and the next one can go out at once',
        c_decl || q'~BEGIN
               active_login;
               DELETE FROM loan WHERE member_id = 8 AND status = 'Pending';
               c := free_code;
               stso_auth.submit_request_for(8, c, TO_CHAR(ADD_MONTHS(now_d, 2), 'YYYY-MM'), NULL, l, d, err);
               stso_auth.withdraw_request(8, l, st, err);
               IF st <> 200 OR err IS NOT NULL THEN fail(st || ' ' || err); END IF;
               SELECT (SELECT COUNT(*) FROM loan WHERE loan_id = l) + (SELECT COUNT(*) FROM loan_item WHERE loan_id = l) INTO n FROM dual;
               IF n <> 0 THEN fail('still there'); END IF;
               stso_auth.withdraw_request(8, l, st, err);
               IF st <> 404 OR NVL(err, '-') <> 'You have no request with that number.' THEN fail('again: ' || st || ' ' || err); END IF;
               stso_auth.submit_request_for(8, c, TO_CHAR(ADD_MONTHS(now_d, 2), 'YYYY-MM'), NULL, l, d, err);
               IF err IS NOT NULL THEN fail('the next one: ' || err); END IF;
           END;~');

    expect_ok('L35c nobody withdraws what belongs to somebody else, or what a teacher has decided',
        c_decl || q'~BEGIN
               active_login;
               SELECT MIN(loan_id) INTO l FROM loan WHERE status = 'Pending' AND member_id <> 8;
               IF l IS NULL THEN fail('sample data changed: nobody else is waiting'); END IF;
               stso_auth.withdraw_request(8, l, st, err);
               IF st <> 404 THEN fail('the request of somebody else: ' || st); END IF;
               stso_auth.withdraw_request(8, NULL, st, err);
               IF st <> 404 THEN fail('no number: ' || st); END IF;
               DELETE FROM loan WHERE member_id = 8 AND status = 'Pending';
               c := free_code;
               INSERT INTO loan (member_id, due_date) VALUES (8, LAST_DAY(ADD_MONTHS(TRUNC(now_d), 2))) RETURNING loan_id INTO l;
               INSERT INTO loan_item (loan_id, instrument_code) VALUES (l, c);
               UPDATE loan SET status = 'Approved', teacher_id = 1 WHERE loan_id = l;
               stso_auth.withdraw_request(8, l, st, err);
               IF st <> 400 OR NVL(err, '-') NOT LIKE 'A teacher has already approved request ' || l || '.%' THEN fail('approved: ' || st || ' ' || err); END IF;
               UPDATE loan SET status = 'Closed' WHERE loan_id = l;
               stso_auth.withdraw_request(8, l, st, err);
               IF st <> 400 OR NVL(err, '-') <> 'Request ' || l || ' is closed, so there is nothing to withdraw.' THEN fail('closed: ' || st || ' ' || err); END IF;
               SELECT COUNT(*) INTO n FROM loan WHERE loan_id = l;
               IF n <> 1 THEN fail('a decided request is gone'); END IF;
           END;~');

    expect_ok('L35d five withdrawals on one day, then a teacher has to answer, and the next day it starts again',
        c_decl || q'~BEGIN
               active_login;
               DELETE FROM loan WHERE member_id = 8 AND status = 'Pending';
               c := free_code;
               FOR k IN 1 .. 6 LOOP
                   stso_auth.submit_request_for(8, c, TO_CHAR(ADD_MONTHS(now_d, 2), 'YYYY-MM'), NULL, l, d, err);
                   IF err IS NOT NULL THEN fail('request ' || k || ': ' || err); END IF;
                   stso_auth.withdraw_request(8, l, st, err);
                   IF st <> CASE WHEN k < 6 THEN 200 ELSE 400 END THEN fail('number ' || k || ': ' || st || ' ' || err); END IF;
               END LOOP;
               IF NVL(err, '-') NOT LIKE 'You have withdrawn 5 requests today%' THEN fail(err); END IF;
               SELECT COUNT(*) INTO n FROM loan WHERE loan_id = l AND status = 'Pending';
               IF n <> 1 THEN fail('the sixth is gone'); END IF;
               UPDATE member_account SET withdrawn_day = withdrawn_day - 1 WHERE member_id = 8;
               stso_auth.withdraw_request(8, l, st, err);
               IF st <> 200 THEN fail('the next day: ' || st || ' ' || err); END IF;
               SELECT withdrawn_count INTO n FROM member_account WHERE member_id = 8;
               IF n <> 1 THEN fail('counted ' || n); END IF;
           END;~');

    expect_ok('L36 nobody holds more than 2 instruments (member 1 already holds 2)',
        c_decl || q'~BEGIN
               DELETE FROM loan WHERE member_id = 1 AND status = 'Pending';
               SELECT COUNT(*) INTO n FROM v_open_items WHERE member_id = 1;
               IF n <> 2 THEN fail('sample data changed: member 1 holds ' || n); END IF;
               stso_auth.submit_request_for(1, free_code, TO_CHAR(ADD_MONTHS(now_d, 2), 'YYYY-MM'), NULL, l, d, err);
               IF NVL(err, '-') <> 'You already hold 2 instruments. Nobody holds more than 2 at a time.' OR l IS NOT NULL THEN
                   fail('limit not applied: ' || err);
               END IF;
           END;~');

    expect_ok('L37 the form rules: 1 or 2 instruments, known codes, a return month within 12 months',
        c_decl || q'~BEGIN
               DELETE FROM loan WHERE member_id = 8 AND status = 'Pending';
               stso_auth.submit_request_for(8, 'Violin-1,Violin-2,Violin-3', '2027-01', NULL, l, d, err);
               IF NVL(err, '-') <> 'One request covers at most 2 instruments.' THEN fail('3 codes: ' || err); END IF;
               stso_auth.submit_request_for(8, ' , ', '2027-01', NULL, l, d, err);
               IF NVL(err, '-') <> 'Choose at least one instrument.' THEN fail('no codes: ' || err); END IF;
               stso_auth.submit_request_for(8, 'Kazoo-9', '2027-01', NULL, l, d, err);
               IF NVL(err, '-') <> 'Kazoo-9 is not in the instrument list.' THEN fail('unknown code: ' || err); END IF;
               stso_auth.submit_request_for(8, free_code, '2020-01', NULL, l, d, err);
               IF NVL(err, '-') <> 'Choose a return month within the next 12 months.' THEN fail('past month: ' || err); END IF;
               stso_auth.submit_request_for(8, free_code, TO_CHAR(ADD_MONTHS(now_d, 13), 'YYYY-MM'), NULL, l, d, err);
               IF NVL(err, '-') <> 'Choose a return month within the next 12 months.' THEN fail('too far: ' || err); END IF;
               SELECT COUNT(*) INTO n FROM loan WHERE member_id = 8 AND status = 'Pending';
               IF n <> 0 THEN fail('a refused request was stored'); END IF;
           END;~');

    DBMS_OUTPUT.PUT_LINE(CHR(10) || '--- Hash strength ---');

    expect_ok('L38 a login hashed with fewer rounds than the default is re-hashed at its next sign-in',
        c_decl || q'~BEGIN
               active_login;
               stso_auth.g_test_rounds := 300;
               attempt(pw);
               SELECT pw_rounds INTO n FROM member_account WHERE member_id = 8;
               stso_auth.g_test_rounds := 200;
               IF st <> 200 OR n <> 300 THEN fail('not re-hashed: ' || st || ' rounds ' || n); END IF;
               attempt(pw);
               IF st <> 200 THEN fail('re-hashed password refused'); END IF;
           EXCEPTION
               WHEN OTHERS THEN
                   stso_auth.g_test_rounds := 200;
                   RAISE;
           END;~');

    expect_ok('L39 outside the tests a new login uses the rounds that were measured for this database',
        c_decl || q'~BEGIN
               stso_auth.g_test_rounds := NULL;
               fresh;
               stso_auth.create_login(8, em, 'zt_teacher', tmp, te);
               SELECT pw_rounds INTO n FROM member_account WHERE member_id = 8;
               IF n <> stso_auth.default_rounds
                  OR n < CASE stso_auth.crypto_available WHEN 'Y' THEN stso_auth.c_rounds_crypto
                                                         ELSE stso_auth.c_rounds_portable END THEN
                   fail('rounds ' || n);
               END IF;
               attempt(tmp);
               stso_auth.g_test_rounds := 200;
               IF st <> 200 THEN fail('full-strength temporary password refused: ' || err); END IF;
           EXCEPTION
               WHEN OTHERS THEN
                   stso_auth.g_test_rounds := 200;
                   RAISE;
           END;~');

    stso_auth.g_test_rounds := NULL;
    DBMS_OUTPUT.PUT_LINE(CHR(10) || 'Result: ' || g_pass || ' passed, ' || g_fail || ' failed');
EXCEPTION
    WHEN OTHERS THEN
        stso_auth.g_test_rounds := NULL;
        RAISE;
END;
/
