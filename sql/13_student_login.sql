-- =====================================================================
-- STSO Inventory & Loan Database
-- 13_student_login.sql  (student sign-in with the MOE email)
--
-- The contract is docs/LOGIN_API.md; the reasons are in docs/LOGIN_PLAN.md.
--
--   member_account   one login per member: MOE email, PBKDF2 password hash,
--                    temporary-password and lockout state
--   member_session   signed-in browsers. Only the SHA-256 of the token is kept.
--   stso_auth        hashing, sign-in, sessions, the teachers' buttons
--                    (teacher_ajax, called by stso_todo.ajax for jobs login_*)
--                    and the website routes below
--
-- ORDS routes added to module stso.api (form-encoded POST, JSON answers):
--   auth/login  auth/change-password  auth/logout
--   me/data  me/request  me/withdraw  me/payment-proof
-- The old routes in 09 and 12 are not touched and keep working.
--
-- Run order on oracleapex.com: 09_rest_api.sql (random values and the limit on
-- guessing, stso_secure), 10_teacher_todo.sql, (12_payment_proofs.sql, optional),
-- then this file, then 14_login_tests.sql.
-- Safe to re-run: the tables are created only when missing (logins are
-- kept), the package is replaced, and the ORDS module is never redefined.
-- After 15_loan_signature.sql is installed, a re-run leaves its me/request alone.
--
-- Dates are Malaysia time: CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24.
-- IC numbers, phone numbers and addresses are never selected here.
--
-- How strong the password hash is: this file measures the database it runs on and
-- picks the rounds (stso_auth.tune), so that one hash takes about 0.3 seconds. Every
-- run may raise them, never lower them. Each login keeps the rounds it was hashed
-- with (pw_rounds) and moves up the next time the student signs in with their own
-- password. If signing in ever feels slow, change the number in hash_setting.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tables. Kept outside the 8-table design, like the committee tables.
-- Created only when missing, so re-running this script keeps every login.
-- ---------------------------------------------------------------------
DECLARE
    v_count PLS_INTEGER;

    PROCEDURE create_if_missing (p_table IN VARCHAR2, p_sql IN VARCHAR2) IS
        v_n PLS_INTEGER;
    BEGIN
        SELECT COUNT(*) INTO v_n FROM user_tables WHERE table_name = p_table;
        IF v_n = 0 THEN
            EXECUTE IMMEDIATE p_sql;
        END IF;
    END create_if_missing;
