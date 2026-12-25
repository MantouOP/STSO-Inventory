-- =====================================================================
-- STSO Inventory & Loan Database
-- 09_rest_api.sql  (ORDS REST API for the public website)
--
-- Endpoints that the STSO website (web/) calls.
-- Base URL on oracleapex.com:
--   https://oracleapex.com/ords/stso-inventory/api/<endpoint>
--
--   Public (no sign-in):
--   GET  summary           one row of headline numbers (also read by the teachers' app)
--   GET  stock             v_stock_dashboard (R3)
--   GET  instruments       every instrument with its state and remark (R7),
--                          without the name of whoever holds it
--   GET  loans             retired: returns an empty list. The register now
--                          needs a committee sign-in (committee/data)
--   POST request           the borrowing form: a member asks for 1 or 2 instruments (R9)
--   POST status            a member checks their own requests (name, class, IC last 4)
--
--   Committee (R8, read-only, needs a sign-in token):
--   POST committee/login   full name + 6-digit PIN -> token valid for 8 hours
--   POST committee/logout  ends the session
--   POST committee/data    summary, stock, instruments with holders and the
--                          loan register, without contact details (R4, R7, R8)
--
-- Every POST is an HTML form post, so browsers send no CORS preflight.
-- Only names, classes and instrument data leave the database. What the instruments
-- are worth and what was paid are for signed-in committee members and teachers only.
-- IC numbers, phone numbers and addresses are never selected here. The forms
-- send only the last 4 digits of the member's IC, to check who is asking.
-- Wrong tries are counted for each name (stso_secure below), so that nobody can go
-- through all 10,000 endings of an IC number.
-- The form can only create a Pending request; approving, handing over and
-- returning stay with the teachers (BR5, BR7).
-- Run after 03_views.sql. Needs the schema to be REST-enabled
-- (on oracleapex.com it already is). Safe to re-run. A route that
-- 24_close_old_routes.sql closed stays closed.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Helper tables that belong to the website API, not to the 8-table design:
-- who may sign in to the committee pages (R8) and their sessions, wrong tries,
-- and a secret for random values. Created only when missing, so re-running this
-- script keeps them.
-- ---------------------------------------------------------------------
DECLARE
    PROCEDURE create_if_missing (p_table IN VARCHAR2, p_sql IN VARCHAR2) IS
        v_count PLS_INTEGER;
    BEGIN
        SELECT COUNT(*) INTO v_count FROM user_tables WHERE table_name = p_table;
        IF v_count = 0 THEN
            EXECUTE IMMEDIATE p_sql;
        END IF;
    END create_if_missing;
BEGIN
    -- A committee member's PIN, stored only as a salted SHA-256 hash
    create_if_missing('COMMITTEE_ACCESS', q'[
CREATE TABLE committee_access (
    member_id     NUMBER(6)     NOT NULL,
    pin_salt      VARCHAR2(32)  NOT NULL,
    pin_hash      VARCHAR2(64)  NOT NULL,
    failed_count  NUMBER(2)     DEFAULT 0 NOT NULL,
    locked_until  DATE,
    CONSTRAINT pk_committee_access     PRIMARY KEY (member_id),
    CONSTRAINT fk_committee_access_mem FOREIGN KEY (member_id) REFERENCES member (member_id)
)]');
    -- A signed-in browser. Only the hash of the token is kept.
    create_if_missing('COMMITTEE_SESSION', q'[
CREATE TABLE committee_session (
    token_hash  VARCHAR2(64)  NOT NULL,
    member_id   NUMBER(6)     NOT NULL,
    created_at  DATE          NOT NULL,
    expires_at  DATE          NOT NULL,
    CONSTRAINT pk_committee_session     PRIMARY KEY (token_hash),
    CONSTRAINT fk_committee_session_acc FOREIGN KEY (member_id) REFERENCES committee_access (member_id) ON DELETE CASCADE
)]');
    -- Wrong tries for one name or email, of which only a hash is kept, for about a day
    create_if_missing('WRONG_TRY', q'[
CREATE TABLE wrong_try (
    key_hash      VARCHAR2(64)  NOT NULL,
    kind          VARCHAR2(10)  NOT NULL,
    tries         NUMBER(2)     DEFAULT 0 NOT NULL,
    try_day       DATE          NOT NULL,
    day_tries     NUMBER(6)     DEFAULT 0 NOT NULL,
    day_locks     NUMBER(3)     DEFAULT 0 NOT NULL,
    locked_until  DATE,
    CONSTRAINT pk_wrong_try PRIMARY KEY (key_hash)
)]');
    -- One secret line that random values are made from when DBMS_CRYPTO may not be called
    create_if_missing('RANDOM_POOL', q'[
CREATE TABLE random_pool (
    pool  VARCHAR2(64)  NOT NULL
)]');
END;
/

-- The first secret: the clock is read a thousand times between small pieces of work, whose
-- length nobody can know afterwards.
DECLARE
    v_n    PLS_INTEGER;
    v_pool VARCHAR2(64);
BEGIN
    SELECT COUNT(*) INTO v_n FROM random_pool;
    IF v_n = 0 THEN
        v_pool := RAWTOHEX(SYS_GUID());
        FOR i IN 1 .. 1000 LOOP
            SELECT RAWTOHEX(STANDARD_HASH(v_pool || TO_CHAR(SYSTIMESTAMP, 'YYYYMMDDHH24MISSFF9')
                                          || DBMS_RANDOM.STRING('X', 20), 'SHA256'))
              INTO v_pool
              FROM dual;
        END LOOP;
        INSERT INTO random_pool (pool) VALUES (v_pool);
        COMMIT;
    END IF;
END;
/

-- ---------------------------------------------------------------------
-- stso_secure: random values, and a limit on guessing
-- ---------------------------------------------------------------------
CREATE OR REPLACE PACKAGE stso_secure AS
    -- A random hex string of at most 32 bytes
    FUNCTION random_hex (p_bytes IN PLS_INTEGER) RETURN VARCHAR2;
    -- 8 random capitals and numbers that are easy to read out: no I, L, O, 0 or 1
    FUNCTION new_code RETURN VARCHAR2;

    -- take counts one try for p_key BEFORE it is checked, so that a hundred tries at the
    -- same moment are still counted one by one. The 5th in a row locks the key for 15
    -- minutes, a 5th again on the same day for 60, and after that for p_longest minutes.
    -- o_allowed: may this try be checked? o_wait: seconds until the next one, or 0.
    -- forget: the try was right. Both are saved at once, whatever the caller does later.
    PROCEDURE take   (p_kind IN VARCHAR2, p_key IN VARCHAR2, p_longest IN PLS_INTEGER,
                      o_allowed OUT BOOLEAN, o_wait OUT NUMBER);
    PROCEDURE forget (p_kind IN VARCHAR2, p_key IN VARCHAR2);
    -- Tries of this kind today, without the names that got it right
    FUNCTION tries_today (p_kind IN VARCHAR2) RETURN NUMBER;
    -- "Too many wrong tries. Try again in 15 minutes."
    FUNCTION wait_words (p_seconds IN NUMBER) RETURN VARCHAR2;

    -- What somebody typed as one line of plain text, at most p_max characters: no line breaks,
    -- no control characters, and none of the invisible ones that turn or hide other text.
    FUNCTION plain_text (p_text IN VARCHAR2, p_max IN PLS_INTEGER DEFAULT 200) RETURN VARCHAR2;
END stso_secure;
/

CREATE OR REPLACE PACKAGE BODY stso_secure AS
    c_tries    CONSTANT PLS_INTEGER := 5;
    c_max_keys CONSTANT PLS_INTEGER := 5000;   -- of one kind: made-up names must not fill the disk
    c_alphabet CONSTANT VARCHAR2(31) := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

    FUNCTION now_myt RETURN DATE IS
    BEGIN
        RETURN CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24;
    END now_myt;

    FUNCTION sha256 (p_text IN VARCHAR2) RETURN VARCHAR2 IS
        v_hex VARCHAR2(64);
    BEGIN
        SELECT RAWTOHEX(STANDARD_HASH(p_text, 'SHA256')) INTO v_hex FROM dual;
        RETURN v_hex;
    END sha256;

    -- Without DBMS_CRYPTO. The clock and SYS_GUID can be guessed roughly, so they are mixed
    -- with a secret that changes at every call and never leaves the database.
    FUNCTION from_pool RETURN VARCHAR2 IS
        PRAGMA AUTONOMOUS_TRANSACTION;
        v_pool random_pool.pool%TYPE;
    BEGIN
        SELECT pool INTO v_pool FROM random_pool FOR UPDATE;
        v_pool := sha256('next' || v_pool || RAWTOHEX(SYS_GUID()) || DBMS_RANDOM.STRING('X', 40)
                         || TO_CHAR(SYSTIMESTAMP, 'YYYYMMDDHH24MISSFF9') || DBMS_UTILITY.GET_CPU_TIME);
        UPDATE random_pool SET pool = v_pool;
        COMMIT;
        RETURN sha256('out' || v_pool);
    END from_pool;

    FUNCTION random_hex (p_bytes IN PLS_INTEGER) RETURN VARCHAR2 IS
        v_hex VARCHAR2(200);
    BEGIN
        BEGIN
            EXECUTE IMMEDIATE 'BEGIN :r := RAWTOHEX(DBMS_CRYPTO.RANDOMBYTES(:n)); END;'
                USING OUT v_hex, IN p_bytes;
        EXCEPTION
            WHEN OTHERS THEN
                v_hex := SUBSTR(from_pool, 1, p_bytes * 2);
        END;
        RETURN v_hex;
    END random_hex;

    -- Bytes 248 to 255 are skipped, so every character is equally likely.
    FUNCTION new_code RETURN VARCHAR2 IS
        v_out  VARCHAR2(8);
        v_hex  VARCHAR2(200);
        v_byte PLS_INTEGER;
    BEGIN
        WHILE NVL(LENGTH(v_out), 0) < 8 LOOP
            v_hex := random_hex(32);
            FOR i IN 0 .. LENGTH(v_hex) / 2 - 1 LOOP
                EXIT WHEN NVL(LENGTH(v_out), 0) = 8;
                v_byte := TO_NUMBER(SUBSTR(v_hex, i * 2 + 1, 2), 'XX');
                IF v_byte < 248 THEN
                    v_out := v_out || SUBSTR(c_alphabet, MOD(v_byte, 31) + 1, 1);
                END IF;
            END LOOP;
        END LOOP;
        RETURN v_out;
    END new_code;

    FUNCTION plain_text (p_text IN VARCHAR2, p_max IN PLS_INTEGER DEFAULT 200) RETURN VARCHAR2 IS
        -- zero-width spaces and joiners, and the marks that turn text from right to left
        c_hidden CONSTANT VARCHAR2(100) := UNISTR('\200B\200C\200D\200E\200F\202A\202B\202C\202D\202E\2060\2066\2067\2068\2069\FEFF');
    BEGIN
        RETURN TRIM(SUBSTR(TRIM(REGEXP_REPLACE(TRANSLATE(SUBSTR(p_text, 1, 4000), 'x' || c_hidden, 'x'),
                                               '[[:cntrl:][:space:]]+', ' ')), 1, p_max));
    END plain_text;

    PROCEDURE take (p_kind IN VARCHAR2, p_key IN VARCHAR2, p_longest IN PLS_INTEGER,
                    o_allowed OUT BOOLEAN, o_wait OUT NUMBER) IS
        PRAGMA AUTONOMOUS_TRANSACTION;
        v_now   DATE := now_myt;
        v_today DATE := TRUNC(v_now);
        v_hash  wrong_try.key_hash%TYPE := sha256(p_kind || ':' || p_key);
        v_row   wrong_try%ROWTYPE;
        v_n     PLS_INTEGER;
    BEGIN
        o_allowed := TRUE;
        o_wait    := 0;
        DELETE FROM wrong_try WHERE try_day < v_today - 1 AND NVL(locked_until, v_now) <= v_now;
        SELECT COUNT(*) INTO v_n FROM wrong_try WHERE kind = p_kind AND key_hash <> v_hash;
        IF v_n >= c_max_keys THEN
            COMMIT;
            RETURN;
        END IF;
        BEGIN
            INSERT INTO wrong_try (key_hash, kind, try_day) VALUES (v_hash, p_kind, v_today);
        EXCEPTION
            WHEN DUP_VAL_ON_INDEX THEN NULL;
        END;
        SELECT * INTO v_row FROM wrong_try WHERE key_hash = v_hash FOR UPDATE;

        IF v_row.locked_until > v_now THEN
            o_allowed := FALSE;
            o_wait    := GREATEST(ROUND((v_row.locked_until - v_now) * 86400), 1);   -- DATEs are whole seconds
            COMMIT;
            RETURN;
        END IF;
        IF v_row.try_day <> v_today THEN
            v_row.day_tries := 0;
            v_row.day_locks := 0;
        END IF;
        v_row.tries        := v_row.tries + 1;
        v_row.day_tries    := LEAST(v_row.day_tries + 1, 999999);
        v_row.locked_until := NULL;
        IF v_row.tries >= c_tries THEN
            v_row.tries        := 0;
            v_row.day_locks    := LEAST(v_row.day_locks + 1, 999);
            o_wait             := 60 * CASE v_row.day_locks WHEN 1 THEN 15 WHEN 2 THEN 60 ELSE p_longest END;
            v_row.locked_until := v_now + o_wait / 86400;
        END IF;
        UPDATE wrong_try
           SET tries = v_row.tries, try_day = v_today, day_tries = v_row.day_tries,
               day_locks = v_row.day_locks, locked_until = v_row.locked_until
         WHERE key_hash = v_hash;
        COMMIT;
    END take;

    PROCEDURE forget (p_kind IN VARCHAR2, p_key IN VARCHAR2) IS
        PRAGMA AUTONOMOUS_TRANSACTION;
        v_hash wrong_try.key_hash%TYPE := sha256(p_kind || ':' || p_key);
    BEGIN
        DELETE FROM wrong_try WHERE key_hash = v_hash;
        COMMIT;
    END forget;

    FUNCTION tries_today (p_kind IN VARCHAR2) RETURN NUMBER IS
        v_today DATE := TRUNC(now_myt);
        v_sum   NUMBER;
    BEGIN
        SELECT NVL(SUM(day_tries), 0) INTO v_sum FROM wrong_try WHERE kind = p_kind AND try_day = v_today;
        RETURN v_sum;
    END tries_today;

    FUNCTION wait_words (p_seconds IN NUMBER) RETURN VARCHAR2 IS
        v_mins NUMBER := GREATEST(CEIL(p_seconds / 60), 1);
    BEGIN
        RETURN 'Too many wrong tries. Try again in '
            || CASE WHEN v_mins = 1  THEN '1 minute.'
                    WHEN v_mins > 90 THEN CEIL(v_mins / 60) || ' hours.'
                    ELSE v_mins || ' minutes.' END;
    END wait_words;
END stso_secure;
/

CREATE OR REPLACE PACKAGE stso_portal AS
    -- Teachers run this in SQL Workshop to give a committee member a PIN
    -- (6 digits), or to reset it: EXEC stso_portal.set_committee_pin(3, '482913');
    PROCEDURE set_committee_pin (p_member_id IN NUMBER, p_pin IN VARCHAR2);
    -- Removes a member's committee sign-in and ends their sessions.
    PROCEDURE revoke_committee (p_member_id IN NUMBER);

    PROCEDURE login (p_name     IN  VARCHAR2,
                     p_pin      IN  VARCHAR2,
                     o_token    OUT VARCHAR2,
                     o_member   OUT NUMBER,
                     o_expires  OUT DATE,
                     o_error    OUT VARCHAR2);
    PROCEDURE logout (p_token IN VARCHAR2);
    -- The committee member a token belongs to, or NULL if it is not valid now.
    FUNCTION token_member (p_token IN VARCHAR2) RETURN NUMBER;
    -- The member with this name, class and IC last 4 digits, or NULL. Wrong tries are
    -- counted for each name, whether or not it exists; find_error says why there is nobody.
    FUNCTION find_member (p_name IN VARCHAR2, p_class IN VARCHAR2, p_ic4 IN VARCHAR2) RETURN NUMBER;
    FUNCTION find_error RETURN VARCHAR2;
    -- Malaysia time now (oracleapex.com runs in UTC).
    FUNCTION now_myt RETURN DATE;
END stso_portal;
/

CREATE OR REPLACE PACKAGE BODY stso_portal AS
    c_max_tries   CONSTANT PLS_INTEGER := 5;
    c_lock_mins   CONSTANT PLS_INTEGER := 15;
    c_session_hrs CONSTANT PLS_INTEGER := 8;
    c_day_tries   CONSTANT PLS_INTEGER := 100;   -- wrong tries at the form in one day, for all names together
    c_nobody      CONSTANT VARCHAR2(200) := 'No member matches that name, class and IC. Check the spelling, '
                                         || 'or ask a teacher to add your member profile first.';
    g_find_error  VARCHAR2(200);

    FUNCTION now_myt RETURN DATE IS
    BEGIN
        RETURN CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24;
    END now_myt;

    FUNCTION sha256 (p_text IN VARCHAR2) RETURN VARCHAR2 IS
        v_hex VARCHAR2(64);
    BEGIN
        SELECT RAWTOHEX(STANDARD_HASH(p_text, 'SHA256')) INTO v_hex FROM dual;
        RETURN v_hex;
    END sha256;

    PROCEDURE set_committee_pin (p_member_id IN NUMBER, p_pin IN VARCHAR2) IS
        v_post  member.committee_post%TYPE;
        v_salt  VARCHAR2(32) := stso_secure.random_hex(16);
        v_hash  committee_access.pin_hash%TYPE;
    BEGIN
        IF p_pin IS NULL OR NOT REGEXP_LIKE(p_pin, '^[0-9]{6}$') THEN
            RAISE_APPLICATION_ERROR(-20020, 'The PIN must be exactly 6 digits.');
        END IF;
        SELECT committee_post INTO v_post FROM member WHERE member_id = p_member_id;
        IF v_post IS NULL THEN
            RAISE_APPLICATION_ERROR(-20021, 'Only members with a committee post can sign in.');
        END IF;
        -- Compute private package functions in PL/SQL before binding into SQL.
        v_hash := sha256(v_salt || p_pin);
        MERGE INTO committee_access a
        USING (SELECT p_member_id AS member_id FROM dual) x
           ON (a.member_id = x.member_id)
         WHEN MATCHED THEN UPDATE
              SET pin_salt = v_salt, pin_hash = v_hash,
                  failed_count = 0, locked_until = NULL
         WHEN NOT MATCHED THEN INSERT (member_id, pin_salt, pin_hash)
              VALUES (p_member_id, v_salt, v_hash);
        -- A new PIN signs out every browser that used the old one.
        DELETE FROM committee_session WHERE member_id = p_member_id;
    END set_committee_pin;

    PROCEDURE revoke_committee (p_member_id IN NUMBER) IS
    BEGIN
        DELETE FROM committee_access WHERE member_id = p_member_id;  -- sessions cascade
    END revoke_committee;

    PROCEDURE login (p_name     IN  VARCHAR2,
                     p_pin      IN  VARCHAR2,
                     o_token    OUT VARCHAR2,
                     o_member   OUT NUMBER,
                     o_expires  OUT DATE,
                     o_error    OUT VARCHAR2)
    IS
        c_wrong  CONSTANT VARCHAR2(100) := 'That name and PIN do not match. Check both and try again.';
        v_now    DATE := now_myt;
        v_acc    committee_access%ROWTYPE;
        v_hash   committee_session.token_hash%TYPE;
    BEGIN
        IF TRIM(p_name) IS NULL OR p_pin IS NULL OR NOT REGEXP_LIKE(p_pin, '^[0-9]{6}$') THEN
            o_error := 'Type your full name and your 6-digit PIN.';
            RETURN;
        END IF;

        -- Only current committee members who have been given a PIN
        BEGIN
            SELECT a.* INTO v_acc
              FROM committee_access a
              JOIN member m ON m.member_id = a.member_id
             WHERE m.committee_post IS NOT NULL
               AND UPPER(REGEXP_REPLACE(TRIM(m.full_name), '\s+', ' '))
                 = UPPER(REGEXP_REPLACE(TRIM(p_name), '\s+', ' '))
               FOR UPDATE OF a.failed_count;
        EXCEPTION
            WHEN NO_DATA_FOUND OR TOO_MANY_ROWS THEN
                o_error := c_wrong;
                RETURN;
        END;

        IF v_acc.locked_until > v_now THEN
            o_error := 'Too many wrong PINs. Try again after '
                    || TO_CHAR(v_acc.locked_until, 'HH:MI AM') || ', or ask a teacher to reset your PIN.';
            RETURN;
        END IF;

        IF sha256(v_acc.pin_salt || p_pin) <> v_acc.pin_hash THEN
            IF v_acc.failed_count + 1 >= c_max_tries THEN
                UPDATE committee_access
                   SET failed_count = 0, locked_until = v_now + c_lock_mins / 1440
                 WHERE member_id = v_acc.member_id;
                o_error := 'Too many wrong PINs. Try again in ' || c_lock_mins || ' minutes.';
            ELSE
                UPDATE committee_access
                   SET failed_count = failed_count + 1
                 WHERE member_id = v_acc.member_id;
                o_error := c_wrong;
            END IF;
            RETURN;
        END IF;

        UPDATE committee_access SET failed_count = 0, locked_until = NULL
         WHERE member_id = v_acc.member_id;
        DELETE FROM committee_session WHERE expires_at < v_now;

        o_token   := stso_secure.random_hex(32);
        o_member  := v_acc.member_id;
        o_expires := v_now + c_session_hrs / 24;
        v_hash := sha256(o_token);
        INSERT INTO committee_session (token_hash, member_id, created_at, expires_at)
        VALUES (v_hash, o_member, v_now, o_expires);
    END login;

    PROCEDURE logout (p_token IN VARCHAR2) IS
        v_hash committee_session.token_hash%TYPE;
    BEGIN
        IF p_token IS NOT NULL THEN
            v_hash := sha256(UPPER(p_token));
            DELETE FROM committee_session WHERE token_hash = v_hash;
        END IF;
    END logout;

    FUNCTION token_member (p_token IN VARCHAR2) RETURN NUMBER IS
        v_member NUMBER;
        v_hash committee_session.token_hash%TYPE;
        v_now DATE := now_myt;
    BEGIN
        IF p_token IS NULL OR NOT REGEXP_LIKE(p_token, '^[0-9A-Fa-f]{64}$') THEN
            RETURN NULL;
        END IF;
        v_hash := sha256(UPPER(p_token));
        SELECT s.member_id INTO v_member
          FROM committee_session s
          JOIN member m ON m.member_id = s.member_id
         WHERE s.token_hash = v_hash
           AND s.expires_at > v_now
           AND m.committee_post IS NOT NULL;
        RETURN v_member;
    EXCEPTION
        WHEN NO_DATA_FOUND THEN
            RETURN NULL;
    END token_member;

    FUNCTION find_member (p_name IN VARCHAR2, p_class IN VARCHAR2, p_ic4 IN VARCHAR2) RETURN NUMBER IS
        v_member  NUMBER;
        v_name    VARCHAR2(400) := UPPER(REGEXP_REPLACE(TRIM(SUBSTR(p_name, 1, 300)), '\s+', ' '));
        v_allowed BOOLEAN;
        v_wait    NUMBER;
    BEGIN
        g_find_error := c_nobody;
        IF v_name IS NULL OR TRIM(p_class) IS NULL
           OR p_ic4 IS NULL OR NOT REGEXP_LIKE(TRIM(p_ic4), '^[0-9]{4}$') THEN
            RETURN NULL;
        END IF;
        IF stso_secure.tries_today('form') >= c_day_tries THEN
            g_find_error := 'This form is closed until tomorrow, because somebody made too many wrong tries. Ask an orchestra teacher.';
            RETURN NULL;
        END IF;
        stso_secure.take('form', v_name, 1440, v_allowed, v_wait);
        IF NOT v_allowed THEN
            g_find_error := stso_secure.wait_words(v_wait);
            RETURN NULL;
        END IF;
        BEGIN
            SELECT member_id INTO v_member
              FROM member
             WHERE UPPER(REGEXP_REPLACE(TRIM(full_name), '\s+', ' ')) = v_name
               AND UPPER(REPLACE(class_name, ' ')) = UPPER(REPLACE(p_class, ' '))
               AND SUBSTR(REPLACE(ic_no, '-'), -4) = TRIM(p_ic4);
        EXCEPTION
            WHEN NO_DATA_FOUND OR TOO_MANY_ROWS THEN
                IF v_wait > 0 THEN
                    g_find_error := stso_secure.wait_words(v_wait);
                END IF;
                RETURN NULL;
        END;
        stso_secure.forget('form', v_name);
        g_find_error := NULL;
        RETURN v_member;
    END find_member;

    FUNCTION find_error RETURN VARCHAR2 IS
    BEGIN
        RETURN g_find_error;
    END find_error;
END stso_portal;
/

-- ---------------------------------------------------------------------
-- submit_request: the borrowing form (R9)
-- Checks who is asking (name and class as on the profile, plus the last
-- 4 digits of the IC), then adds a Pending loan with its 1 or 2 items.
-- Returns the new loan_id, or a message the member can act on.
-- It does not commit; the caller does.
-- ---------------------------------------------------------------------
CREATE OR REPLACE PROCEDURE submit_request (
    p_name     IN  VARCHAR2,
    p_class    IN  VARCHAR2,
    p_ic4      IN  VARCHAR2,
    p_codes    IN  VARCHAR2,   -- 1 or 2 instrument codes, comma-separated
    p_due      IN  VARCHAR2,   -- YYYY-MM; the loan ends on the last day of that month (BR9)
    p_remark   IN  VARCHAR2,
    o_loan_id  OUT NUMBER,
    o_due      OUT DATE,
    o_error    OUT VARCHAR2)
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
    IF TRIM(p_name) IS NULL OR TRIM(p_class) IS NULL THEN
        o_error := 'Type your full name and class.';
        RETURN;
    END IF;
    IF p_ic4 IS NULL OR NOT REGEXP_LIKE(TRIM(p_ic4), '^[0-9]{4}$') THEN
        o_error := 'Type the last 4 digits of your IC number.';
        RETURN;
    END IF;
    v_member := stso_portal.find_member(p_name, p_class, p_ic4);
    IF v_member IS NULL THEN
        o_error := stso_portal.find_error;
        RETURN;
    END IF;
    SELECT member_id INTO v_member FROM member WHERE member_id = v_member FOR UPDATE;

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
                || 'Ask the teacher to decide it before you send another.';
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
    v_remark := SUBSTRB(TRIM(p_remark), 1, 200);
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
        -- What one of our own rules says is shown. Anything else stays inside the database.
        o_error := CASE WHEN SQLCODE BETWEEN -20999 AND -20000
                        THEN 'The database refused the request: '
                             || REGEXP_REPLACE(REGEXP_SUBSTR(SQLERRM, '[^' || CHR(10) || ']+'),
                                               '^ORA-[0-9]+: (BR[0-9]+: )?')
                        ELSE 'Something went wrong on the server. Nothing was sent. Try again in a minute.' END;
END submit_request;
/

-- Keep the existing module and route templates. On oracleapex.com,
-- redefining either can deadlock the metadata update (ORA-00060).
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

    -- One route. What 24_close_old_routes.sql closed stays closed.
    PROCEDURE handler (p_route IN VARCHAR2, p_method IN VARCHAR2, p_type IN VARCHAR2, p_source IN CLOB) IS
        v_closed PLS_INTEGER;
    BEGIN
        ensure_template(p_route);
        SELECT COUNT(*) INTO v_closed
          FROM user_ords_handlers h
          JOIN user_ords_templates t ON t.id = h.template_id
          JOIN user_ords_modules m   ON m.id = t.module_id
         WHERE m.name = 'stso.api' AND t.uri_template = p_route
           AND DBMS_LOB.INSTR(h.source, 'closed by 24_close_old_routes.sql') > 0;
        IF v_closed = 0 THEN
            ORDS.DEFINE_HANDLER(
                p_module_name    => 'stso.api',
                p_pattern        => p_route,
                p_method         => p_method,
                p_source_type    => p_type,
                p_items_per_page => 0,
                p_source         => p_source);
        END IF;
    END handler;

    PROCEDURE get_rows (p_route IN VARCHAR2, p_source IN CLOB) IS
    BEGIN
        handler(p_route, 'GET', ORDS.source_type_collection_feed, p_source);
    END get_rows;

    PROCEDURE post (p_route IN VARCHAR2, p_source IN CLOB) IS
    BEGIN
        handler(p_route, 'POST', ORDS.source_type_plsql, p_source);
    END post;
BEGIN
    -- Leave the existing handlers in place if a package failed to compile.
    SELECT COUNT(*) INTO v_exists FROM user_objects
     WHERE object_name IN ('STSO_SECURE', 'STSO_PORTAL', 'SUBMIT_REQUEST')
       AND object_type IN ('PACKAGE','PACKAGE BODY','PROCEDURE')
       AND status = 'VALID';
    IF v_exists <> 5 THEN
        RAISE_APPLICATION_ERROR(-20022, 'Check STSO_SECURE, STSO_PORTAL and SUBMIT_REQUEST before updating ORDS.');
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

    -- Headline numbers for the top of the website
    get_rows('summary', q'[
SELECT (SELECT COUNT(*) FROM instrument
         WHERE condition_grade <> 'Written Off')               AS instruments,
       (SELECT NVL(SUM(available), 0) FROM v_stock_dashboard)  AS available,
       (SELECT COUNT(*) FROM v_open_items)                     AS on_loan,
       (SELECT COUNT(*) FROM v_open_items
         WHERE borrow_date IS NOT NULL
           AND due_date < TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24)) AS overdue,
       (SELECT COUNT(*) FROM instrument i
         WHERE i.condition_grade = 'Damaged'
           AND NOT EXISTS (SELECT 1 FROM v_open_items o
                            WHERE o.instrument_code = i.instrument_code)) AS damaged,
       (SELECT COUNT(*) FROM member)                           AS members,
       (SELECT COUNT(*) FROM loan WHERE status = 'Pending')    AS pending_requests,
       TO_CHAR(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24,
               'YYYY-MM-DD"T"HH24:MI:SS"+08:00"')              AS as_of
  FROM dual]');

    -- R3: stock per section
    get_rows('stock', q'[
SELECT no, instrument AS section, codes, total, available, on_loan, damaged
  FROM v_stock_dashboard
 ORDER BY no]');

    -- R7: every instrument, its state and remark. Who holds it and its price are not public.
    get_rows('instruments', q'[
SELECT i.instrument_code AS code,
       s.section_name    AS section,
       i.brand,
       i.condition_grade AS condition,
       i.remark,
       CASE
           WHEN o.instrument_code IS NOT NULL
                AND o.borrow_date IS NOT NULL
                AND o.due_date < TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24) THEN 'Overdue'
           WHEN o.instrument_code IS NOT NULL     THEN 'On loan'
           WHEN i.condition_grade = 'Written Off' THEN 'Written off'
           WHEN i.condition_grade = 'Damaged'     THEN 'Damaged'
           ELSE 'Available'
       END               AS state,
       o.due_date
  FROM instrument i
  JOIN section s          ON s.section_id = i.section_id
  LEFT JOIN v_open_items o ON o.instrument_code = i.instrument_code
 ORDER BY s.section_name, LENGTH(i.instrument_code), i.instrument_code]');

    -- Retired public register: same columns, no rows. The register is now
    -- in committee/data. The template is kept because deleting routes on
    -- oracleapex.com can deadlock (see AGENTS.md).
    get_rows('loans', q'[
SELECT loan_id, member_name, class_name, instrument_code, section_name, brand,
       status, request_date, decided_by, decision_date,
       borrow_date, borrow_sign, due_date, return_date, return_sign, remark,
       item_state, CAST(NULL AS NUMBER) AS days_overdue
  FROM v_loan_register
 WHERE 1 = 0]');

    -- R9: the borrowing form. Sent as an HTML form post, so browsers need no preflight.
    post('request', q'[
DECLARE
    v_loan   NUMBER;
    v_due    DATE;
    v_error  VARCHAR2(400);
BEGIN
    submit_request(:full_name, :class_name, :ic4, :codes, :due_month, :remark,
                   v_loan, v_due, v_error);
    IF v_error IS NULL THEN
        COMMIT;
        :status_code := 201;
    ELSE
        ROLLBACK;
        :status_code := 400;
    END IF;
    OWA_UTIL.MIME_HEADER('application/json', TRUE);
    APEX_JSON.OPEN_OBJECT;
    APEX_JSON.WRITE('ok', v_error IS NULL);
    APEX_JSON.WRITE('loan_id', v_loan);
    APEX_JSON.WRITE('due_date', TO_CHAR(v_due, 'YYYY-MM-DD'));
    APEX_JSON.WRITE('message', v_error);
    APEX_JSON.CLOSE_OBJECT;
END;]');


    -- A member checks their own requests: name, class and IC last 4 digits
    -- APEX_JSON uses the cursor column names. Quote aliases to match the web keys.
    post('status', q'[
DECLARE
    v_member  NUMBER := stso_portal.find_member(:full_name, :class_name, :ic4);
    v_items   SYS_REFCURSOR;
BEGIN
    :status_code := CASE WHEN v_member IS NULL THEN 404 ELSE 200 END;
    OWA_UTIL.MIME_HEADER('application/json', TRUE);
    APEX_JSON.OPEN_OBJECT;
    APEX_JSON.WRITE('ok', v_member IS NOT NULL);
    IF v_member IS NULL THEN
        APEX_JSON.WRITE('message', stso_portal.find_error);
    ELSE
        OPEN v_items FOR
            SELECT r.loan_id AS "loan_id", r.instrument_code AS "instrument_code",
                   r.section_name AS "section_name", r.brand AS "brand", r.status AS "status",
                   TO_CHAR(r.request_date, 'YYYY-MM-DD')  AS "request_date",
                   TO_CHAR(r.decision_date, 'YYYY-MM-DD') AS "decision_date",
                   TO_CHAR(r.borrow_date, 'YYYY-MM-DD')   AS "borrow_date",
                   TO_CHAR(r.due_date, 'YYYY-MM-DD')      AS "due_date",
                   TO_CHAR(r.return_date, 'YYYY-MM-DD')   AS "return_date",
                   r.remark AS "remark", r.item_state AS "item_state",
                   (SELECT rr.fee_rm FROM payment p JOIN rental_rate rr ON rr.rate_code = p.rate_code
                     WHERE p.loan_id = r.loan_id) AS "fee_paid_rm"
              FROM v_loan_register r
              JOIN loan l ON l.loan_id = r.loan_id
             WHERE l.member_id = v_member
             ORDER BY r.request_date DESC, r.loan_id DESC, r.instrument_code;
        APEX_JSON.WRITE('items', v_items);
    END IF;
    APEX_JSON.CLOSE_OBJECT;
END;]');

    -- Committee sign-in: full name and 6-digit PIN -> token for 8 hours
    post('committee/login', q'[
DECLARE
    v_token   VARCHAR2(64);
    v_member  NUMBER;
    v_expires DATE;
    v_error   VARCHAR2(400);
    v_name    member.full_name%TYPE;
    v_post    member.committee_post%TYPE;
BEGIN
    stso_portal.login(:full_name, :pin, v_token, v_member, v_expires, v_error);
    COMMIT;  -- keeps the count of wrong PINs as well as new sessions
    IF v_member IS NOT NULL THEN
        SELECT full_name, committee_post INTO v_name, v_post FROM member WHERE member_id = v_member;
    END IF;
    :status_code := CASE WHEN v_error IS NULL THEN 200 ELSE 401 END;
    OWA_UTIL.MIME_HEADER('application/json', TRUE);
    APEX_JSON.OPEN_OBJECT;
    APEX_JSON.WRITE('ok', v_error IS NULL);
    APEX_JSON.WRITE('token', v_token);
    APEX_JSON.WRITE('name', v_name);
    APEX_JSON.WRITE('post', v_post);
    APEX_JSON.WRITE('expires', TO_CHAR(v_expires, 'YYYY-MM-DD"T"HH24:MI:SS"+08:00"'));
    APEX_JSON.WRITE('message', v_error);
    APEX_JSON.CLOSE_OBJECT;
END;]');

    post('committee/logout', q'[
BEGIN
    stso_portal.logout(:token);
    COMMIT;
    OWA_UTIL.MIME_HEADER('application/json', TRUE);
    APEX_JSON.OPEN_OBJECT;
    APEX_JSON.WRITE('ok', TRUE);
    APEX_JSON.CLOSE_OBJECT;
END;]');

    -- R4/R7/R8: everything the committee pages show, read-only, no contact details.
    -- The same shapes as the public GET routes, plus holders and the register.
    post('committee/data', q'[
DECLARE
    v_member  NUMBER := stso_portal.token_member(:token);
    v_today   DATE := TRUNC(stso_portal.now_myt);
    v_cur     SYS_REFCURSOR;
BEGIN
    :status_code := CASE WHEN v_member IS NULL THEN 401 ELSE 200 END;
    OWA_UTIL.MIME_HEADER('application/json', TRUE);
    APEX_JSON.OPEN_OBJECT;
    APEX_JSON.WRITE('ok', v_member IS NOT NULL);
    IF v_member IS NULL THEN
        APEX_JSON.WRITE('message', 'Your sign-in has ended. Sign in again.');
        APEX_JSON.CLOSE_OBJECT;
        RETURN;
    END IF;

    OPEN v_cur FOR
        SELECT full_name AS "name", committee_post AS "post" FROM member WHERE member_id = v_member;
    APEX_JSON.WRITE('me', v_cur);

    OPEN v_cur FOR
        SELECT (SELECT COUNT(*) FROM instrument WHERE condition_grade <> 'Written Off') AS "instruments",
               (SELECT NVL(SUM(available), 0) FROM v_stock_dashboard)  AS "available",
               (SELECT COUNT(*) FROM v_open_items)                     AS "on_loan",
               (SELECT COUNT(*) FROM v_open_items
                 WHERE borrow_date IS NOT NULL AND due_date < v_today) AS "overdue",
               (SELECT COUNT(*) FROM instrument i
                 WHERE i.condition_grade = 'Damaged'
                   AND NOT EXISTS (SELECT 1 FROM v_open_items o
                                    WHERE o.instrument_code = i.instrument_code)) AS "damaged",
               (SELECT COUNT(*) FROM member)                           AS "members",
               (SELECT COUNT(*) FROM loan WHERE status = 'Pending')    AS "pending_requests",
               (SELECT NVL(SUM(price_rm), 0) FROM instrument
                 WHERE condition_grade <> 'Written Off')               AS "asset_value_rm",
               (SELECT NVL(SUM(r.fee_rm), 0) FROM payment p
                  JOIN rental_rate r ON r.rate_code = p.rate_code)     AS "fees_collected_rm",
               TO_CHAR(stso_portal.now_myt, 'YYYY-MM-DD"T"HH24:MI:SS"+08:00"') AS "as_of"
          FROM dual;
    APEX_JSON.WRITE('summary', v_cur);

    OPEN v_cur FOR
        SELECT no AS "no", instrument AS "section", codes AS "codes", total AS "total",
               available AS "available", on_loan AS "on_loan", damaged AS "damaged"
          FROM v_stock_dashboard
         ORDER BY no;
    APEX_JSON.WRITE('stock', v_cur);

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
               m.full_name AS "holder", m.class_name AS "holder_class", o.loan_id AS "loan_id",
               TO_CHAR(o.borrow_date, 'YYYY-MM-DD') AS "borrow_date",
               TO_CHAR(o.due_date, 'YYYY-MM-DD')    AS "due_date"
          FROM instrument i
          JOIN section s           ON s.section_id = i.section_id
          LEFT JOIN v_open_items o ON o.instrument_code = i.instrument_code
          LEFT JOIN member m       ON m.member_id = o.member_id
         ORDER BY s.section_name, LENGTH(i.instrument_code), i.instrument_code;
    APEX_JSON.WRITE('instruments', v_cur);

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
    APEX_JSON.CLOSE_OBJECT;
END;]');

    COMMIT;
END;
/
