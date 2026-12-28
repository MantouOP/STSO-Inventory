-- =====================================================================
-- STSO Inventory & Loan Database
-- 10_committee_tests.sql  (testing the website sign-in, optional)
--
-- Tests the committee sign-in and the member lookup in stso_portal
-- (09_rest_api.sql). Not part of run_all.sql, because it needs 09.
-- Run after 09_rest_api.sql on the sample data, with server output on.
-- Every test runs inside a savepoint and is rolled back.
--
-- Sample members used: 1 Lim Jia Hui (5 Bestari, IC ...0001, President)
--                      4 Muhammad Haziq bin Rahman (no committee post)
-- Expected result: all tests PASS.
-- =====================================================================
SET SERVEROUTPUT ON

DECLARE
    g_pass PLS_INTEGER := 0;
    g_fail PLS_INTEGER := 0;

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
    DBMS_OUTPUT.PUT_LINE('--- Committee sign-in (stso_portal) ---');

    expect_error('C01 R8  only members with a committee post can get a PIN', -20021,
        q'[BEGIN stso_portal.set_committee_pin(4, '123456'); END;]');

    expect_error('C02 R8  a PIN must be exactly 6 digits', -20020,
        q'[BEGIN stso_portal.set_committee_pin(1, '12345'); END;]');

    expect_ok('C03 R8  the right name and PIN give a token that belongs to the member',
        q'[DECLARE
               t VARCHAR2(64); m NUMBER; e DATE; err VARCHAR2(400);
           BEGIN
               stso_portal.set_committee_pin(1, '482913');
               stso_portal.login('  lim   JIA hui ', '482913', t, m, e, err);
               IF err IS NOT NULL OR m <> 1 OR NOT REGEXP_LIKE(t, '^[0-9A-F]{64}$') THEN
                   RAISE_APPLICATION_ERROR(-20999, 'login failed: ' || err);
               END IF;
               IF stso_portal.token_member(t) <> 1 OR stso_portal.token_member(LOWER(t)) <> 1 THEN
                   RAISE_APPLICATION_ERROR(-20999, 'token not accepted');
               END IF;
               IF e <= stso_portal.now_myt + 7.9/24 THEN
                   RAISE_APPLICATION_ERROR(-20999, 'session shorter than 8 hours');
               END IF;
           END;]');

    expect_ok('C04 R8  the PIN is stored only as a salted hash',
        q'[DECLARE
               a committee_access%ROWTYPE;
           BEGIN
               stso_portal.set_committee_pin(1, '482913');
               SELECT * INTO a FROM committee_access WHERE member_id = 1;
               IF a.pin_hash = '482913' OR LENGTH(a.pin_hash) <> 64 OR a.pin_salt IS NULL THEN
                   RAISE_APPLICATION_ERROR(-20999, 'PIN not hashed');
               END IF;
           END;]');

    expect_ok('C05 R8  a wrong PIN gives no token and is counted',
        q'[DECLARE
               t VARCHAR2(64); m NUMBER; e DATE; err VARCHAR2(400); n NUMBER;
           BEGIN
               stso_portal.set_committee_pin(1, '482913');
               stso_portal.login('Lim Jia Hui', '000000', t, m, e, err);
               SELECT failed_count INTO n FROM committee_access WHERE member_id = 1;
               IF err IS NULL OR t IS NOT NULL OR n <> 1 THEN
                   RAISE_APPLICATION_ERROR(-20999, 'wrong PIN accepted');
               END IF;
           END;]');

    expect_ok('C06 R8  five wrong PINs lock the sign-in, even for the right PIN',
        q'[DECLARE
               t VARCHAR2(64); m NUMBER; e DATE; err VARCHAR2(400);
           BEGIN
               stso_portal.set_committee_pin(1, '482913');
               FOR k IN 1 .. 5 LOOP
                   stso_portal.login('Lim Jia Hui', '000000', t, m, e, err);
               END LOOP;
               stso_portal.login('Lim Jia Hui', '482913', t, m, e, err);
               IF t IS NOT NULL OR err NOT LIKE 'Too many wrong PINs%' THEN
                   RAISE_APPLICATION_ERROR(-20999, 'not locked: ' || err);
               END IF;
           END;]');

    expect_ok('C07 R8  a non-committee member cannot sign in',
        q'[DECLARE
               t VARCHAR2(64); m NUMBER; e DATE; err VARCHAR2(400);
           BEGIN
               stso_portal.login('Muhammad Haziq bin Rahman', '123456', t, m, e, err);
               IF t IS NOT NULL OR err IS NULL THEN
                   RAISE_APPLICATION_ERROR(-20999, 'signed in');
               END IF;
           END;]');

    expect_ok('C08 R8  signing out ends the session',
        q'[DECLARE
               t VARCHAR2(64); m NUMBER; e DATE; err VARCHAR2(400);
           BEGIN
               stso_portal.set_committee_pin(1, '482913');
               stso_portal.login('Lim Jia Hui', '482913', t, m, e, err);
               stso_portal.logout(t);
               IF stso_portal.token_member(t) IS NOT NULL THEN
                   RAISE_APPLICATION_ERROR(-20999, 'token still valid');
               END IF;
           END;]');

    expect_ok('C09 R8  an expired session is refused',
        q'[DECLARE
               t VARCHAR2(64); m NUMBER; e DATE; err VARCHAR2(400);
           BEGIN
               stso_portal.set_committee_pin(1, '482913');
               stso_portal.login('Lim Jia Hui', '482913', t, m, e, err);
               UPDATE committee_session SET expires_at = stso_portal.now_myt - 1/1440 WHERE member_id = 1;
               IF stso_portal.token_member(t) IS NOT NULL THEN
                   RAISE_APPLICATION_ERROR(-20999, 'expired token valid');
               END IF;
           END;]');

    expect_ok('C10 R8  losing the committee post ends access at once',
        q'[DECLARE
               t VARCHAR2(64); m NUMBER; e DATE; err VARCHAR2(400);
           BEGIN
               stso_portal.set_committee_pin(1, '482913');
               stso_portal.login('Lim Jia Hui', '482913', t, m, e, err);
               UPDATE member SET committee_post = NULL WHERE member_id = 1;
               IF stso_portal.token_member(t) IS NOT NULL THEN
                   RAISE_APPLICATION_ERROR(-20999, 'former committee member still signed in');
               END IF;
           END;]');

    expect_ok('C11 R8  a new PIN signs out every old session',
        q'[DECLARE
               t VARCHAR2(64); m NUMBER; e DATE; err VARCHAR2(400);
           BEGIN
               stso_portal.set_committee_pin(1, '482913');
               stso_portal.login('Lim Jia Hui', '482913', t, m, e, err);
               stso_portal.set_committee_pin(1, '771204');
               IF stso_portal.token_member(t) IS NOT NULL THEN
                   RAISE_APPLICATION_ERROR(-20999, 'old session survived');
               END IF;
           END;]');

    expect_ok('C12 R8  revoking removes the PIN and its sessions',
        q'[DECLARE
               t VARCHAR2(64); m NUMBER; e DATE; err VARCHAR2(400); n NUMBER;
           BEGIN
               stso_portal.set_committee_pin(1, '482913');
               stso_portal.login('Lim Jia Hui', '482913', t, m, e, err);
               stso_portal.revoke_committee(1);
               SELECT COUNT(*) INTO n FROM committee_session WHERE member_id = 1;
               IF n > 0 OR stso_portal.token_member(t) IS NOT NULL THEN
                   RAISE_APPLICATION_ERROR(-20999, 'not revoked');
               END IF;
           END;]');

    expect_ok('C13 R8  a made-up token is refused',
        q'[BEGIN
               IF stso_portal.token_member(RPAD('A', 64, 'B')) IS NOT NULL
                  OR stso_portal.token_member('x'' OR 1=1 --') IS NOT NULL THEN
                   RAISE_APPLICATION_ERROR(-20999, 'fake token accepted');
               END IF;
           END;]');

    DBMS_OUTPUT.PUT_LINE(CHR(10) || '--- Member lookup for "My request" ---');

    expect_ok('C14 R9  name, class and IC last 4 find the member (spacing and case ignored)',
        q'[BEGIN
               IF NVL(stso_portal.find_member(' lim jia  hui', '5bestari', '0001'), 0) <> 1 THEN
                   RAISE_APPLICATION_ERROR(-20999, 'member not found');
               END IF;
           END;]');

    expect_ok('C15 R9  a wrong IC finds nobody',
        q'[BEGIN
               IF stso_portal.find_member('Lim Jia Hui', '5 Bestari', '9999') IS NOT NULL
                  OR stso_portal.find_member('Lim Jia Hui', '5 Bestari', '1') IS NOT NULL THEN
                   RAISE_APPLICATION_ERROR(-20999, 'wrong member found');
               END IF;
               stso_secure.forget('form', 'LIM JIA HUI');
           END;]');

    DBMS_OUTPUT.PUT_LINE(CHR(10) || '--- Guessing (09, stso_secure) ---');

    expect_ok('C16 5 wrong tries lock a name for 15 minutes, also for the right IC',
        q'[DECLARE
               m NUMBER;
           BEGIN
               stso_secure.forget('form', 'LIM JIA HUI');
               FOR k IN 1 .. 5 LOOP
                   m := stso_portal.find_member('Lim Jia Hui', '5 Bestari', '9999');
                   IF m IS NOT NULL OR (k < 5 AND stso_portal.find_error NOT LIKE 'No member matches%') THEN
                       RAISE_APPLICATION_ERROR(-20999, 'try ' || k || ': ' || stso_portal.find_error);
                   END IF;
               END LOOP;
               IF stso_portal.find_error <> 'Too many wrong tries. Try again in 15 minutes.' THEN
                   RAISE_APPLICATION_ERROR(-20999, 'after the 5th: ' || stso_portal.find_error);
               END IF;
               m := stso_portal.find_member('Lim Jia Hui', '5 Bestari', '0001');
               IF m IS NOT NULL OR stso_portal.find_error NOT LIKE 'Too many wrong tries.%' THEN
                   RAISE_APPLICATION_ERROR(-20999, 'the right IC got in while locked');
               END IF;
               stso_secure.forget('form', 'LIM JIA HUI');
               m := stso_portal.find_member('Lim Jia Hui', '5 Bestari', '0001');
               IF NVL(m, 0) <> 1 OR stso_portal.find_error IS NOT NULL THEN
                   RAISE_APPLICATION_ERROR(-20999, 'still locked: ' || stso_portal.find_error);
               END IF;
           END;]');

    expect_ok('C17 a made-up name locks in the same way, so nobody learns which names are real',
        q'[DECLARE
               m NUMBER;
           BEGIN
               stso_secure.forget('form', 'ZT NOBODY');
               FOR k IN 1 .. 5 LOOP m := stso_portal.find_member(' zt  nobody ', '1 A', '0000'); END LOOP;
               IF stso_portal.find_error <> 'Too many wrong tries. Try again in 15 minutes.' THEN
                   RAISE_APPLICATION_ERROR(-20999, stso_portal.find_error);
               END IF;
               stso_secure.forget('form', 'ZT NOBODY');
           END;]');

    expect_ok('C18 the borrowing form counts too, and says so',
        q'[DECLARE
               l NUMBER; d DATE; err VARCHAR2(400);
           BEGIN
               stso_secure.forget('form', 'ZT NOBODY');
               FOR k IN 1 .. 5 LOOP submit_request('zt nobody', '1 A', '0000', 'Violin-1', '2027-01', NULL, l, d, err); END LOOP;
               IF l IS NOT NULL OR err <> 'Too many wrong tries. Try again in 15 minutes.' THEN
                   RAISE_APPLICATION_ERROR(-20999, err);
               END IF;
               stso_secure.forget('form', 'ZT NOBODY');
           END;]');

    expect_ok('C19 random values: never the same twice, and codes without letters that look alike',
        q'[DECLARE
               a VARCHAR2(64) := stso_secure.random_hex(32);
               b VARCHAR2(64) := stso_secure.random_hex(32);
               c VARCHAR2(8);
           BEGIN
               IF a = b OR LENGTH(a) <> 64 OR LENGTH(stso_secure.random_hex(16)) <> 32 THEN
                   RAISE_APPLICATION_ERROR(-20999, a || ' ' || b);
               END IF;
               FOR k IN 1 .. 20 LOOP
                   c := stso_secure.new_code;
                   IF NOT REGEXP_LIKE(c, '^[A-HJKMNP-Z2-9]{8}$') THEN RAISE_APPLICATION_ERROR(-20999, c); END IF;
               END LOOP;
           END;]');

    DBMS_OUTPUT.PUT_LINE(CHR(10) || 'Result: ' || g_pass || ' passed, ' || g_fail || ' failed');
END;
/