BEGIN
    -- One login per member. The password is stored only as PBKDF2-HMAC-SHA256.
    -- Deleting a member deletes the login (and, through it, the sessions).
    create_if_missing('MEMBER_ACCOUNT', q'~
CREATE TABLE member_account (
    member_id     NUMBER(6)      NOT NULL,
    email         VARCHAR2(120)  NOT NULL,
    pw_salt       VARCHAR2(32)   NOT NULL,
    pw_hash       VARCHAR2(64)   NOT NULL,
    pw_rounds     NUMBER(7)      NOT NULL,
    must_change   CHAR(1)        DEFAULT 'Y' NOT NULL,
    temp_expires  DATE,
    failed_count  NUMBER(2)      DEFAULT 0 NOT NULL,
    locked_until  DATE,
    lock_day      DATE,
    lock_count    NUMBER(3)      DEFAULT 0 NOT NULL,
    last_login    DATE,
    disabled_at   DATE,
    created_by    VARCHAR2(255),
    created_at    DATE           DEFAULT CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24 NOT NULL,
    CONSTRAINT pk_member_account        PRIMARY KEY (member_id),
    CONSTRAINT uq_member_account_email  UNIQUE (email),
    CONSTRAINT ck_member_account_email  CHECK (email = LOWER(email)
                                               AND REGEXP_LIKE(email, '^[a-z0-9._%+-]+@moe-dl\.edu\.my$')),
    CONSTRAINT ck_member_account_must   CHECK (must_change IN ('Y', 'N')),
    CONSTRAINT ck_member_account_rounds CHECK (pw_rounds >= 1),
    CONSTRAINT fk_member_account_mem    FOREIGN KEY (member_id) REFERENCES member (member_id) ON DELETE CASCADE
)~');

    -- A signed-in browser. Only the SHA-256 of the token is kept.
    create_if_missing('MEMBER_SESSION', q'~
CREATE TABLE member_session (
    token_hash  VARCHAR2(64)  NOT NULL,
    member_id   NUMBER(6)     NOT NULL,
    created_at  DATE          NOT NULL,
    expires_at  DATE          NOT NULL,
    remember    CHAR(1)       DEFAULT 'N' NOT NULL,
    CONSTRAINT pk_member_session          PRIMARY KEY (token_hash),
    CONSTRAINT ck_member_session_remember CHECK (remember IN ('Y', 'N')),
    CONSTRAINT fk_member_session_acc      FOREIGN KEY (member_id) REFERENCES member_account (member_id) ON DELETE CASCADE
)~');

    -- Every password change ends all of a member's sessions; index the foreign key.
    -- The index is dropped together with its table.
    SELECT COUNT(*) INTO v_count FROM user_indexes WHERE index_name = 'IX_MEMBER_SESSION_MEMBER';
    IF v_count = 0 THEN
        EXECUTE IMMEDIATE 'CREATE INDEX ix_member_session_member ON member_session (member_id)';
    END IF;

    -- Wrong tries since the last time it worked, to show at the next sign-in
    SELECT COUNT(*) INTO v_count FROM user_tab_columns
     WHERE table_name = 'MEMBER_ACCOUNT' AND column_name = 'WRONG_SINCE';
    IF v_count = 0 THEN
        EXECUTE IMMEDIATE 'ALTER TABLE member_account ADD wrong_since NUMBER(6) DEFAULT 0 NOT NULL';
    END IF;

    -- How many requests this student has withdrawn today (stso_auth.withdraw_request)
    SELECT COUNT(*) INTO v_count FROM user_tab_columns
     WHERE table_name = 'MEMBER_ACCOUNT' AND column_name = 'WITHDRAWN_DAY';
    IF v_count = 0 THEN
        EXECUTE IMMEDIATE 'ALTER TABLE member_account ADD (withdrawn_day DATE, withdrawn_count NUMBER(3) DEFAULT 0 NOT NULL)';
    END IF;

    -- How many rounds a new password hash gets on this database (stso_auth.tune)
    create_if_missing('HASH_SETTING', q'~
CREATE TABLE hash_setting (
    path         VARCHAR2(8)  NOT NULL,
    rounds       NUMBER(7)    NOT NULL,
    seconds      NUMBER(6,3)  NOT NULL,
    measured_at  DATE         NOT NULL,
    CONSTRAINT pk_hash_setting        PRIMARY KEY (path),
    CONSTRAINT ck_hash_setting_path   CHECK (path IN ('CRYPTO', 'PORTABLE')),
    CONSTRAINT ck_hash_setting_rounds CHECK (rounds >= 1000)
)~');
END;
/

CREATE OR REPLACE PACKAGE stso_auth AS
    -- -----------------------------------------------------------------
    -- Password hashing: PBKDF2-HMAC-SHA256, 32-byte key, stored as hex,
    -- with a random 16-byte salt per login and the rounds in pw_rounds.
    --
    -- ROUNDS. The least a new hash gets, until tune has measured this
    -- database. c_rounds_crypto is used when DBMS_CRYPTO may be called (fast
    -- HMAC in one dynamic block); c_rounds_portable is used when it may not,
    -- and HMAC is built from STANDARD_HASH, which is much slower per round.
    -- Both paths give the same hash for the same rounds.
    -- 100 000 rounds follows the research (docs/research, "Now" list), and
    -- 600 000 is what OWASP advises for PBKDF2-HMAC-SHA256: more is not needed.
    -- -----------------------------------------------------------------
    c_rounds_crypto   CONSTANT PLS_INTEGER := 100000;
    c_rounds_portable CONSTANT PLS_INTEGER := 5000;
    c_rounds_most     CONSTANT PLS_INTEGER := 600000;

    -- Test hooks for 14_login_tests.sql. Leave g_test_rounds NULL in normal use.
    g_test_rounds  PLS_INTEGER;            -- overrides the default rounds when set
    g_hash_calls   PLS_INTEGER := 0;       -- counts password hashes in this session

    -- Malaysia time now (oracleapex.com runs in UTC).
    FUNCTION now_myt RETURN DATE;

    -- PBKDF2-HMAC-SHA256 of the UTF-8 bytes of p_password with the salt given
    -- in hex, as 64 hex characters. p_path: NULL picks DBMS_CRYPTO when it is
    -- usable, 'PORTABLE' forces the STANDARD_HASH path, 'CRYPTO' forces DBMS_CRYPTO.
    FUNCTION pbkdf2_hex (p_password IN VARCHAR2, p_salt_hex IN VARCHAR2,
                         p_rounds IN PLS_INTEGER, p_path IN VARCHAR2 DEFAULT NULL) RETURN VARCHAR2;
    -- 'Y' when DBMS_CRYPTO can be called and agrees with the portable path.
    FUNCTION crypto_available RETURN VARCHAR2;
    -- The rounds a new password hash uses now.
    FUNCTION default_rounds RETURN PLS_INTEGER;
    -- Seconds one password hash takes.
    FUNCTION benchmark (p_rounds IN PLS_INTEGER DEFAULT NULL, p_path IN VARCHAR2 DEFAULT NULL) RETURN NUMBER;
    -- Measures this database and raises the rounds in hash_setting to about p_seconds
    -- per hash. Gives the result in words. Does not commit.
    FUNCTION tune (p_seconds IN NUMBER DEFAULT 0.3) RETURN VARCHAR2;

    -- -----------------------------------------------------------------
    -- Teachers (APEX app 166554). Each raises -2030x with a plain message.
    -- o_temp is the new temporary password as XXXX-XXXX; only its hash is kept.
    -- -----------------------------------------------------------------
    PROCEDURE create_login   (p_member_id IN NUMBER, p_email IN VARCHAR2, p_by IN VARCHAR2,
                              o_temp OUT VARCHAR2, o_expires OUT DATE);
    PROCEDURE reset_password (p_member_id IN NUMBER, o_temp OUT VARCHAR2, o_expires OUT DATE);
    PROCEDURE change_email   (p_member_id IN NUMBER, p_email IN VARCHAR2);
    PROCEDURE unlock_login   (p_member_id IN NUMBER);
    PROCEDURE disable_login  (p_member_id IN NUMBER);
    -- Ajax callback: stso_todo.ajax passes every job starting with login_ here.
    PROCEDURE teacher_ajax;

    -- -----------------------------------------------------------------
    -- Website. None of these commit; the api_* functions below do.
    -- o_status is the HTTP status of docs/LOGIN_API.md.
    -- -----------------------------------------------------------------
    PROCEDURE login (p_email       IN  VARCHAR2,
                     p_password    IN  VARCHAR2,
                     p_remember    IN  VARCHAR2,
                     o_status      OUT PLS_INTEGER,   -- 200, 401, 410 or 423
                     o_token       OUT VARCHAR2,
                     o_member      OUT NUMBER,
                     o_expires     OUT DATE,
                     o_must_change OUT VARCHAR2,      -- 'Y' or 'N'
                     o_locked_secs OUT NUMBER,
                     o_error       OUT VARCHAR2);
    PROCEDURE change_password (p_token   IN  VARCHAR2,
                               p_old     IN  VARCHAR2,
                               p_new     IN  VARCHAR2,
                               o_status  OUT PLS_INTEGER,   -- 200, 400 or 401
                               o_token   OUT VARCHAR2,
                               o_member  OUT NUMBER,
                               o_expires OUT DATE,
                               o_error   OUT VARCHAR2);
    -- p_everywhere '1': every browser of this member, not only the one with this token
    PROCEDURE logout (p_token IN VARCHAR2, p_everywhere IN VARCHAR2 DEFAULT NULL);
    -- 200 valid, 401 not signed in, 403 signed in but must change the password
    FUNCTION session_status (p_token IN VARCHAR2) RETURN PLS_INTEGER;
    -- The member a token belongs to, or NULL. While the member must change the
    -- password it is NULL unless p_allow_temp = 'Y'.
    FUNCTION session_member (p_token IN VARCHAR2, p_allow_temp IN VARCHAR2 DEFAULT 'N') RETURN NUMBER;
    -- 'Y' when the member has a committee post right now
    FUNCTION is_committee (p_member_id IN NUMBER) RETURN VARCHAR2;
    -- submit_request (09) for a signed-in member: same rules and messages
    PROCEDURE submit_request_for (p_member_id IN  NUMBER,
                                  p_codes     IN  VARCHAR2,
                                  p_due       IN  VARCHAR2,
                                  p_remark    IN  VARCHAR2,
                                  o_loan_id   OUT NUMBER,
                                  o_due       OUT DATE,
                                  o_error     OUT VARCHAR2);
    -- The student takes back a request that no teacher has decided yet
    PROCEDURE withdraw_request   (p_member_id IN  NUMBER,
                                  p_loan_id   IN  NUMBER,
                                  o_status    OUT PLS_INTEGER,   -- 200, 400 or 404
                                  o_error     OUT VARCHAR2);

    -- -----------------------------------------------------------------
    -- ORDS handlers: each api_* function does the work (and the COMMIT or
    -- ROLLBACK) and returns the HTTP status; the handler sets :status_code,
    -- sends the MIME header, then calls write_result for the JSON body.
    -- -----------------------------------------------------------------
    FUNCTION api_login           (p_email IN VARCHAR2, p_password IN VARCHAR2, p_remember IN VARCHAR2) RETURN PLS_INTEGER;
    FUNCTION api_change_password (p_token IN VARCHAR2, p_old IN VARCHAR2, p_new IN VARCHAR2) RETURN PLS_INTEGER;
    FUNCTION api_logout          (p_token IN VARCHAR2, p_everywhere IN VARCHAR2 DEFAULT NULL) RETURN PLS_INTEGER;
    FUNCTION api_data            (p_token IN VARCHAR2) RETURN PLS_INTEGER;   -- read-only, no COMMIT
    FUNCTION api_request         (p_token IN VARCHAR2, p_codes IN VARCHAR2,
                                  p_due_month IN VARCHAR2, p_remark IN VARCHAR2) RETURN PLS_INTEGER;
    FUNCTION api_withdraw        (p_token IN VARCHAR2, p_loan_id IN VARCHAR2) RETURN PLS_INTEGER;
    FUNCTION api_payment_proof   (p_token IN VARCHAR2, p_loan_id IN VARCHAR2, p_amount_rm IN VARCHAR2,
                                  p_reference IN VARCHAR2, p_receipt IN VARCHAR2) RETURN PLS_INTEGER;
    PROCEDURE write_result;
END stso_auth;
/

CREATE OR REPLACE PACKAGE BODY stso_auth AS
    c_max_tries       CONSTANT PLS_INTEGER := 5;
    c_lock_mins       CONSTANT PLS_INTEGER := 15;
    c_lock_mins_again CONSTANT PLS_INTEGER := 60;    -- locked again on the same MYT day
    c_session_hrs     CONSTANT PLS_INTEGER := 12;
    c_remember_days   CONSTANT PLS_INTEGER := 30;
    c_max_sessions    CONSTANT PLS_INTEGER := 10;    -- browsers of one member; the oldest one signs out
    c_temp_days       CONSTANT PLS_INTEGER := 7;     -- a printed slip is risky; a teacher can reset it
    c_withdrawals     CONSTANT PLS_INTEGER := 5;     -- requests that one student can withdraw on one day
    -- An own password: 12 to 64 characters, with letters, not an easy guess.
    -- The same rules and list are in web/js/password.js; tests/password.test.mjs
    -- checks that the two lists match. Compared on the letters only, so
    -- "Orchestra2027!" counts as "orchestra".
    c_pw_min          CONSTANT PLS_INTEGER := 12;
    c_pw_max          CONSTANT PLS_INTEGER := 64;
    c_blocked         CONSTANT VARCHAR2(1000) :=
        ',password,passwd,passcode,qwerty,qwertyuiop,asdfgh,asdfghjkl,zxcvbnm,abcdef,abcdefgh,abcdefghijkl'
        || ',iloveyou,letmein,welcome,admin,secret,changeme,temporary,monkey,dragon,sunshine,princess'
        || ',football,sayang,sayangku,student,students,school,samtet,smjksamtet,stso,orchestra,symphony'
        || ',samtetsymphony,samtetsymphonyorchestra,music,violin,ipoh,perak,malaysia,moedl,moedledumy,';
    c_max_input       CONSTANT PLS_INTEGER := 256;   -- longest password text that is hashed
    c_dummy_salt      CONSTANT VARCHAR2(32) := '5354534F2D6E6F2D7375636820757365';

    c_wrong    CONSTANT VARCHAR2(100) := 'Email or password is wrong.';
    c_expired  CONSTANT VARCHAR2(100) := 'Your temporary password has expired. Ask an orchestra teacher for a new one.';
    c_signin   CONSTANT VARCHAR2(100) := 'Please sign in again.';
    c_must     CONSTANT VARCHAR2(100) := 'Choose your own password first.';
    c_broken   CONSTANT VARCHAR2(100) := 'Something went wrong on the server. Try again in a minute.';
    c_receipt  CONSTANT VARCHAR2(200) := 'Could not accept this receipt. Refresh My Request and check the amount and image.';

    g_crypto   VARCHAR2(1);          -- NULL until tested once in this session, then 'Y' or 'N'

    -- the result of the last api_* call, written by write_result
    g_kind     VARCHAR2(10);
    g_status   PLS_INTEGER;
    g_msg      VARCHAR2(400);
    g_token    VARCHAR2(64);
    g_expires  DATE;
    g_member   NUMBER;
    g_must     VARCHAR2(1);
    g_locked   NUMBER;
    g_loan     NUMBER;
    g_due      DATE;
    -- set by login: the last time it worked before this one, and the wrong tries since
    g_last     DATE;
    g_wrong    NUMBER;

    -- =================================================================
    -- Basics
    -- =================================================================
    FUNCTION now_myt RETURN DATE IS
    BEGIN
        RETURN CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24;
    END now_myt;

    -- STANDARD_HASH is SQL only, so it always runs in a SELECT.
    FUNCTION sha256 (p_text IN VARCHAR2) RETURN VARCHAR2 IS
        v_hex VARCHAR2(64);
    BEGIN
        SELECT RAWTOHEX(STANDARD_HASH(p_text, 'SHA256')) INTO v_hex FROM dual;
        RETURN v_hex;
    END sha256;

    FUNCTION sha256_raw (p_bytes IN RAW) RETURN RAW IS
        v_hash RAW(32);
    BEGIN
        SELECT STANDARD_HASH(p_bytes, 'SHA256') INTO v_hash FROM dual;
        RETURN v_hash;
    END sha256_raw;

    -- =================================================================
    -- PBKDF2-HMAC-SHA256 (RFC 8018), one 32-byte block:
    --   U1 = HMAC(P, S || 00000001), Uj = HMAC(P, Uj-1), T = U1 xor ... xor Uc
    -- =================================================================

    -- Portable HMAC: H((K xor opad) || H((K xor ipad) || m)), both hashes in one SELECT.
    -- p_ipad and p_opad are the 64-byte padded key already xor-ed with 0x36 / 0x5C.
    FUNCTION hmac_portable (p_ipad IN RAW, p_opad IN RAW, p_msg IN RAW) RETURN RAW IS
        v_mac RAW(32);
    BEGIN
        SELECT STANDARD_HASH(UTL_RAW.CONCAT(p_opad,
                                            STANDARD_HASH(UTL_RAW.CONCAT(p_ipad, p_msg), 'SHA256')),
                             'SHA256')
          INTO v_mac
          FROM dual;
        RETURN v_mac;
    END hmac_portable;

    FUNCTION pbkdf2_portable (p_key IN RAW, p_salt IN RAW, p_rounds IN PLS_INTEGER) RETURN RAW IS
        v_key   RAW(64);
        v_ipad  RAW(64);
        v_opad  RAW(64);
        v_u     RAW(32);
        v_t     RAW(32);
    BEGIN
        -- HMAC key: hashed when longer than the 64-byte block, then padded with zeros
        IF UTL_RAW.LENGTH(p_key) > 64 THEN
            v_key := sha256_raw(p_key);
        ELSE
            v_key := p_key;
        END IF;
        IF UTL_RAW.LENGTH(v_key) < 64 THEN
            v_key := UTL_RAW.CONCAT(v_key, UTL_RAW.COPIES(HEXTORAW('00'), 64 - UTL_RAW.LENGTH(v_key)));
        END IF;
        v_ipad := UTL_RAW.BIT_XOR(v_key, UTL_RAW.COPIES(HEXTORAW('36'), 64));
        v_opad := UTL_RAW.BIT_XOR(v_key, UTL_RAW.COPIES(HEXTORAW('5C'), 64));

        v_u := hmac_portable(v_ipad, v_opad, UTL_RAW.CONCAT(p_salt, HEXTORAW('00000001')));
        v_t := v_u;
        FOR i IN 2 .. p_rounds LOOP
            v_u := hmac_portable(v_ipad, v_opad, v_u);
            v_t := UTL_RAW.BIT_XOR(v_t, v_u);
        END LOOP;
        RETURN v_t;
    END pbkdf2_portable;

    -- The same loop with DBMS_CRYPTO.MAC, in one dynamic block so this
    -- package still compiles when the schema may not call DBMS_CRYPTO.
    FUNCTION pbkdf2_crypto (p_key IN RAW, p_salt IN RAW, p_rounds IN PLS_INTEGER) RETURN RAW IS
        v_out RAW(32);
    BEGIN
        EXECUTE IMMEDIATE q'[
DECLARE
    k  RAW(32767) := :k;
    s  RAW(32767) := :s;
    c  PLS_INTEGER := :c;
    u  RAW(32);
    t  RAW(32);
BEGIN
    u := DBMS_CRYPTO.MAC(UTL_RAW.CONCAT(s, HEXTORAW('00000001')), DBMS_CRYPTO.HMAC_SH256, k);
    t := u;
    FOR i IN 2 .. c LOOP
        u := DBMS_CRYPTO.MAC(u, DBMS_CRYPTO.HMAC_SH256, k);
        t := UTL_RAW.BIT_XOR(t, u);
    END LOOP;
    :o := t;
END;]'
            USING IN p_key, IN p_salt, IN p_rounds, OUT v_out;
        RETURN v_out;
    END pbkdf2_crypto;

    -- Tested once per session: DBMS_CRYPTO must run and agree with the
    -- portable path (short key, and a key longer than the HMAC block).
    FUNCTION crypto_ok RETURN BOOLEAN IS
        v_short RAW(16) := HEXTORAW('706173737764');   -- 'passwd'
        v_long  RAW(80) := UTL_RAW.COPIES(HEXTORAW('6B'), 80);
        v_salt  RAW(16) := HEXTORAW('73616C74');       -- 'salt'
    BEGIN
        IF g_crypto IS NULL THEN
            BEGIN
                IF RAWTOHEX(pbkdf2_crypto(v_short, v_salt, 2)) = RAWTOHEX(pbkdf2_portable(v_short, v_salt, 2))
                   AND RAWTOHEX(pbkdf2_crypto(v_long, v_salt, 2)) = RAWTOHEX(pbkdf2_portable(v_long, v_salt, 2)) THEN
                    g_crypto := 'Y';
                ELSE
                    g_crypto := 'N';
                END IF;
            EXCEPTION
                WHEN OTHERS THEN
                    g_crypto := 'N';
            END;
        END IF;
        RETURN g_crypto = 'Y';
    END crypto_ok;

    FUNCTION crypto_available RETURN VARCHAR2 IS
    BEGIN
        RETURN CASE WHEN crypto_ok THEN 'Y' ELSE 'N' END;
    END crypto_available;

    FUNCTION default_rounds RETURN PLS_INTEGER IS
        v_path   hash_setting.path%TYPE;
        v_rounds PLS_INTEGER;
    BEGIN
        IF g_test_rounds IS NOT NULL THEN
            RETURN g_test_rounds;
        END IF;
        v_path := CASE WHEN crypto_ok THEN 'CRYPTO' ELSE 'PORTABLE' END;
        SELECT MAX(rounds) INTO v_rounds FROM hash_setting WHERE path = v_path;
        RETURN NVL(v_rounds, CASE v_path WHEN 'CRYPTO' THEN c_rounds_crypto ELSE c_rounds_portable END);
    END default_rounds;

    FUNCTION pbkdf2_hex (p_password IN VARCHAR2, p_salt_hex IN VARCHAR2,
                         p_rounds IN PLS_INTEGER, p_path IN VARCHAR2 DEFAULT NULL) RETURN VARCHAR2 IS
        v_key   RAW(32767);
        v_salt  RAW(2000);
    BEGIN
        IF p_password IS NULL OR p_salt_hex IS NULL OR NVL(p_rounds, 0) < 1 THEN
            RAISE_APPLICATION_ERROR(-20306, 'A password, a salt and at least 1 round are needed.');
        END IF;
        v_key  := UTL_I18N.STRING_TO_RAW(p_password, 'AL32UTF8');
        v_salt := HEXTORAW(p_salt_hex);
        g_hash_calls := g_hash_calls + 1;
        IF p_path = 'CRYPTO' THEN
            RETURN RAWTOHEX(pbkdf2_crypto(v_key, v_salt, p_rounds));
        ELSIF p_path = 'PORTABLE' OR NOT crypto_ok THEN
            RETURN RAWTOHEX(pbkdf2_portable(v_key, v_salt, p_rounds));
        END IF;
        RETURN RAWTOHEX(pbkdf2_crypto(v_key, v_salt, p_rounds));
    END pbkdf2_hex;

    FUNCTION benchmark (p_rounds IN PLS_INTEGER DEFAULT NULL, p_path IN VARCHAR2 DEFAULT NULL) RETURN NUMBER IS
        v_start TIMESTAMP WITH TIME ZONE := SYSTIMESTAMP;
        v_hex   VARCHAR2(64);
        v_took  INTERVAL DAY TO SECOND;
    BEGIN
        v_hex  := pbkdf2_hex('benchmark password', c_dummy_salt, NVL(p_rounds, default_rounds), p_path);
        v_took := SYSTIMESTAMP - v_start;
        RETURN ROUND(EXTRACT(MINUTE FROM v_took) * 60 + EXTRACT(SECOND FROM v_took), 3);
    END benchmark;

    FUNCTION tune (p_seconds IN NUMBER DEFAULT 0.3) RETURN VARCHAR2 IS
        v_path   hash_setting.path%TYPE := CASE WHEN crypto_ok THEN 'CRYPTO' ELSE 'PORTABLE' END;
        v_least  PLS_INTEGER := CASE v_path WHEN 'CRYPTO' THEN c_rounds_crypto ELSE c_rounds_portable END;
        v_sample PLS_INTEGER := v_least;
        v_took   NUMBER;
        v_best   NUMBER;
        v_rounds PLS_INTEGER;
        v_now    DATE := now_myt;
    BEGIN
        FOR i IN 1 .. 3 LOOP   -- the fastest of three: the others waited for somebody else
            v_took := benchmark(v_sample);
            v_best := LEAST(NVL(v_best, v_took), v_took);
        END LOOP;
        v_rounds := ROUND(v_sample * p_seconds / GREATEST(v_best, 0.001) / 1000) * 1000;
        v_rounds := LEAST(GREATEST(v_rounds, v_least), c_rounds_most);
        MERGE INTO hash_setting h
        USING (SELECT v_path AS path FROM dual) x
           ON (h.path = x.path)
         WHEN MATCHED THEN UPDATE
              SET rounds = GREATEST(h.rounds, v_rounds), seconds = v_best * GREATEST(h.rounds, v_rounds) / v_sample,
                  measured_at = v_now
         WHEN NOT MATCHED THEN INSERT (path, rounds, seconds, measured_at)
              VALUES (v_path, v_rounds, v_best * v_rounds / v_sample, v_now);
        SELECT rounds, seconds INTO v_rounds, v_took FROM hash_setting WHERE path = v_path;
        RETURN 'Password hash: ' || v_rounds || ' rounds, about ' || TO_CHAR(v_took, 'FM990.00') || ' seconds, '
            || CASE v_path WHEN 'CRYPTO' THEN 'with DBMS_CRYPTO.' ELSE 'without DBMS_CRYPTO, which this account may not use.' END;
    END tune;

    -- =================================================================
    -- Passwords, temporary passwords, sessions
    -- =================================================================

    -- A temporary password as typed: case, spaces and hyphens do not matter.
    FUNCTION norm_temp (p_text IN VARCHAR2) RETURN VARCHAR2 IS
    BEGIN
        RETURN UPPER(REGEXP_REPLACE(p_text, '[[:space:]-]', ''));
    END norm_temp;

    -- Why an own password is too easy to guess, or NULL when it is fine.
    -- The length, temporary-password and exact-email checks come first in
    -- change_password; web/js/password.js gives the same answers.
    FUNCTION weak_reason (p_new IN VARCHAR2, p_email IN VARCHAR2) RETURN VARCHAR2 IS
        v_letters  VARCHAR2(256) := LOWER(REGEXP_REPLACE(p_new, '[^[:alpha:]]', ''));
        v_alnum    VARCHAR2(256) := LOWER(REGEXP_REPLACE(p_new, '[^[:alnum:]]', ''));
        v_local    VARCHAR2(256) := LOWER(REGEXP_REPLACE(SUBSTR(p_email, 1, INSTR(p_email || '@', '@') - 1), '[^[:alnum:]]', ''));
        v_seen     VARCHAR2(256);
        v_char     VARCHAR2(4);
    BEGIN
        IF v_local IS NOT NULL AND LENGTH(v_local) >= 4 AND INSTR(v_alnum, v_local) > 0 THEN
            RETURN 'Your password cannot contain your email address.';
        END IF;
        IF v_letters IS NULL THEN
            RETURN 'Use some words, not only numbers and symbols.';
        END IF;
        IF INSTR(c_blocked, ',' || v_letters || ',') > 0 THEN
            RETURN 'That password is too easy to guess. Try three or four words that only you would put together.';
        END IF;
        FOR i IN 1 .. LENGTH(p_new) LOOP
            v_char := LOWER(SUBSTR(p_new, i, 1));
            IF v_seen IS NULL OR INSTR(v_seen, v_char) = 0 THEN
                v_seen := v_seen || v_char;
            END IF;
        END LOOP;
        IF LENGTH(v_seen) < 5 THEN
            RETURN 'That password is too easy to guess. Try three or four words that only you would put together.';
        END IF;
        RETURN NULL;
    END weak_reason;

    PROCEDURE hash_new (p_password IN VARCHAR2, o_salt OUT VARCHAR2, o_hash OUT VARCHAR2, o_rounds OUT PLS_INTEGER) IS
    BEGIN
        o_salt   := stso_secure.random_hex(16);
        o_rounds := default_rounds;
        o_hash   := pbkdf2_hex(p_password, o_salt, o_rounds);
    END hash_new;

    -- One hash with nothing to compare, so a refused sign-in takes as long as a wrong password.
    PROCEDURE dummy_hash IS
        v_hex VARCHAR2(64);
    BEGIN
        v_hex := pbkdf2_hex('no such login', c_dummy_salt, default_rounds);
    END dummy_hash;

    FUNCTION remember_flag (p_remember IN VARCHAR2) RETURN VARCHAR2 IS
    BEGIN
        RETURN CASE WHEN LOWER(TRIM(p_remember)) IN ('1', 'y', 'yes', 'true', 'on') THEN 'Y' ELSE 'N' END;
    END remember_flag;

    -- Does the typed password match the stored hash? A temporary password
    -- is normalised first; an own password is checked exactly as typed.
    FUNCTION password_matches (p_acc IN member_account%ROWTYPE, p_password IN VARCHAR2) RETURN BOOLEAN IS
        v_try  VARCHAR2(32767) := SUBSTR(p_password, 1, c_max_input);
        v_more PLS_INTEGER := default_rounds - p_acc.pw_rounds;
        v_hash VARCHAR2(64);
    BEGIN
        IF p_acc.must_change = 'Y' THEN
            v_try := norm_temp(v_try);
        END IF;
        IF v_try IS NULL THEN
            dummy_hash;
            RETURN FALSE;
        END IF;
        IF pbkdf2_hex(v_try, p_acc.pw_salt, p_acc.pw_rounds) = p_acc.pw_hash THEN
            RETURN TRUE;
        END IF;
        IF v_more > 0 THEN   -- an older hash is quicker: take as long as dummy_hash does
            v_hash := pbkdf2_hex(v_try, c_dummy_salt, v_more);
        END IF;
        RETURN FALSE;
    END password_matches;

    -- Counts a wrong password. The 5th in a row locks for 15 minutes, or
    -- 60 minutes when the login was already locked earlier the same MYT day.
    -- o_locked_secs is set only when this try locks the login.
    PROCEDURE wrong_try (p_acc IN member_account%ROWTYPE, p_now IN DATE, o_locked_secs OUT NUMBER) IS
        v_today  DATE := TRUNC(p_now);
        v_count  PLS_INTEGER;
        v_mins   PLS_INTEGER;
    BEGIN
        o_locked_secs := NULL;
        IF p_acc.failed_count + 1 >= c_max_tries THEN
            v_count := CASE WHEN p_acc.lock_day = v_today THEN NVL(p_acc.lock_count, 0) + 1 ELSE 1 END;
            v_mins  := CASE WHEN v_count >= 2 THEN c_lock_mins_again ELSE c_lock_mins END;
            UPDATE member_account
               SET failed_count = 0,
                   locked_until = p_now + v_mins / 1440,
                   lock_day     = v_today,
                   lock_count   = v_count,
                   wrong_since  = LEAST(wrong_since + 1, 999999)
             WHERE member_id = p_acc.member_id;
            o_locked_secs := v_mins * 60;
            stso_todo.note('student_locked', p_acc.member_id);
        ELSE
            UPDATE member_account
               SET failed_count = failed_count + 1,
                   wrong_since  = LEAST(wrong_since + 1, 999999)
             WHERE member_id = p_acc.member_id;
        END IF;
    END wrong_try;

    PROCEDURE new_session (p_member IN NUMBER, p_remember IN VARCHAR2, p_now IN DATE,
                           o_token OUT VARCHAR2, o_expires OUT DATE) IS
        v_hash member_session.token_hash%TYPE;
    BEGIN
        DELETE FROM member_session
         WHERE token_hash IN (SELECT token_hash FROM member_session WHERE member_id = p_member
                               ORDER BY created_at DESC OFFSET c_max_sessions - 1 ROWS);
        o_token   := stso_secure.random_hex(32);     -- 64 upper-case hex characters
        v_hash    := sha256(o_token);
        o_expires := CASE WHEN p_remember = 'Y' THEN p_now + c_remember_days
                          ELSE p_now + c_session_hrs / 24 END;
        INSERT INTO member_session (token_hash, member_id, created_at, expires_at, remember)
        VALUES (v_hash, p_member, p_now, o_expires, p_remember);
    END new_session;

    -- 200 valid, 401 not signed in, 403 must change the password first
    PROCEDURE find_session (p_token IN VARCHAR2, o_member OUT NUMBER, o_status OUT PLS_INTEGER,
                            o_remember OUT VARCHAR2) IS
        v_hash member_session.token_hash%TYPE;
        v_now  DATE := now_myt;
        v_must member_account.must_change%TYPE;
    BEGIN
        o_member := NULL;
        o_status := 401;
        IF p_token IS NULL OR LENGTH(p_token) <> 64 OR NOT REGEXP_LIKE(p_token, '^[0-9A-Fa-f]{64}$') THEN
            RETURN;
        END IF;
        v_hash := sha256(UPPER(p_token));
        SELECT s.member_id, s.remember, a.must_change
          INTO o_member, o_remember, v_must
          FROM member_session s
          JOIN member_account a ON a.member_id = s.member_id
         WHERE s.token_hash = v_hash
           AND s.expires_at > v_now
           AND a.disabled_at IS NULL;
        o_status := CASE WHEN v_must = 'Y' THEN 403 ELSE 200 END;
    EXCEPTION
        WHEN NO_DATA_FOUND THEN
            o_member := NULL;
            o_status := 401;
    END find_session;

    FUNCTION session_status (p_token IN VARCHAR2) RETURN PLS_INTEGER IS
        v_member   NUMBER;
        v_status   PLS_INTEGER;
        v_remember VARCHAR2(1);
    BEGIN
        find_session(p_token, v_member, v_status, v_remember);
        RETURN v_status;
    END session_status;

    FUNCTION session_member (p_token IN VARCHAR2, p_allow_temp IN VARCHAR2 DEFAULT 'N') RETURN NUMBER IS
        v_member   NUMBER;
        v_status   PLS_INTEGER;
        v_remember VARCHAR2(1);
    BEGIN
        find_session(p_token, v_member, v_status, v_remember);
        IF v_status = 200 OR (v_status = 403 AND p_allow_temp = 'Y') THEN
            RETURN v_member;
        END IF;
        RETURN NULL;
    END session_member;

    FUNCTION is_committee (p_member_id IN NUMBER) RETURN VARCHAR2 IS
        v_post member.committee_post%TYPE;
    BEGIN
        SELECT committee_post INTO v_post FROM member WHERE member_id = p_member_id;
        RETURN CASE WHEN v_post IS NULL THEN 'N' ELSE 'Y' END;
    EXCEPTION
        WHEN NO_DATA_FOUND THEN
            RETURN 'N';
    END is_committee;

    -- =================================================================
    -- Website: sign in, change password, sign out
    -- =================================================================
    PROCEDURE login (p_email       IN  VARCHAR2,
                     p_password    IN  VARCHAR2,
                     p_remember    IN  VARCHAR2,
                     o_status      OUT PLS_INTEGER,
                     o_token       OUT VARCHAR2,
                     o_member      OUT NUMBER,
                     o_expires     OUT DATE,
                     o_must_change OUT VARCHAR2,
                     o_locked_secs OUT NUMBER,
                     o_error       OUT VARCHAR2)
    IS
        v_now    DATE := now_myt;
        v_email  VARCHAR2(800) := LOWER(TRIM(SUBSTR(p_email, 1, 200)));
        v_acc    member_account%ROWTYPE;
        v_found  BOOLEAN;
        v_allowed BOOLEAN;
        v_salt   member_account.pw_salt%TYPE;
        v_hash   member_account.pw_hash%TYPE;
        v_rounds PLS_INTEGER;
    BEGIN
        o_status := 401;
        o_error  := c_wrong;

        BEGIN
            SELECT * INTO v_acc FROM member_account WHERE email = v_email FOR UPDATE;
            v_found := TRUE;
        EXCEPTION
            WHEN NO_DATA_FOUND THEN
                v_found := FALSE;
        END;

        IF p_password IS NULL OR v_email IS NULL THEN
            dummy_hash;
            RETURN;
        END IF;

        -- Unknown email or turned-off login: the same 401 as a wrong password, after one
        -- hash so the answer takes as long, and the same lock after 5 tries. So nobody can
        -- find out which emails have a login.
        IF NOT v_found OR v_acc.disabled_at IS NOT NULL THEN
            stso_secure.take('login', v_email, c_lock_mins_again, v_allowed, o_locked_secs);
            IF v_allowed THEN
                dummy_hash;
            END IF;
            IF o_locked_secs > 0 THEN
                o_status := 423;
                o_error  := stso_secure.wait_words(o_locked_secs);
            ELSE
                o_locked_secs := NULL;
            END IF;
            RETURN;
        END IF;

        IF v_acc.locked_until > v_now THEN
            o_status      := 423;
            o_locked_secs := ROUND((v_acc.locked_until - v_now) * 86400);   -- DATEs are whole seconds
            o_error       := stso_secure.wait_words(o_locked_secs);
            RETURN;
        END IF;

        IF NOT password_matches(v_acc, p_password) THEN
            wrong_try(v_acc, v_now, o_locked_secs);
            IF o_locked_secs IS NOT NULL THEN
                o_status := 423;
                o_error  := stso_secure.wait_words(o_locked_secs);
            END IF;
            RETURN;
        END IF;

        -- Right temporary password, but too old (checked only after the password,
        -- so nobody learns that a login is waiting for its first sign-in).
        IF v_acc.must_change = 'Y' AND (v_acc.temp_expires IS NULL OR v_acc.temp_expires <= v_now) THEN
            o_status := 410;
            o_error  := c_expired;
            RETURN;
        END IF;

        g_last  := v_acc.last_login;
        g_wrong := v_acc.wrong_since;
        UPDATE member_account
           SET failed_count = 0, locked_until = NULL, wrong_since = 0, last_login = v_now
         WHERE member_id = v_acc.member_id;

        -- The default rounds were raised since this password was hashed: hash it again.
        IF v_acc.must_change = 'N' AND v_acc.pw_rounds < default_rounds THEN
            hash_new(SUBSTR(p_password, 1, c_max_input), v_salt, v_hash, v_rounds);
            UPDATE member_account
               SET pw_salt = v_salt, pw_hash = v_hash, pw_rounds = v_rounds
             WHERE member_id = v_acc.member_id;
        END IF;

        DELETE FROM member_session WHERE expires_at <= v_now;
        new_session(v_acc.member_id, remember_flag(p_remember), v_now, o_token, o_expires);
        o_member      := v_acc.member_id;
        o_must_change := v_acc.must_change;
        o_status      := 200;
        o_error       := NULL;
    END login;

    PROCEDURE change_password (p_token   IN  VARCHAR2,
                               p_old     IN  VARCHAR2,
                               p_new     IN  VARCHAR2,
                               o_status  OUT PLS_INTEGER,
                               o_token   OUT VARCHAR2,
                               o_member  OUT NUMBER,
                               o_expires OUT DATE,
                               o_error   OUT VARCHAR2)
    IS
        v_now      DATE := now_myt;
        v_member   NUMBER;
        v_status   PLS_INTEGER;
        v_remember VARCHAR2(1);
        v_acc      member_account%ROWTYPE;
        v_secs     NUMBER;
        v_salt     member_account.pw_salt%TYPE;
        v_hash     member_account.pw_hash%TYPE;
        v_rounds   PLS_INTEGER;
    BEGIN
        o_status := 400;
        find_session(p_token, v_member, v_status, v_remember);
        IF v_status = 401 THEN
            o_status := 401;
            o_error  := c_signin;
            RETURN;
        END IF;

        SELECT * INTO v_acc FROM member_account WHERE member_id = v_member FOR UPDATE;

        IF v_acc.locked_until > v_now THEN
            o_error := stso_secure.wait_words(ROUND((v_acc.locked_until - v_now) * 86400));
            RETURN;
        END IF;
        IF p_old IS NULL THEN
            o_error := 'Type your current password.';
            RETURN;
        END IF;
        IF NOT password_matches(v_acc, p_old) THEN
            wrong_try(v_acc, v_now, v_secs);
            o_error := CASE WHEN v_secs IS NOT NULL THEN stso_secure.wait_words(v_secs)
                            ELSE 'Your current password is wrong.' END;
            RETURN;
        END IF;
        IF v_acc.must_change = 'Y' AND (v_acc.temp_expires IS NULL OR v_acc.temp_expires <= v_now) THEN
            o_error := c_expired;
            RETURN;
        END IF;

        -- the rules for an own password (docs/LOGIN_API.md)
        IF p_new IS NULL OR LENGTH(p_new) NOT BETWEEN c_pw_min AND c_pw_max THEN
            o_error := 'Your new password must be ' || c_pw_min || ' to ' || c_pw_max || ' characters long.';
            RETURN;
        END IF;
        IF v_acc.must_change = 'Y' AND norm_temp(p_new) = norm_temp(p_old) THEN
            o_error := 'Choose a password that is different from your temporary password.';
            RETURN;
        END IF;
        IF LOWER(TRIM(p_new)) = v_acc.email THEN
            o_error := 'Your password cannot be your email address.';
            RETURN;
        END IF;
        o_error := weak_reason(p_new, v_acc.email);
        IF o_error IS NOT NULL THEN
            RETURN;
        END IF;

        hash_new(p_new, v_salt, v_hash, v_rounds);
        UPDATE member_account
           SET pw_salt = v_salt, pw_hash = v_hash, pw_rounds = v_rounds,
               must_change = 'N', temp_expires = NULL,
               failed_count = 0, locked_until = NULL
         WHERE member_id = v_member;

        -- every other browser signs out; this one gets a fresh token
        DELETE FROM member_session WHERE member_id = v_member;
        new_session(v_member, NVL(v_remember, 'N'), v_now, o_token, o_expires);
        stso_todo.mail_password(v_member, v_acc.must_change);   -- so that nobody can change it unnoticed
        o_member := v_member;
        o_status := 200;
        o_error  := NULL;
    END change_password;

    PROCEDURE logout (p_token IN VARCHAR2, p_everywhere IN VARCHAR2 DEFAULT NULL) IS
        v_hash   member_session.token_hash%TYPE;
        v_member NUMBER;
    BEGIN
        IF p_everywhere = '1' THEN
            v_member := session_member(p_token, 'Y');
            DELETE FROM member_session WHERE member_id = v_member;
        ELSIF p_token IS NOT NULL AND LENGTH(p_token) = 64 AND REGEXP_LIKE(p_token, '^[0-9A-Fa-f]{64}$') THEN
            v_hash := sha256(UPPER(p_token));
            DELETE FROM member_session WHERE token_hash = v_hash;
        END IF;
    END logout;

    -- =================================================================
    -- Teachers
    -- =================================================================
    FUNCTION clean_email (p_email IN VARCHAR2) RETURN VARCHAR2 IS
        v_email VARCHAR2(32767) := LOWER(TRIM(p_email));
    BEGIN
        IF v_email IS NULL OR LENGTH(v_email) > 120
           OR NOT REGEXP_LIKE(v_email, '^[a-z0-9._%+-]+@moe-dl\.edu\.my$') THEN
            RAISE_APPLICATION_ERROR(-20302,
                'Type the student''s MOE email. It must end in @moe-dl.edu.my.');
        END IF;
        RETURN v_email;
    END clean_email;

    PROCEDURE email_free (p_email IN VARCHAR2, p_member_id IN NUMBER) IS
        v_name member.full_name%TYPE;
    BEGIN
        SELECT MIN(m.full_name) INTO v_name
          FROM member_account a
          JOIN member m ON m.member_id = a.member_id
         WHERE a.email = p_email
           AND a.member_id <> p_member_id;
        IF v_name IS NOT NULL THEN
            RAISE_APPLICATION_ERROR(-20303, 'That email is already used by ' || v_name || '.');
        END IF;
    END email_free;

    -- The member's name (row locked), or an error when the member is not on the list.
    FUNCTION member_name (p_member_id IN NUMBER) RETURN VARCHAR2 IS
        v_name member.full_name%TYPE;
    BEGIN
        SELECT full_name INTO v_name FROM member WHERE member_id = p_member_id FOR UPDATE;
        RETURN v_name;
    EXCEPTION
        WHEN NO_DATA_FOUND THEN
            RAISE_APPLICATION_ERROR(-20301, 'That member is not on the member list. Refresh the list.');
    END member_name;

    -- The member's name, or an error when the member has no login yet.
    FUNCTION account_name (p_member_id IN NUMBER) RETURN VARCHAR2 IS
        v_name member.full_name%TYPE := member_name(p_member_id);
        v_n    PLS_INTEGER;
    BEGIN
        SELECT COUNT(*) INTO v_n FROM member_account WHERE member_id = p_member_id;
        IF v_n = 0 THEN
            RAISE_APPLICATION_ERROR(-20305, v_name || ' has no login yet. Use Create login.');
        END IF;
        RETURN v_name;
    END account_name;

    PROCEDURE create_login (p_member_id IN NUMBER, p_email IN VARCHAR2, p_by IN VARCHAR2,
                            o_temp OUT VARCHAR2, o_expires OUT DATE) IS
        v_name   member.full_name%TYPE := member_name(p_member_id);
        v_email  member_account.email%TYPE;
        v_now    DATE := now_myt;
        v_n      PLS_INTEGER;
        v_temp   VARCHAR2(8);
        v_salt   member_account.pw_salt%TYPE;
        v_hash   member_account.pw_hash%TYPE;
        v_rounds PLS_INTEGER;
    BEGIN
        SELECT COUNT(*) INTO v_n FROM member_account WHERE member_id = p_member_id;
        IF v_n > 0 THEN
            RAISE_APPLICATION_ERROR(-20304, v_name || ' already has a login. Use Reset password instead.');
        END IF;
        v_email := clean_email(p_email);
        email_free(v_email, p_member_id);

        v_temp := stso_secure.new_code;
        hash_new(v_temp, v_salt, v_hash, v_rounds);
        o_expires := v_now + c_temp_days;
        BEGIN
            INSERT INTO member_account (member_id, email, pw_salt, pw_hash, pw_rounds, must_change,
                                        temp_expires, failed_count, lock_count, created_by, created_at)
            VALUES (p_member_id, v_email, v_salt, v_hash, v_rounds, 'Y',
                    o_expires, 0, 0, SUBSTR(p_by, 1, 255), v_now);
        EXCEPTION
            WHEN DUP_VAL_ON_INDEX THEN
                RAISE_APPLICATION_ERROR(-20303, 'That email is already used by another member.');
        END;
        o_temp := SUBSTR(v_temp, 1, 4) || '-' || SUBSTR(v_temp, 5, 4);
    END create_login;

    PROCEDURE reset_password (p_member_id IN NUMBER, o_temp OUT VARCHAR2, o_expires OUT DATE) IS
        v_name   member.full_name%TYPE := account_name(p_member_id);
        v_temp   VARCHAR2(8) := stso_secure.new_code;
        v_salt   member_account.pw_salt%TYPE;
        v_hash   member_account.pw_hash%TYPE;
        v_rounds PLS_INTEGER;
    BEGIN
        hash_new(v_temp, v_salt, v_hash, v_rounds);
        o_expires := now_myt + c_temp_days;
        UPDATE member_account
           SET pw_salt = v_salt, pw_hash = v_hash, pw_rounds = v_rounds,
               must_change = 'Y', temp_expires = o_expires,
               failed_count = 0, locked_until = NULL, lock_day = NULL, lock_count = 0,
               disabled_at = NULL
         WHERE member_id = p_member_id;
        DELETE FROM member_session WHERE member_id = p_member_id;
        o_temp := SUBSTR(v_temp, 1, 4) || '-' || SUBSTR(v_temp, 5, 4);
    END reset_password;

    PROCEDURE change_email (p_member_id IN NUMBER, p_email IN VARCHAR2) IS
        v_name  member.full_name%TYPE := account_name(p_member_id);
        v_email member_account.email%TYPE := clean_email(p_email);
    BEGIN
        email_free(v_email, p_member_id);
        BEGIN
            -- Emails to students (26) go to an address that somebody has signed in with. Not to
            -- a new one, which could be mistyped, until then.
            UPDATE member_account
               SET last_login = CASE WHEN email = v_email THEN last_login END, email = v_email
             WHERE member_id = p_member_id;
        EXCEPTION
            WHEN DUP_VAL_ON_INDEX THEN
                RAISE_APPLICATION_ERROR(-20303, 'That email is already used by another member.');
        END;
        DELETE FROM member_session WHERE member_id = p_member_id;
    END change_email;

    PROCEDURE unlock_login (p_member_id IN NUMBER) IS
        v_name member.full_name%TYPE := account_name(p_member_id);
    BEGIN
        UPDATE member_account
           SET failed_count = 0, locked_until = NULL, lock_day = NULL, lock_count = 0
         WHERE member_id = p_member_id;
    END unlock_login;

    PROCEDURE disable_login (p_member_id IN NUMBER) IS
        v_name member.full_name%TYPE := account_name(p_member_id);
    BEGIN
        UPDATE member_account
           SET disabled_at = NVL(disabled_at, now_myt)
         WHERE member_id = p_member_id;
        DELETE FROM member_session WHERE member_id = p_member_id;
    END disable_login;

    PROCEDURE teacher_ajax IS
        v_user   VARCHAR2(255) := SYS_CONTEXT('APEX$SESSION', 'APP_USER');
        v_job    VARCHAR2(80)  := SUBSTR(apex_application.g_x01, 1, 20);
        v_member NUMBER;
        v_now    DATE := now_myt;
        v_temp   VARCHAR2(9);
        v_exp    DATE;
        v_msg    VARCHAR2(400);
        v_name   member.full_name%TYPE;
        v_class  member.class_name%TYPE;
        v_email  member_account.email%TYPE;
        v_cur    SYS_REFCURSOR;
    BEGIN
        -- the same guard as stso_receipts.ajax
        IF NVL(apex_application.g_flow_id, 0) <> 166554 OR NVL(apex_application.g_flow_step_id, 0) <> 1
           OR v_user IS NULL OR NOT apex_authentication.is_authenticated THEN
            RAISE_APPLICATION_ERROR(-20308, 'Teachers app sign-in required.');
        END IF;
        v_member := TO_NUMBER(apex_application.g_x02 DEFAULT NULL ON CONVERSION ERROR);

        IF v_job = 'login_list' THEN
            OPEN v_cur FOR
                SELECT m.member_id      AS "member_id",
                       m.full_name      AS "name",
                       m.class_name     AS "class_name",
                       m.committee_post AS "post",
                       a.email          AS "email",
                       CASE
                           WHEN a.member_id IS NULL                          THEN 'none'
                           WHEN a.disabled_at IS NOT NULL                    THEN 'off'
                           WHEN a.locked_until > v_now                       THEN 'locked'
                           WHEN a.must_change = 'Y' AND a.temp_expires <= v_now THEN 'expired'
                           WHEN a.must_change = 'Y'                          THEN 'temp'
                           ELSE 'active'
                       END              AS "state",
                       CASE WHEN a.locked_until > v_now
                            THEN TO_CHAR(a.locked_until, 'YYYY-MM-DD HH24:MI') END AS "locked_until",
                       TO_CHAR(a.last_login, 'YYYY-MM-DD HH24:MI')                 AS "last_login"
                  FROM member m
                  LEFT JOIN member_account a ON a.member_id = m.member_id
                 ORDER BY m.class_name, m.full_name;
            apex_json.open_object;
            apex_json.write('ok', TRUE);
            apex_json.write('message', v_msg, p_write_null => TRUE);
            apex_json.write('items', v_cur);
            apex_json.close_object;
            RETURN;
        END IF;

        CASE v_job
            WHEN 'login_create' THEN
                create_login(v_member, apex_application.g_x03, v_user, v_temp, v_exp);
                v_msg := 'Login created for ' || member_name(v_member) || '. Give them the slip.';
            WHEN 'login_reset' THEN
                reset_password(v_member, v_temp, v_exp);
                v_msg := 'New temporary password for ' || member_name(v_member)
                      || '. Their old sessions have ended. Give them the slip.';
            WHEN 'login_email' THEN
                change_email(v_member, apex_application.g_x03);
                v_msg := 'Email changed for ' || member_name(v_member) || '. They need to sign in again.';
            WHEN 'login_unlock' THEN
                unlock_login(v_member);
                v_msg := member_name(v_member) || ' can sign in again.';
            WHEN 'login_off' THEN
                disable_login(v_member);
                v_msg := 'Login turned off for ' || member_name(v_member) || '.';
            ELSE
                RAISE_APPLICATION_ERROR(-20307, 'Unknown job.');
        END CASE;

        IF v_temp IS NOT NULL THEN
            SELECT m.full_name, m.class_name, a.email
              INTO v_name, v_class, v_email
              FROM member m
              JOIN member_account a ON a.member_id = m.member_id
             WHERE m.member_id = v_member;
        END IF;
        COMMIT;

        apex_json.open_object;
        apex_json.write('ok', TRUE);
        apex_json.write('message', v_msg);
        IF v_temp IS NOT NULL THEN
            apex_json.open_object('slip');
            apex_json.write('name', v_name);
            apex_json.write('class_name', v_class);
            apex_json.write('email', v_email);
            apex_json.write('temp_password', v_temp);
            apex_json.write('expires', TO_CHAR(v_exp, 'YYYY-MM-DD'));
            apex_json.close_object;
        END IF;
        apex_json.close_object;
    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK;
            v_msg := stso_todo.friendly(SQLCODE, SQLERRM);
            apex_json.open_object;
            apex_json.write('ok', FALSE);
            apex_json.write('message', v_msg);
            apex_json.close_object;
    END teacher_ajax;

    -- =================================================================
    -- submit_request (09_rest_api.sql) for a signed-in member.
    -- The same rules and messages; only "who is asking" comes from the
    -- session instead of name, class and IC. It does not commit.
    -- =================================================================
    PROCEDURE submit_request_for (p_member_id IN  NUMBER,
                                  p_codes     IN  VARCHAR2,
                                  p_due       IN  VARCHAR2,
                                  p_remark    IN  VARCHAR2,
                                  o_loan_id   OUT NUMBER,
                                  o_due       OUT DATE,
                                  o_error     OUT VARCHAR2)
    IS
        v_member   member.member_id%TYPE;
        v_code1    VARCHAR2(100);
        v_code2    VARCHAR2(100);
        v_extra    VARCHAR2(100);
        v_asked    PLS_INTEGER;
        v_held     PLS_INTEGER;
        v_waiting  loan.loan_id%TYPE;
        v_remark   loan_item.remark%TYPE;
        v_today    DATE := TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24);

        -- why an instrument cannot be asked for, or NULL when it can
        FUNCTION not_lendable (p_code IN VARCHAR2) RETURN VARCHAR2 IS
            v_cond  instrument.condition_grade%TYPE;
            v_out   PLS_INTEGER;
        BEGIN
            SELECT condition_grade INTO v_cond
              FROM instrument
             WHERE instrument_code = p_code;
            IF v_cond NOT IN ('Good', 'Fair') THEN                          -- BR8
                RETURN p_code || ' is ' || LOWER(v_cond) || ' and cannot be lent.';
            END IF;
            SELECT COUNT(*) INTO v_out
              FROM v_open_items
             WHERE instrument_code = p_code;
            IF v_out > 0 THEN                                               -- BR8
                RETURN p_code || ' is out on loan. Choose a free instrument.';
            END IF;
            RETURN NULL;
        EXCEPTION
            WHEN NO_DATA_FOUND THEN
                RETURN p_code || ' is not in the instrument list.';
        END not_lendable;
    BEGIN
        -- 1. who is asking (FOR UPDATE locks the member row to prevent double-submit races)
        BEGIN
            SELECT member_id INTO v_member
              FROM member
             WHERE member_id = p_member_id
               FOR UPDATE;
        EXCEPTION
            WHEN NO_DATA_FOUND THEN
                o_error := c_signin;
                RETURN;
        END;

        -- 2. what they ask for: 1 or 2 different instruments (BR6)
        v_code1 := stso_secure.plain_text(REGEXP_SUBSTR(p_codes, '[^,]+', 1, 1), 25);
        v_code2 := stso_secure.plain_text(REGEXP_SUBSTR(p_codes, '[^,]+', 1, 2), 25);
        v_extra := stso_secure.plain_text(REGEXP_SUBSTR(p_codes, '[^,]+', 1, 3), 25);
        IF v_code1 IS NULL THEN
            o_error := 'Choose at least one instrument.';
            RETURN;
        ELSIF v_extra IS NOT NULL THEN
            o_error := 'One request covers at most 2 instruments.';
            RETURN;
        ELSIF v_code1 = v_code2 THEN
            v_code2 := NULL;
        END IF;
        o_error := not_lendable(v_code1);
        IF o_error IS NULL AND v_code2 IS NOT NULL THEN
            o_error := not_lendable(v_code2);
        END IF;
        IF o_error IS NOT NULL THEN
            RETURN;
        END IF;
        v_asked := CASE WHEN v_code2 IS NULL THEN 1 ELSE 2 END;

        -- 3. one waiting request at a time, and never more than 2 held (BR6)
        SELECT MIN(loan_id) INTO v_waiting
          FROM loan
         WHERE member_id = v_member
           AND status = 'Pending';
        IF v_waiting IS NOT NULL THEN
            o_error := 'Your request ' || v_waiting || ' is still waiting for a teacher. '
                    || 'To ask for something else, withdraw it under My Request first.';
            RETURN;
        END IF;
        SELECT COUNT(*) INTO v_held
          FROM v_open_items
         WHERE member_id = v_member;
        IF v_held + v_asked > 2 THEN
            o_error := 'You already hold ' || v_held || ' instrument'
                    || CASE WHEN v_held = 1 THEN '' ELSE 's' END
                    || '. Nobody holds more than 2 at a time.';
            RETURN;
        END IF;

        -- 4. until when: the last day of a month, within a year (BR9)
        IF p_due IS NOT NULL AND REGEXP_LIKE(TRIM(p_due), '^[0-9]{4}-(0[1-9]|1[0-2])$') THEN
            o_due := LAST_DAY(TO_DATE(TRIM(p_due) || '-01', 'YYYY-MM-DD'));
        ELSE
            o_due := NULL;
        END IF;
        IF o_due IS NULL OR o_due <= v_today OR o_due > ADD_MONTHS(v_today, 12) THEN
            o_error := 'Choose a return month within the next 12 months.';
            o_due := NULL;
            RETURN;
        END IF;

        -- 5. the request: Pending until a teacher decides (BR7)
        v_remark := SUBSTRB(stso_secure.plain_text(p_remark), 1, 200);
        INSERT INTO loan (member_id, request_date, status, due_date)
        VALUES (v_member, v_today, 'Pending', o_due)
        RETURNING loan_id INTO o_loan_id;

        INSERT INTO loan_item (loan_id, instrument_code, remark)
        VALUES (o_loan_id, v_code1, v_remark);
        IF v_code2 IS NOT NULL THEN
            INSERT INTO loan_item (loan_id, instrument_code, remark)
            VALUES (o_loan_id, v_code2, v_remark);
        END IF;
    EXCEPTION
        WHEN OTHERS THEN
            o_loan_id := NULL;
            o_due := NULL;
            IF SQLCODE BETWEEN -20999 AND -20000 THEN
                -- "DoubleBass-1 stays at school. ..." (18_club_loans.sql) says it all by itself.
                o_error := CASE WHEN SQLCODE = -20601 THEN '' ELSE 'The database refused the request: ' END
                        || REGEXP_REPLACE(REGEXP_SUBSTR(SQLERRM, '[^' || CHR(10) || ']+'),
                                          '^ORA-[0-9]+: (BR[0-9]+: )?');
            ELSE   -- what Oracle says can hold the values of a row, so it only goes to the error log
                stso_todo.note_error('request', SQLCODE, SQLERRM);
                o_error := 'Something went wrong on the server. Nothing was sent. Try again in a minute.';
            END IF;
    END submit_request_for;

    -- The request goes, and with it its instruments, its signatures and an email that has not
    -- been sent (all ON DELETE CASCADE). The activity log keeps who withdrew what, and when.
    -- It does not commit.
    PROCEDURE withdraw_request (p_member_id IN  NUMBER,
                                p_loan_id   IN  NUMBER,
                                o_status    OUT PLS_INTEGER,
                                o_error     OUT VARCHAR2)
    IS
        v_today   DATE := TRUNC(now_myt);
        v_status  loan.status%TYPE;
        v_codes   VARCHAR2(400);
    BEGIN
        -- Locked until the end: a teacher who decides it now does so before this, or not at all.
        BEGIN
            SELECT status INTO v_status
              FROM loan
             WHERE loan_id   = p_loan_id
               AND member_id = p_member_id
               FOR UPDATE;
        EXCEPTION
            WHEN NO_DATA_FOUND THEN
                o_status := 404;
                o_error  := 'You have no request with that number.';
                RETURN;
        END;
        o_status := 400;
        IF v_status <> 'Pending' THEN
            o_error := CASE v_status
                           WHEN 'Approved' THEN 'A teacher has already approved request ' || p_loan_id
                                                || '. If you do not need it any more, tell an orchestra teacher.'
                           WHEN 'Rejected' THEN 'A teacher has already turned down request ' || p_loan_id || ', so there is nothing to withdraw.'
                           ELSE 'Request ' || p_loan_id || ' is closed, so there is nothing to withdraw.'
                       END;
            RETURN;
        END IF;

        -- One request at a time keeps the teachers' list short. Withdrawing opens the way
        -- to the next one, so that has a limit of its own.
        UPDATE member_account
           SET withdrawn_count = CASE WHEN withdrawn_day = v_today THEN withdrawn_count + 1 ELSE 1 END,
               withdrawn_day   = v_today
         WHERE member_id = p_member_id
           AND (withdrawn_day IS NULL OR withdrawn_day <> v_today OR withdrawn_count < c_withdrawals);
        IF SQL%ROWCOUNT = 0 THEN
            o_error := 'You have withdrawn ' || c_withdrawals || ' requests today, and that is the most for one day. '
                    || 'Ask an orchestra teacher to turn this one down.';
            RETURN;
        END IF;

        SELECT LISTAGG(instrument_code, ',') WITHIN GROUP (ORDER BY instrument_code) INTO v_codes
          FROM loan_item
         WHERE loan_id = p_loan_id;
        DELETE FROM loan WHERE loan_id = p_loan_id;
        stso_todo.note('withdraw', p_member_id, p_kind => 'job', p_loan_id => p_loan_id, p_codes => v_codes);
        o_status := 200;
    END withdraw_request;

    -- =================================================================
    -- JSON for the website (APEX_JSON writes to the ORDS response)
    -- =================================================================

    -- "me": {"member_id":1,"name":"…","class_name":"…","email":"…","committee":true,"post":"President",
    --        "browsers":1,"emails":true}
    PROCEDURE write_me (p_member_id IN NUMBER) IS
        v_name  member.full_name%TYPE;
        v_class member.class_name%TYPE;
        v_post  member.committee_post%TYPE;
        v_email member_account.email%TYPE;
        v_now   DATE := now_myt;
        v_n     PLS_INTEGER;
    BEGIN
        SELECT m.full_name, m.class_name, m.committee_post, a.email
          INTO v_name, v_class, v_post, v_email
          FROM member m
          JOIN member_account a ON a.member_id = m.member_id
         WHERE m.member_id = p_member_id;
        SELECT COUNT(*) INTO v_n FROM member_session WHERE member_id = p_member_id AND expires_at > v_now;
        APEX_JSON.OPEN_OBJECT('me');
        APEX_JSON.WRITE('member_id', p_member_id);
        APEX_JSON.WRITE('name', v_name);
        APEX_JSON.WRITE('class_name', v_class);
        APEX_JSON.WRITE('email', v_email);
        APEX_JSON.WRITE('committee', v_post IS NOT NULL);
        APEX_JSON.WRITE('post', v_post, p_write_null => TRUE);
        APEX_JSON.WRITE('browsers', v_n);
        APEX_JSON.WRITE('emails', stso_todo.mail_is_on);
        APEX_JSON.CLOSE_OBJECT;
    END write_me;

    -- me/data: the same shapes as GET summary, GET stock, GET instruments and
    -- POST status, plus holders, the register, every price, the total worth and the fees
    -- (committee/data) for committee members. Others see the price of what they can borrow,
    -- because it is in the agreement they sign, and of nothing else.
    -- APEX_JSON uses the cursor column names, so every alias is quoted.
    PROCEDURE write_data (p_member_id IN NUMBER) IS
        v_today     DATE := TRUNC(now_myt);
        v_as_of     VARCHAR2(30) := TO_CHAR(now_myt, 'YYYY-MM-DD"T"HH24:MI:SS"+08:00"');
        v_committee BOOLEAN := is_committee(p_member_id) = 'Y';
        v_cur       SYS_REFCURSOR;
        v_proofs    PLS_INTEGER;
        v_parents   PLS_INTEGER;
        v_clubs     PLS_INTEGER;
        v_section   section.section_name%TYPE;
        v_sql       VARCHAR2(4000);
        v_instr     NUMBER;
        v_avail     NUMBER;
        v_on_loan   NUMBER;
        v_overdue   NUMBER;
        v_damaged   NUMBER;
        v_members   NUMBER;
        v_pending   NUMBER;
        v_assets    NUMBER;
        v_fees      NUMBER;
    BEGIN
        write_me(p_member_id);

        SELECT (SELECT COUNT(*) FROM instrument WHERE condition_grade <> 'Written Off'),
               (SELECT NVL(SUM(available), 0) FROM v_stock_dashboard),
               (SELECT COUNT(*) FROM v_open_items),
               (SELECT COUNT(*) FROM v_open_items
                 WHERE borrow_date IS NOT NULL AND due_date < v_today),
               (SELECT COUNT(*) FROM instrument i
                 WHERE i.condition_grade = 'Damaged'
                   AND NOT EXISTS (SELECT 1 FROM v_open_items o
                                    WHERE o.instrument_code = i.instrument_code)),
               (SELECT COUNT(*) FROM member),
               (SELECT COUNT(*) FROM loan WHERE status = 'Pending'),
               (SELECT NVL(SUM(price_rm), 0) FROM instrument WHERE condition_grade <> 'Written Off'),
               (SELECT NVL(SUM(r.fee_rm), 0) FROM payment p JOIN rental_rate r ON r.rate_code = p.rate_code)
          INTO v_instr, v_avail, v_on_loan, v_overdue, v_damaged, v_members, v_pending, v_assets, v_fees
          FROM dual;
        APEX_JSON.OPEN_OBJECT('summary');
        APEX_JSON.WRITE('instruments', v_instr);
        APEX_JSON.WRITE('available', v_avail);
        APEX_JSON.WRITE('on_loan', v_on_loan);
        APEX_JSON.WRITE('overdue', v_overdue);
        APEX_JSON.WRITE('damaged', v_damaged);
        APEX_JSON.WRITE('members', v_members);
        APEX_JSON.WRITE('pending_requests', v_pending);
        IF v_committee THEN
            APEX_JSON.WRITE('asset_value_rm', v_assets);
            APEX_JSON.WRITE('fees_collected_rm', v_fees);
        END IF;
        APEX_JSON.WRITE('as_of', v_as_of);
        APEX_JSON.CLOSE_OBJECT;

        OPEN v_cur FOR
            SELECT no AS "no", instrument AS "section", codes AS "codes", total AS "total",
                   available AS "available", on_loan AS "on_loan", damaged AS "damaged"
              FROM v_stock_dashboard
             ORDER BY no;
        APEX_JSON.WRITE('stock', v_cur);

        -- 18_club_loans.sql is optional, so what needs its tables is dynamic
        SELECT COUNT(*) INTO v_clubs FROM user_tables WHERE table_name = 'CLUB_LOAN_ITEM';
        IF v_committee THEN
            OPEN v_cur FOR
                SELECT i.instrument_code AS "code", s.section_name AS "section", i.brand AS "brand",
                       i.condition_grade AS "condition", i.price_rm AS "price_rm", i.remark AS "remark",
                       CASE
                           WHEN o.instrument_code IS NOT NULL AND o.borrow_date IS NOT NULL
                                AND o.due_date < v_today            THEN 'Overdue'
                           WHEN o.instrument_code IS NOT NULL     THEN 'On loan'
                           WHEN i.condition_grade = 'Written Off' THEN 'Written off'
                           WHEN i.condition_grade = 'Damaged'     THEN 'Damaged'
                           ELSE 'Available'
                       END AS "state",
                       TO_CHAR(o.due_date, 'YYYY-MM-DD')    AS "due_date",
                       m.full_name AS "holder", m.class_name AS "holder_class", o.loan_id AS "loan_id",
                       TO_CHAR(o.borrow_date, 'YYYY-MM-DD') AS "borrow_date",
                       (SELECT NULLIF(COUNT(DISTINCT l.member_id), 0)
                          FROM loan_item li JOIN loan l ON l.loan_id = li.loan_id
                         WHERE li.instrument_code = i.instrument_code
                           AND l.status = 'Pending' AND l.member_id <> p_member_id) AS "asked"
                  FROM instrument i
                  JOIN section s           ON s.section_id = i.section_id
                  LEFT JOIN v_open_items o ON o.instrument_code = i.instrument_code
                  LEFT JOIN member m       ON m.member_id = o.member_id
                 ORDER BY s.section_name, LENGTH(i.instrument_code), i.instrument_code;
        ELSE
            v_sql := q'[
SELECT i.instrument_code AS "code", s.section_name AS "section", i.brand AS "brand",
       i.condition_grade AS "condition",
       CASE WHEN o.instrument_code IS NULL AND i.condition_grade IN ('Good', 'Fair')
]'
                  || CASE WHEN v_clubs > 0 THEN q'[ AND NOT EXISTS (SELECT 1 FROM school_only_section x WHERE x.section_id = i.section_id)]' END
                  || q'[
            THEN i.price_rm END AS "price_rm",
       i.remark AS "remark",
       CASE
           WHEN o.instrument_code IS NOT NULL AND o.borrow_date IS NOT NULL
                AND o.due_date < :today            THEN 'Overdue'
           WHEN o.instrument_code IS NOT NULL     THEN 'On loan'
           WHEN i.condition_grade = 'Written Off' THEN 'Written off'
           WHEN i.condition_grade = 'Damaged'     THEN 'Damaged'
           ELSE 'Available'
       END AS "state",
       TO_CHAR(o.due_date, 'YYYY-MM-DD') AS "due_date",
       (SELECT NULLIF(COUNT(DISTINCT l.member_id), 0)
          FROM loan_item li JOIN loan l ON l.loan_id = li.loan_id
         WHERE li.instrument_code = i.instrument_code
           AND l.status = 'Pending' AND l.member_id <> :member_id) AS "asked"
  FROM instrument i
  JOIN section s           ON s.section_id = i.section_id
  LEFT JOIN v_open_items o ON o.instrument_code = i.instrument_code
 ORDER BY s.section_name, LENGTH(i.instrument_code), i.instrument_code]';
            OPEN v_cur FOR v_sql USING v_today, p_member_id;
        END IF;
        APEX_JSON.WRITE('instruments', v_cur);

        -- From 18_club_loans.sql: the sections that are not lent to students and, for the
        -- committee, which club has what.
        IF v_clubs > 0 THEN
            APEX_JSON.OPEN_ARRAY('school_only');
            OPEN v_cur FOR 'SELECT s.section_name FROM school_only_section o JOIN section s ON s.section_id = o.section_id ORDER BY s.section_name';
            LOOP
                FETCH v_cur INTO v_section;
                EXIT WHEN v_cur%NOTFOUND;
                APEX_JSON.WRITE(v_section);
            END LOOP;
            CLOSE v_cur;
            APEX_JSON.CLOSE_ARRAY;
            IF v_committee THEN
                OPEN v_cur FOR 'SELECT ci.instrument_code AS "code", c.club_name AS "club" FROM club_loan_item ci '
                    || 'JOIN club_loan c ON c.club_loan_id = ci.club_loan_id WHERE ci.returned_on IS NULL ORDER BY ci.instrument_code';
                APEX_JSON.WRITE('club_items', v_cur);
            END IF;
        END IF;

        -- This member's requests, as POST status returns them. payment_proof
        -- (12_payment_proofs.sql) and the signatures (15_loan_signature.sql) are
        -- optional, so this query is dynamic.
        SELECT COUNT(*) INTO v_proofs FROM user_tables WHERE table_name = 'PAYMENT_PROOF';
        SELECT COUNT(*) INTO v_parents FROM user_tables WHERE table_name = 'LOAN_AGREEMENT_PARENT';
        v_sql := q'[
SELECT r.loan_id AS "loan_id", r.instrument_code AS "instrument_code",
       r.section_name AS "section_name", r.brand AS "brand", r.status AS "status",
       TO_CHAR(r.request_date, 'YYYY-MM-DD')  AS "request_date",
       TO_CHAR(r.decision_date, 'YYYY-MM-DD') AS "decision_date",
       TO_CHAR(r.borrow_date, 'YYYY-MM-DD')   AS "borrow_date",
       TO_CHAR(r.due_date, 'YYYY-MM-DD')      AS "due_date",
       TO_CHAR(r.return_date, 'YYYY-MM-DD')   AS "return_date",
       r.remark AS "remark", r.item_state AS "item_state",
       (SELECT rr.fee_rm FROM payment p JOIN rental_rate rr ON rr.rate_code = p.rate_code
         WHERE p.loan_id = r.loan_id) AS "fee_paid_rm",
       CASE WHEN r.item_state <> 'Closed' THEN   -- Closed: nobody came for it
           (SELECT fee_rm FROM rental_rate WHERE FLOOR(MONTHS_BETWEEN(l.due_date, l.decision_date))
             BETWEEN min_months AND max_months) END AS "fee_due_rm",
]'
              || CASE WHEN v_proofs > 0 THEN q'[
       (SELECT pp.status FROM payment_proof pp WHERE pp.loan_id = r.loan_id) AS "proof_status",
       (SELECT pp.reject_reason FROM payment_proof pp WHERE pp.loan_id = r.loan_id) AS "proof_reject_reason"
]'
                      ELSE q'[
       CAST(NULL AS VARCHAR2(12))  AS "proof_status",
       CAST(NULL AS VARCHAR2(200)) AS "proof_reject_reason"
]'
                 END
              || CASE WHEN v_parents > 0 THEN q'[
     , (SELECT 1 FROM loan_agreement a
         WHERE a.loan_id = r.loan_id AND a.adult = 'N' AND r.status IN ('Pending', 'Approved') AND r.borrow_date IS NULL
           AND NOT EXISTS (SELECT 1 FROM loan_agreement_parent g WHERE g.loan_id = a.loan_id)) AS "needs_parent"
]'
                      ELSE q'[
     , CAST(NULL AS NUMBER) AS "needs_parent"
]'
                 END
              || q'[
  FROM v_loan_register r
  JOIN loan l ON l.loan_id = r.loan_id
 WHERE l.member_id = :member_id
 ORDER BY r.request_date DESC, r.loan_id DESC, r.instrument_code]';
        OPEN v_cur FOR v_sql USING p_member_id;
        APEX_JSON.WRITE('requests', v_cur);

        IF v_committee THEN
            OPEN v_cur FOR
                SELECT loan_id AS "loan_id", member_name AS "member_name", class_name AS "class_name",
                       instrument_code AS "instrument_code", section_name AS "section_name", brand AS "brand", status AS "status",
                       TO_CHAR(request_date, 'YYYY-MM-DD')  AS "request_date", decided_by AS "decided_by",
                       TO_CHAR(decision_date, 'YYYY-MM-DD') AS "decision_date",
                       TO_CHAR(borrow_date, 'YYYY-MM-DD')   AS "borrow_date", borrow_sign AS "borrow_sign",
                       TO_CHAR(due_date, 'YYYY-MM-DD')      AS "due_date",
                       TO_CHAR(return_date, 'YYYY-MM-DD')   AS "return_date", return_sign AS "return_sign",
                       remark AS "remark", item_state AS "item_state",
                       CASE WHEN item_state = 'Overdue' THEN v_today - due_date END AS "days_overdue"
                  FROM v_loan_register
                 ORDER BY request_date DESC, loan_id DESC, instrument_code;
            APEX_JSON.WRITE('loans', v_cur);
        END IF;
    END write_data;

    -- =================================================================
    -- ORDS handlers
    -- =================================================================
    PROCEDURE reset_result (p_kind IN VARCHAR2) IS
    BEGIN
        g_kind    := p_kind;
        g_status  := 500;
        g_msg     := c_broken;
        g_token   := NULL;
        g_expires := NULL;
        g_member  := NULL;
        g_must    := NULL;
        g_locked  := NULL;
        g_loan    := NULL;
        g_due     := NULL;
        g_last    := NULL;
        g_wrong   := NULL;
    END reset_result;

    -- Signed in with a usable session? If not, sets the 401 or 403 answer.
    FUNCTION signed_in (p_token IN VARCHAR2, o_member OUT NUMBER) RETURN BOOLEAN IS
        v_status   PLS_INTEGER;
        v_remember VARCHAR2(1);
    BEGIN
        find_session(p_token, o_member, v_status, v_remember);
        IF v_status = 200 THEN
            RETURN TRUE;
        END IF;
        g_status := v_status;
        g_msg    := CASE WHEN v_status = 403 THEN c_must ELSE c_signin END;
        RETURN FALSE;
    END signed_in;

    FUNCTION api_login (p_email IN VARCHAR2, p_password IN VARCHAR2, p_remember IN VARCHAR2) RETURN PLS_INTEGER IS
    BEGIN
        reset_result('login');
        login(p_email, p_password, p_remember,
              g_status, g_token, g_member, g_expires, g_must, g_locked, g_msg);
        COMMIT;   -- always: keeps the count of wrong passwords as well as new sessions
        RETURN g_status;
    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK;
            stso_todo.note_error('auth/login', SQLCODE, SQLERRM);
            reset_result('login');
            RETURN g_status;
    END api_login;

    FUNCTION api_change_password (p_token IN VARCHAR2, p_old IN VARCHAR2, p_new IN VARCHAR2) RETURN PLS_INTEGER IS
    BEGIN
        reset_result('change');
        change_password(p_token, p_old, p_new, g_status, g_token, g_member, g_expires, g_msg);
        COMMIT;   -- a wrong old password counts towards the lockout
        stso_todo.mail_work;
        RETURN g_status;
    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK;
            stso_todo.note_error('auth/change-password', SQLCODE, SQLERRM);
            reset_result('change');
            RETURN g_status;
    END api_change_password;

    FUNCTION api_logout (p_token IN VARCHAR2, p_everywhere IN VARCHAR2 DEFAULT NULL) RETURN PLS_INTEGER IS
    BEGIN
        reset_result('logout');
        logout(p_token, p_everywhere);
        COMMIT;
        g_status := 200;
        g_msg    := NULL;
        RETURN g_status;
    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK;
            stso_todo.note_error('auth/logout', SQLCODE, SQLERRM);
            reset_result('logout');
            RETURN g_status;
    END api_logout;

    FUNCTION api_data (p_token IN VARCHAR2) RETURN PLS_INTEGER IS
        v_member NUMBER;
    BEGIN
        reset_result('data');
        IF signed_in(p_token, v_member) THEN
            g_member := v_member;
            g_status := 200;
            g_msg    := NULL;
        END IF;
        RETURN g_status;
    EXCEPTION
        WHEN OTHERS THEN    -- read-only: nothing to roll back
            stso_todo.note_error('me/data', SQLCODE, SQLERRM);
            reset_result('data');
            RETURN g_status;
    END api_data;

    FUNCTION api_request (p_token IN VARCHAR2, p_codes IN VARCHAR2,
                          p_due_month IN VARCHAR2, p_remark IN VARCHAR2) RETURN PLS_INTEGER IS
        v_member NUMBER;
    BEGIN
        reset_result('request');
        IF NOT signed_in(p_token, v_member) THEN
            RETURN g_status;
        END IF;
        submit_request_for(v_member, p_codes, p_due_month, p_remark, g_loan, g_due, g_msg);
        IF g_msg IS NULL THEN
            COMMIT;
            stso_todo.mail_work;
            g_status := 201;
        ELSE
            ROLLBACK;
            g_status := 400;
        END IF;
        RETURN g_status;
    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK;
            stso_todo.note_error('me/request', SQLCODE, SQLERRM);
            reset_result('request');
            RETURN g_status;
    END api_request;

    FUNCTION api_withdraw (p_token IN VARCHAR2, p_loan_id IN VARCHAR2) RETURN PLS_INTEGER IS
        v_member NUMBER;
        v_loan   NUMBER := TO_NUMBER(p_loan_id DEFAULT NULL ON CONVERSION ERROR);
    BEGIN
        reset_result('withdraw');
        IF NOT signed_in(p_token, v_member) THEN
            RETURN g_status;
        END IF;
        withdraw_request(v_member, v_loan, g_status, g_msg);
        IF g_status = 200 THEN
            COMMIT;
        ELSE
            ROLLBACK;
        END IF;
        RETURN g_status;
    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK;
            stso_todo.note_error('me/withdraw', SQLCODE, SQLERRM);
            reset_result('withdraw');
            RETURN g_status;
    END api_withdraw;

    FUNCTION api_payment_proof (p_token IN VARCHAR2, p_loan_id IN VARCHAR2, p_amount_rm IN VARCHAR2,
                                p_reference IN VARCHAR2, p_receipt IN VARCHAR2) RETURN PLS_INTEGER IS
        v_member NUMBER;
        v_loan   NUMBER := TO_NUMBER(p_loan_id DEFAULT NULL ON CONVERSION ERROR);
        v_amount NUMBER := TO_NUMBER(p_amount_rm DEFAULT NULL ON CONVERSION ERROR);
        v_n      PLS_INTEGER;
    BEGIN
        reset_result('proof');
        IF NOT signed_in(p_token, v_member) THEN
            RETURN g_status;
        END IF;
        -- 12_payment_proofs.sql is optional, so stso_receipts is called dynamically
        SELECT COUNT(*) INTO v_n FROM user_objects
         WHERE object_name = 'STSO_RECEIPTS' AND object_type = 'PACKAGE BODY';
        IF v_n = 0 THEN
            g_status := 400;
            g_msg    := 'Receipt upload is not available yet. Pay the teacher in person.';
            RETURN g_status;
        END IF;
        BEGIN
            EXECUTE IMMEDIATE 'BEGIN stso_receipts.submit_receipt(:m, :l, :a, :r, :d); END;'
                USING IN v_member, IN v_loan, IN v_amount, IN p_reference, IN p_receipt;
            COMMIT;
            g_status := 200;
            g_msg    := 'Receipt sent for review.';
        EXCEPTION
            WHEN OTHERS THEN
                ROLLBACK;
                IF SQLCODE NOT BETWEEN -20999 AND -20000 AND SQLCODE <> 100 THEN   -- 100: not their loan
                    stso_todo.note_error('me/payment-proof', SQLCODE, SQLERRM);
                END IF;
                g_status := 400;
                g_msg    := c_receipt;
        END;
        RETURN g_status;
    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK;
            stso_todo.note_error('me/payment-proof', SQLCODE, SQLERRM);
            reset_result('proof');
            RETURN g_status;
    END api_payment_proof;

    PROCEDURE write_result IS
    BEGIN
        APEX_JSON.OPEN_OBJECT;
        APEX_JSON.WRITE('ok', g_status IN (200, 201));
        IF g_status = 403 THEN
            APEX_JSON.WRITE('must_change', TRUE);
        ELSIF g_kind IN ('login', 'change') AND g_status = 200 THEN
            APEX_JSON.WRITE('token', g_token);
            IF g_kind = 'login' THEN
                APEX_JSON.WRITE('must_change', g_must = 'Y');
                APEX_JSON.WRITE('last_login', TO_CHAR(g_last, 'YYYY-MM-DD"T"HH24:MI:SS"+08:00"'), p_write_null => TRUE);
                APEX_JSON.WRITE('wrong_tries', g_wrong);
            END IF;
            APEX_JSON.WRITE('expires', TO_CHAR(g_expires, 'YYYY-MM-DD"T"HH24:MI:SS"+08:00"'));
            write_me(g_member);
        ELSIF g_kind = 'login' AND g_status = 423 THEN
            APEX_JSON.WRITE('locked_seconds', g_locked);
        ELSIF g_kind = 'request' AND g_status IN (201, 400) THEN
            APEX_JSON.WRITE('loan_id', g_loan);
            APEX_JSON.WRITE('due_date', TO_CHAR(g_due, 'YYYY-MM-DD'));
        ELSIF g_kind = 'data' AND g_status = 200 THEN
            write_data(g_member);
        END IF;
        APEX_JSON.WRITE('message', g_msg);
        APEX_JSON.CLOSE_OBJECT;
    END write_result;
END stso_auth;
/

-- The strongest hash that still takes only about 0.3 seconds here
BEGIN
    DBMS_OUTPUT.PUT_LINE(stso_auth.tune);
    COMMIT;
END;
/

-- ---------------------------------------------------------------------
-- ORDS routes. Keep the existing module: on oracleapex.com redefining it
-- can deadlock the metadata update (ORA-00060, AGENTS.md invariant 4).
-- Each handler sets :status_code before the MIME header.
-- ---------------------------------------------------------------------
DECLARE
    v_exists  PLS_INTEGER;

    PROCEDURE ensure_template(p_route IN VARCHAR2) IS
        v_count PLS_INTEGER;
    BEGIN
        SELECT COUNT(*) INTO v_count
          FROM user_ords_templates t
          JOIN user_ords_modules m ON m.id = t.module_id
         WHERE m.name = 'stso.api' AND t.uri_template = p_route;

        IF v_count = 0 THEN
            ORDS.DEFINE_TEMPLATE(p_module_name => 'stso.api', p_pattern => p_route);
        END IF;
    END ensure_template;

    PROCEDURE post_handler(p_route IN VARCHAR2, p_source IN VARCHAR2) IS
    BEGIN
        ensure_template(p_route);
        ORDS.DEFINE_HANDLER(
            p_module_name    => 'stso.api',
            p_pattern        => p_route,
            p_method         => 'POST',
            p_source_type    => ORDS.source_type_plsql,
            p_source         => p_source);
    END post_handler;
BEGIN
    -- Leave ORDS alone if the package failed to compile.
    SELECT COUNT(*) INTO v_exists FROM user_objects
     WHERE object_name = 'STSO_AUTH' AND object_type IN ('PACKAGE','PACKAGE BODY')
       AND status = 'VALID';
    IF v_exists <> 2 THEN
        RAISE_APPLICATION_ERROR(-20309, 'Check STSO_AUTH compilation before updating ORDS.');
    END IF;
    SELECT COUNT(*) INTO v_exists FROM user_ords_modules WHERE name = 'stso.api';
    IF v_exists = 0 THEN
        ORDS.DEFINE_MODULE(
            p_module_name    => 'stso.api',
            p_base_path      => '/api/',
            p_items_per_page => 0,
            p_status         => 'PUBLISHED',
            p_comments       => 'API for the STSO website. No IC, phone or address leaves it.');
    END IF;

    -- Sign in: email, password, remember (1 or 0). Always commits.
    post_handler('auth/login', q'[
BEGIN
    :status_code := stso_auth.api_login(:email, :password, :remember);
    OWA_UTIL.MIME_HEADER('application/json', TRUE);
    stso_auth.write_result;
END;]');

    -- Choose a new password: token, old, new. Ends every other session.
    post_handler('auth/change-password', q'[
BEGIN
    :status_code := stso_auth.api_change_password(:token, :old, :new);
    OWA_UTIL.MIME_HEADER('application/json', TRUE);
    stso_auth.write_result;
END;]');

    -- Sign out: token, and everywhere = 1 for every browser of this member. Always 200.
    post_handler('auth/logout', q'[
BEGIN
    :status_code := stso_auth.api_logout(:token, :everywhere);
    OWA_UTIL.MIME_HEADER('application/json', TRUE);
    stso_auth.write_result;
END;]');

    -- Everything the signed-in member sees; holders and the register for the committee.
    post_handler('me/data', q'[
BEGIN
    :status_code := stso_auth.api_data(:token);
    OWA_UTIL.MIME_HEADER('application/json', TRUE);
    stso_auth.write_result;
END;]');

    -- The borrowing form for the signed-in member (same rules as POST request).
    -- 15_loan_signature.sql replaces this handler with one that needs the
    -- student's signature, so re-running 13 must not put the old one back.
    SELECT COUNT(*) INTO v_exists FROM user_objects
     WHERE object_name = 'STSO_SIGN' AND object_type = 'PACKAGE BODY';
    IF v_exists = 0 THEN
        post_handler('me/request', q'[
BEGIN
    :status_code := stso_auth.api_request(:token, :codes, :due_month, :remark);
    OWA_UTIL.MIME_HEADER('application/json', TRUE);
    stso_auth.write_result;
END;]');
    END IF;

    -- The student takes back a request that no teacher has decided yet.
    post_handler('me/withdraw', q'[
BEGIN
    :status_code := stso_auth.api_withdraw(:token, :loan_id);
    OWA_UTIL.MIME_HEADER('application/json', TRUE);
    stso_auth.write_result;
END;]');

    -- DuitNow receipt for the signed-in member (same as POST payment-proof).
    post_handler('me/payment-proof', q'[
BEGIN
    :status_code := stso_auth.api_payment_proof(:token, :loan_id, :amount_rm, :reference_note, :receipt_data);
    OWA_UTIL.MIME_HEADER('application/json', TRUE);
    stso_auth.write_result;
END;]');

    COMMIT;
END;
/
