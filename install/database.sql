-- =====================================================================
-- STSO Inventory & Loan Database
-- install/database.sql  (step 2 of "Putting the new version live", README.md)
--
-- Every script of that step in one. In SQL Workshop > SQL Scripts: Upload, then Run.
--
-- MADE BY install/build.mjs, so do not change anything here. The parts, in this order:
--    1  09_rest_api.sql           the routes of the website
--    2  10_teacher_todo.sql       the teachers' page
--    3  12_payment_proofs.sql     DuitNow receipts
--    4  13_student_login.sql      student logins
--    5  15_loan_signature.sql     signatures
--    6  16_store_checks.sql       damage and stock checks
--    7  18_club_loans.sql         loans to clubs
--    8  20_instrument_record.sql  the instrument record
--    9  28_real_lists.sql         students and instruments from a list
--   10  26_emails.sql             emails to students, switched off
--
-- It is one block, because SQL Workshop goes on after an error. This stops at the first
-- one, says in which part and what Oracle says, and leaves out everything after it. What
-- was done before stays. Safe to run again.
-- =====================================================================
DECLARE
    c_parts  CONSTANT PLS_INTEGER := 10;
    v_part   PLS_INTEGER := 0;
    v_file   VARCHAR2(100);
    v_what   VARCHAR2(100);
    v_text   CLOB;           -- the statement that comes next
    v_n      PLS_INTEGER;

    PROCEDURE say (p_text IN VARCHAR2) IS
    BEGIN
        DBMS_OUTPUT.PUT_LINE(p_text);
    END say;

    PROCEDURE part (p_file IN VARCHAR2, p_what IN VARCHAR2) IS
    BEGIN
        v_part := v_part + 1;
        v_file := p_file;
        v_what := p_what;
        say('Part ' || v_part || ' of ' || c_parts || ': ' || p_what || ' (' || p_file || ')');
    END part;

    PROCEDURE add (p_text IN VARCHAR2) IS
    BEGIN
        v_text := v_text || p_text;
    END add;

    -- Oracle says only that something does not compile. This says what is wrong with it.
    FUNCTION why (p_line IN PLS_INTEGER, p_type IN VARCHAR2, p_name IN VARCHAR2) RETURN VARCHAR2 IS
        v_out VARCHAR2(4000);
    BEGIN
        FOR e IN (SELECT line, text FROM user_errors
                   WHERE type = p_type AND name = p_name AND attribute = 'ERROR'
                   ORDER BY sequence FETCH FIRST 3 ROWS ONLY) LOOP
            v_out := SUBSTR(v_out || CHR(10) || 'line ' || (p_line + e.line - 1) || ': ' || e.text, 1, 1000);
        END LOOP;
        RETURN LOWER(p_type || ' ' || p_name) || ' does not compile' || v_out;
    END why;

    -- Runs the statement that begins in line p_line of the script
    PROCEDURE run (p_line IN PLS_INTEGER, p_type IN VARCHAR2 DEFAULT NULL, p_name IN VARCHAR2 DEFAULT NULL) IS
        v_why VARCHAR2(4000);
    BEGIN
        EXECUTE IMMEDIATE v_text;
        COMMIT;
        v_text := NULL;
    EXCEPTION
        WHEN OTHERS THEN
            v_why := CASE WHEN SQLCODE = -24344 THEN why(p_line, p_type, p_name) ELSE SUBSTR(DBMS_UTILITY.FORMAT_ERROR_STACK, 1, 1000) END;
            ROLLBACK;
            RAISE_APPLICATION_ERROR(-20990, 'STOPPED in part ' || v_part || ' of ' || c_parts || ', ' || v_what || ' (' || v_file
                || ', the statement in line ' || p_line || '). ' || CASE v_part WHEN 1 THEN NULL WHEN 2 THEN 'Part 1 is in. ' ELSE 'Parts 1 to ' || (v_part - 1) || ' are in. ' END
                || 'Nothing after this statement was done. Oracle says: ' || v_why);
    END run;
BEGIN
    SELECT COUNT(*) INTO v_n FROM user_tables WHERE table_name IN ('MEMBER', 'TEACHER', 'INSTRUMENT', 'LOAN', 'LOAN_ITEM', 'PAYMENT');
    IF v_n < 6 THEN
        RAISE_APPLICATION_ERROR(-20990, 'STOPPED before part 1, nothing was changed: this is not the database of STSO. Choose its schema at the top right of the page Run Script.');
    END IF;

    part('09_rest_api.sql', 'the routes of the website');
    add(q'~DECLARE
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
END;~');
    run(45);
    add(q'~DECLARE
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
END;~');
    run(98);
    add(q'~CREATE OR REPLACE PACKAGE stso_secure AS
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
END stso_secure;~');
    run(120, 'PACKAGE', 'STSO_SECURE');
    add(q'~CREATE OR REPLACE PACKAGE BODY stso_secure AS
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
END stso_secure;~');
    run(145, 'PACKAGE BODY', 'STSO_SECURE');
    add(q'~CREATE OR REPLACE PACKAGE stso_portal AS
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
END stso_portal;~');
    run(293, 'PACKAGE', 'STSO_PORTAL');
    add(q'~CREATE OR REPLACE PACKAGE BODY stso_portal AS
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
END stso_portal;~');
    run(318, 'PACKAGE BODY', 'STSO_PORTAL');
    add(q'~CREATE OR REPLACE PROCEDURE submit_request (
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
END submit_request;~');
    run(517, 'PROCEDURE', 'SUBMIT_REQUEST');
    add(q'~DECLARE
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
END;~');
    run(658);

    part('10_teacher_todo.sql', 'the teachers'' page');
    add(q'~CREATE OR REPLACE PACKAGE stso_todo AS

    -- the teacher signed in to the APEX app, or NULL if the account is not on the TEACHER list
    FUNCTION current_teacher RETURN NUMBER;

    -- the jobs; each raises an error with a plain message when a rule stops it
    PROCEDURE approve       (p_loan_id IN NUMBER, p_teacher_id IN NUMBER);
    PROCEDURE reject        (p_loan_id IN NUMBER, p_teacher_id IN NUMBER, p_reason IN VARCHAR2);
    PROCEDURE hand_over     (p_loan_id IN NUMBER, p_code IN VARCHAR2);
    -- Nobody came for what is still waiting on this loan. o_codes: what is free again.
    PROCEDURE not_collected (p_loan_id IN NUMBER, o_codes OUT VARCHAR2);
    PROCEDURE mark_paid     (p_loan_id IN NUMBER);
    PROCEDURE mark_returned (p_loan_id IN NUMBER, p_code IN VARCHAR2, p_teacher_id IN NUMBER,
                             p_condition IN VARCHAR2, p_note IN VARCHAR2);

    -- A plain message for an Oracle error. What a rule says is shown as it is. Anything
    -- else goes to the error log, and the page only gets its number.
    FUNCTION friendly (p_sqlcode IN NUMBER, p_sqlerrm IN VARCHAR2) RETURN VARCHAR2;

    -- From 22_teacher_sign_in.sql, which is optional: one line in the activity log, saved
    -- together with the change it is about, and one in the error log, saved at once.
    PROCEDURE note       (p_what IN VARCHAR2, p_member_id IN NUMBER DEFAULT NULL, p_detail IN VARCHAR2 DEFAULT NULL,
                          p_kind IN VARCHAR2 DEFAULT 'sign', p_loan_id IN NUMBER DEFAULT NULL, p_codes IN VARCHAR2 DEFAULT NULL);
    PROCEDURE note_error (p_place IN VARCHAR2, p_sqlcode IN NUMBER, p_sqlerrm IN VARCHAR2);
    -- Refuses to go on when this is the teachers' app and its second sign-in step was not done
    PROCEDURE only_when_in;

    -- From 18_club_loans.sql, which is optional: the club that has this instrument now,
    -- or NULL, and 'Y' when its section is not lent to students
    FUNCTION club_with       (p_code IN VARCHAR2) RETURN VARCHAR2;
    FUNCTION stays_at_school (p_code IN VARCHAR2) RETURN VARCHAR2;

    -- 26_emails.sql, when it is installed: sends what waits, tells the student that a password
    -- was changed, and is it switched on? An email never stops anything: these never fail.
    PROCEDURE mail_work;
    PROCEDURE mail_password (p_member_id IN NUMBER, p_first IN VARCHAR2);
    FUNCTION  mail_is_on RETURN BOOLEAN;

    -- the To do list as HTML, for the APEX Dynamic Content region
    FUNCTION render RETURN CLOB;

    -- APEX Ajax callback TODO_ACTION: x01 job, x02 loan, x03 instrument,
    -- x04 reason or note, x05 teacher chosen on screen, x06 condition
    PROCEDURE ajax;

END stso_todo;~');
    run(33, 'PACKAGE', 'STSO_TODO');
    add(q'~CREATE OR REPLACE PACKAGE BODY stso_todo AS

    FUNCTION esc (p IN VARCHAR2) RETURN VARCHAR2 IS
    BEGIN
        RETURN apex_escape.html(p);
    END esc;

    -- Is this package installed? A broken one counts as installed, so that calling it
    -- fails and nothing opens by accident.
    FUNCTION has (p_package IN VARCHAR2) RETURN BOOLEAN IS
        v_n  PLS_INTEGER;
    BEGIN
        SELECT COUNT(*) INTO v_n FROM user_objects WHERE object_type = 'PACKAGE' AND object_name = p_package;
        RETURN v_n > 0;
    END has;

    -- 22_teacher_sign_in.sql: 'in' when this account may go on, otherwise the step it has to do first
    FUNCTION guard_state RETURN VARCHAR2 IS
        v_state  VARCHAR2(10) := 'in';
    BEGIN
        IF has('STSO_GUARD') THEN
            EXECUTE IMMEDIATE 'BEGIN :s := stso_guard.state; END;' USING OUT v_state;
        END IF;
        RETURN NVL(v_state, 'start');
    END guard_state;

    PROCEDURE only_when_in IS
    BEGIN
        IF SYS_CONTEXT('APEX$SESSION', 'APP_ID') = '166554' AND guard_state <> 'in' THEN
            RAISE_APPLICATION_ERROR(-20107, 'Type your sign-in code on the first page of the app, then try again.');
        END IF;
    END only_when_in;

    PROCEDURE note (p_what IN VARCHAR2, p_member_id IN NUMBER DEFAULT NULL, p_detail IN VARCHAR2 DEFAULT NULL,
                    p_kind IN VARCHAR2 DEFAULT 'sign', p_loan_id IN NUMBER DEFAULT NULL, p_codes IN VARCHAR2 DEFAULT NULL) IS
    BEGIN
        IF has('STSO_LOG') THEN
            EXECUTE IMMEDIATE 'BEGIN stso_log.note(p_what => :w, p_kind => :k, p_loan_id => :l, p_member_id => :m, p_codes => :c, p_detail => :d); END;'
                USING p_what, p_kind, p_loan_id, p_member_id, p_codes, p_detail;
        END IF;
    END note;

    -- The number of the line in the error log, or NULL without 22. Never fails itself.
    FUNCTION error_number (p_place IN VARCHAR2, p_sqlcode IN NUMBER, p_sqlerrm IN VARCHAR2) RETURN NUMBER IS
        v_id     NUMBER;
        v_trace  VARCHAR2(2000) := SUBSTR(DBMS_UTILITY.FORMAT_ERROR_BACKTRACE, 1, 1000);
    BEGIN
        IF has('STSO_LOG') THEN
            EXECUTE IMMEDIATE 'BEGIN :i := stso_log.error(:p, :c, :e, :t); END;'
                USING OUT v_id, IN p_place, IN p_sqlcode, IN SUBSTR(p_sqlerrm, 1, 2000), IN v_trace;
        END IF;
        RETURN v_id;
    EXCEPTION
        WHEN OTHERS THEN
            RETURN NULL;
    END error_number;

    PROCEDURE note_error (p_place IN VARCHAR2, p_sqlcode IN NUMBER, p_sqlerrm IN VARCHAR2) IS
        v_id  NUMBER;
    BEGIN
        v_id := error_number(p_place, p_sqlcode, p_sqlerrm);
    END note_error;

    PROCEDURE mail_work IS
    BEGIN
        IF has('STSO_MAIL') THEN
            EXECUTE IMMEDIATE 'BEGIN stso_mail.work; END;';
        END IF;
    EXCEPTION
        WHEN OTHERS THEN
            note_error('emails', SQLCODE, SQLERRM);
    END mail_work;

    PROCEDURE mail_password (p_member_id IN NUMBER, p_first IN VARCHAR2) IS
    BEGIN
        IF has('STSO_MAIL') THEN
            EXECUTE IMMEDIATE 'BEGIN stso_mail.password_changed(:m, :f); END;' USING p_member_id, p_first;
        END IF;
    EXCEPTION
        WHEN OTHERS THEN
            note_error('emails', SQLCODE, SQLERRM);
    END mail_password;

    FUNCTION mail_is_on RETURN BOOLEAN IS
        v_on VARCHAR2(1) := 'N';
    BEGIN
        IF has('STSO_MAIL') THEN
            EXECUTE IMMEDIATE 'BEGIN :o := stso_mail.is_on; END;' USING OUT v_on;
        END IF;
        RETURN NVL(v_on, 'N') = 'Y';
    EXCEPTION
        WHEN OTHERS THEN
            note_error('emails', SQLCODE, SQLERRM);
            RETURN FALSE;
    END mail_is_on;

    FUNCTION current_teacher RETURN NUMBER IS
        v_user  VARCHAR2(255) := UPPER(SYS_CONTEXT('APEX$SESSION', 'APP_USER'));
        v_id    teacher.teacher_id%TYPE;
    BEGIN
        IF v_user IS NULL THEN
            RETURN NULL;
        END IF;
        IF has('STSO_GUARD') THEN   -- the teacher whose start code this account used, and nobody else
            EXECUTE IMMEDIATE 'BEGIN :t := stso_guard.current_teacher; END;' USING OUT v_id;
            RETURN v_id;
        END IF;
        SELECT MIN(teacher_id) INTO v_id
          FROM teacher
         WHERE UPPER(email) = v_user
            OR UPPER(username) = v_user;
        RETURN v_id;
    END current_teacher;

    PROCEDURE need_teacher (p_teacher_id IN NUMBER) IS
        v_n  PLS_INTEGER;
    BEGIN
        SELECT COUNT(*) INTO v_n FROM teacher WHERE teacher_id = p_teacher_id;
        IF v_n = 0 THEN
            RAISE_APPLICATION_ERROR(-20101,
                'Choose which teacher you are, at the top of the list, first.');
        END IF;
    END need_teacher;

    -- Another teacher was quicker, or the student withdrew it on the website (me/withdraw)
    PROCEDURE not_waiting (p_loan_id IN NUMBER) IS
        v_n  PLS_INTEGER;
    BEGIN
        SELECT COUNT(*) INTO v_n FROM loan WHERE loan_id = p_loan_id;
        RAISE_APPLICATION_ERROR(-20102, 'Request ' || p_loan_id
            || CASE WHEN v_n = 0 THEN ' is not there any more. The student may have withdrawn it.' ELSE ' has already been decided.' END
            || ' The list has been refreshed.');
    END not_waiting;

    -- R2, BR7: Pending -> Approved. The triggers check BR6 and BR8.
    PROCEDURE approve (p_loan_id IN NUMBER, p_teacher_id IN NUMBER) IS
    BEGIN
        need_teacher(p_teacher_id);
        UPDATE loan
           SET status        = 'Approved',
               teacher_id    = p_teacher_id,
               decision_date = TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24)
         WHERE loan_id = p_loan_id
           AND status  = 'Pending';
        IF SQL%ROWCOUNT = 0 THEN
            not_waiting(p_loan_id);
        END IF;
    END approve;

    -- R2, BR7: Pending -> Rejected; the reason goes first in each item's remark
    PROCEDURE reject (p_loan_id IN NUMBER, p_teacher_id IN NUMBER, p_reason IN VARCHAR2) IS
        v_reason  VARCHAR2(600) := TRIM(p_reason);
    BEGIN
        need_teacher(p_teacher_id);
        UPDATE loan
           SET status        = 'Rejected',
               teacher_id    = p_teacher_id,
               decision_date = TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24)
         WHERE loan_id = p_loan_id
           AND status  = 'Pending';
        IF SQL%ROWCOUNT = 0 THEN
            not_waiting(p_loan_id);
        END IF;
        IF v_reason IS NOT NULL THEN
            UPDATE loan_item
               SET remark = SUBSTRB('Rejected: ' || v_reason
                                    || CASE WHEN remark IS NULL THEN NULL ELSE ' | ' || remark END, 1, 200)
             WHERE loan_id = p_loan_id;
        END IF;
    END reject;

    -- R4, BR10: the member takes the instrument and signs for it
    PROCEDURE hand_over (p_loan_id IN NUMBER, p_code IN VARCHAR2) IS
        v_bad  instrument.condition_grade%TYPE;
    BEGIN
        -- Broken since the approval. (BR8 looks after the hand-over, at what still waits, so this one is not in its list.)
        SELECT MAX(ins.condition_grade) INTO v_bad
          FROM loan_item li
          JOIN instrument ins ON ins.instrument_code = li.instrument_code
         WHERE li.loan_id = p_loan_id
           AND li.instrument_code = p_code
           AND li.borrow_date IS NULL
           AND ins.condition_grade NOT IN ('Good', 'Fair');
        IF v_bad IS NOT NULL THEN
            RAISE_APPLICATION_ERROR(-20109,
                p_code || ' is ' || LOWER(v_bad) || ', so it stays here. Have it repaired first, or press Not collected.');
        END IF;
        UPDATE loan_item li
           SET borrow_date = TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24),
               borrow_sign = (SELECT m.full_name
                                FROM loan l
                                JOIN member m ON m.member_id = l.member_id
                               WHERE l.loan_id = li.loan_id)
         WHERE li.loan_id = p_loan_id
           AND li.instrument_code = p_code
           AND li.borrow_date IS NULL
           AND EXISTS (SELECT 1 FROM loan l
                        WHERE l.loan_id = li.loan_id
                          AND l.status  = 'Approved');
        IF SQL%ROWCOUNT = 0 THEN
            RAISE_APPLICATION_ERROR(-20103,
                p_code || ' on request ' || p_loan_id
                || ' is not waiting to be handed over. The list has been refreshed.');
        END IF;
    END hand_over;

    -- Holds the loan until the end of this transaction, so that two teachers, or a teacher and
    -- a receipt that is just being sent, never work on it at the same moment. A receipt that
    -- waits for a teacher comes first. (12_payment_proofs.sql is optional.)
    PROCEDURE hold_loan (p_loan_id IN NUMBER) IS
        v_n  PLS_INTEGER;
    BEGIN
        SELECT MAX(loan_id) INTO v_n FROM loan WHERE loan_id = p_loan_id;
        IF v_n IS NULL THEN
            RAISE_APPLICATION_ERROR(-20106, 'That request is not there any more. The list has been refreshed.');
        END IF;
        SELECT loan_id INTO v_n FROM loan WHERE loan_id = p_loan_id FOR UPDATE;
        SELECT COUNT(*) INTO v_n FROM user_tables WHERE table_name = 'PAYMENT_PROOF';
        IF v_n > 0 THEN
            EXECUTE IMMEDIATE 'SELECT COUNT(*) FROM payment_proof WHERE loan_id = :id AND status = ''Submitted'''
                INTO v_n USING p_loan_id;
            IF v_n > 0 THEN
                RAISE_APPLICATION_ERROR(-20105, 'Review the submitted DuitNow receipt first.');
            END IF;
        END IF;
    END hold_loan;

    -- Nobody came, or it is not needed any more. When nothing on the loan was collected it ends
    -- (Approved -> Closed) and stays in the records without a hand-over date, which v_loan_register
    -- shows as Closed. When a part was collected, only the rest comes off it, because a loan has
    -- one status for all its instruments; it ends when what was collected is back already.
    PROCEDURE not_collected (p_loan_id IN NUMBER, o_codes OUT VARCHAR2) IS
        v_today  DATE := TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24);
        v_by     VARCHAR2(60) := 'ot collected by ' || TO_CHAR(v_today, 'FMDD Mon YYYY', 'NLS_DATE_LANGUAGE=ENGLISH');
        v_note   VARCHAR2(120);
        v_taken  PLS_INTEGER;
        v_out    PLS_INTEGER;
    BEGIN
        hold_loan(p_loan_id);
        FOR i IN (SELECT li.instrument_code
                    FROM loan_item li
                    JOIN loan l ON l.loan_id = li.loan_id
                   WHERE li.loan_id = p_loan_id
                     AND li.borrow_date IS NULL
                     AND l.status = 'Approved'
                   ORDER BY li.instrument_code
                     FOR UPDATE OF li.borrow_date) LOOP
            o_codes := o_codes || CASE WHEN o_codes IS NOT NULL THEN ' and ' END || i.instrument_code;
        END LOOP;
        IF o_codes IS NULL THEN
            RAISE_APPLICATION_ERROR(-20108,
                'Nothing on request ' || p_loan_id || ' is waiting to be collected. The list has been refreshed.');
        END IF;

        SELECT COUNT(borrow_date), COUNT(CASE WHEN borrow_date IS NOT NULL AND return_date IS NULL THEN 1 END)
          INTO v_taken, v_out
          FROM loan_item
         WHERE loan_id = p_loan_id;
        IF v_taken > 0 THEN
            DELETE FROM loan_item WHERE loan_id = p_loan_id AND borrow_date IS NULL;
            v_note := o_codes || ' n' || v_by;
        ELSE
            v_note := 'N' || v_by;
        END IF;
        IF v_out = 0 THEN   -- before the note: BR8 lets nobody touch an open loan whose instrument broke in the meantime
            UPDATE loan SET status = 'Closed' WHERE loan_id = p_loan_id;
        END IF;
        UPDATE loan_item
           SET remark = SUBSTRB(v_note || CASE WHEN remark IS NULL THEN NULL ELSE ' | ' || remark END, 1, 200)
         WHERE loan_id = p_loan_id;
    END not_collected;

    -- R6, BR11: the fee is paid once; the trigger picks the rate from the loan length
    PROCEDURE mark_paid (p_loan_id IN NUMBER) IS
    BEGIN
        INSERT INTO payment (loan_id, paid_date)
        VALUES (p_loan_id, TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24));
    EXCEPTION
        WHEN DUP_VAL_ON_INDEX THEN
            RAISE_APPLICATION_ERROR(-20104,
                'The fee for request ' || p_loan_id || ' is already paid.');
    END mark_paid;

    -- R4, BR10, BR3: the instrument comes back and the teacher signs it in.
    -- A new condition is saved on the instrument; the loan closes when every
    -- instrument on it is back (Approved -> Closed).
    PROCEDURE mark_returned (p_loan_id IN NUMBER, p_code IN VARCHAR2, p_teacher_id IN NUMBER,
                             p_condition IN VARCHAR2, p_note IN VARCHAR2) IS
        v_note  VARCHAR2(600) := TRIM(p_note);
        v_left  PLS_INTEGER;
    BEGIN
        need_teacher(p_teacher_id);
        IF p_condition IS NOT NULL AND p_condition NOT IN ('Good', 'Fair', 'Damaged') THEN
            RAISE_APPLICATION_ERROR(-20105, 'Choose Good, Fair or Damaged for the condition.');
        END IF;

        UPDATE loan_item
           SET return_date = TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24),
               return_sign = (SELECT full_name FROM teacher WHERE teacher_id = p_teacher_id),
               remark      = CASE WHEN v_note IS NULL THEN remark
                                  ELSE SUBSTRB('Returned: ' || v_note
                                               || CASE WHEN remark IS NULL THEN NULL ELSE ' | ' || remark END, 1, 200)
                             END
         WHERE loan_id = p_loan_id
           AND instrument_code = p_code
           AND borrow_date IS NOT NULL
           AND return_date IS NULL;
        IF SQL%ROWCOUNT = 0 THEN
            RAISE_APPLICATION_ERROR(-20106,
                p_code || ' on request ' || p_loan_id
                || ' is not out on loan. The list has been refreshed.');
        END IF;

        IF p_condition IS NOT NULL THEN
            UPDATE instrument
               SET condition_grade = p_condition,
                   remark          = CASE WHEN v_note IS NULL THEN remark ELSE SUBSTRB(v_note, 1, 200) END
             WHERE instrument_code = p_code
               AND condition_grade <> p_condition;
        END IF;

        SELECT COUNT(*) INTO v_left
          FROM loan_item
         WHERE loan_id = p_loan_id
           AND return_date IS NULL;
        IF v_left = 0 THEN
            UPDATE loan
               SET status = 'Closed'
             WHERE loan_id = p_loan_id
               AND status  = 'Approved';
        END IF;
    END mark_returned;

    FUNCTION friendly (p_sqlcode IN NUMBER, p_sqlerrm IN VARCHAR2) RETURN VARCHAR2 IS
        v_first  VARCHAR2(4000) := REGEXP_SUBSTR(p_sqlerrm, '[^' || CHR(10) || ']+');
        v_id     NUMBER;
    BEGIN
        IF p_sqlcode BETWEEN -20999 AND -20000 THEN
            RETURN REGEXP_REPLACE(v_first, '^ORA-[0-9]+: ');
        ELSIF INSTR(UPPER(p_sqlerrm), UPPER('ck_loan_decision_date')) > 0 THEN
            RETURN 'The return month of this request has already passed. '
                || 'Reject it and ask the member to send a new request.';
        ELSIF INSTR(UPPER(p_sqlerrm), UPPER('ck_item_return_after')) > 0 THEN
            RETURN 'The return date cannot be before the hand-over date.';
        END IF;
        -- What Oracle says can hold the values of a row, so nobody gets to see it here.
        v_id := error_number(SUBSTR(apex_application.g_x01, 1, 30), p_sqlcode, p_sqlerrm);
        RETURN 'The database did not accept this, and nothing was saved. Try again. If it happens again, tell the person who looks after this app: '
            || CASE WHEN v_id IS NULL THEN 'ORA-' || LPAD(ABS(p_sqlcode), 5, '0') ELSE 'error ' || v_id END || '.';
    END friendly;

    -- One value about one instrument. Without 18 there is no such table, and no answer.
    FUNCTION from_clubs (p_sql IN VARCHAR2, p_code IN VARCHAR2) RETURN VARCHAR2 IS
        v_n     PLS_INTEGER;
        v_text  VARCHAR2(400);
    BEGIN
        SELECT COUNT(*) INTO v_n FROM user_tables WHERE table_name = 'CLUB_LOAN_ITEM';
        IF v_n > 0 THEN
            EXECUTE IMMEDIATE p_sql INTO v_text USING p_code;
        END IF;
        RETURN v_text;
    END from_clubs;

    FUNCTION club_with (p_code IN VARCHAR2) RETURN VARCHAR2 IS
    BEGIN
        RETURN from_clubs('SELECT MAX(c.club_name) FROM club_loan_item ci JOIN club_loan c ON c.club_loan_id = ci.club_loan_id '
                          || 'WHERE ci.returned_on IS NULL AND ci.instrument_code = :code', p_code);
    END club_with;

    FUNCTION stays_at_school (p_code IN VARCHAR2) RETURN VARCHAR2 IS
    BEGIN
        RETURN NVL(from_clubs('SELECT MAX(''Y'') FROM instrument i JOIN school_only_section o ON o.section_id = i.section_id '
                              || 'WHERE i.instrument_code = :code', p_code), 'N');
    END stays_at_school;

    -- ------------------------------------------------------------------
    -- render
    -- ------------------------------------------------------------------
    FUNCTION render RETURN CLOB IS
        v_out       CLOB;
        v_teacher   NUMBER := current_teacher;
        v_tname     teacher.full_name%TYPE;
        v_pending   PLS_INTEGER;
        v_handover  PLS_INTEGER;
        v_out_n     PLS_INTEGER;
        v_overdue   PLS_INTEGER;
        v_today     DATE := TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24);
        v_warn      VARCHAR2(4000);
        v_club      VARCHAR2(400);
        v_held      PLS_INTEGER;
        v_asked     PLS_INTEGER;
        v_n         PLS_INTEGER;
        v_open      VARCHAR2(80);
        v_state     VARCHAR2(10) := guard_state;

        PROCEDURE add (p IN VARCHAR2) IS
        BEGIN
            v_out := v_out || p;
        END add;

        FUNCTION d (p IN DATE) RETURN VARCHAR2 IS
        BEGIN
            RETURN TO_CHAR(p, 'FMDD Mon YYYY', 'NLS_DATE_LANGUAGE=ENGLISH');
        END d;

        FUNCTION month_of (p IN DATE) RETURN VARCHAR2 IS
        BEGIN
            RETURN TO_CHAR(p, 'FMMon YYYY', 'NLS_DATE_LANGUAGE=ENGLISH');
        END month_of;

        -- "Fee RM 10, not paid" with a Paid button, or "Fee paid"
        PROCEDURE fee_line (p_loan_id IN NUMBER) IS
            v_paid  PLS_INTEGER;
            v_fee   NUMBER;
        BEGIN
            SELECT COUNT(*) INTO v_paid FROM payment WHERE loan_id = p_loan_id;
            IF v_paid > 0 THEN
                add('<div class="todo-fee is-paid" data-loan="' || p_loan_id || '">Fee paid</div>');
                RETURN;
            END IF;
            SELECT MAX(rr.fee_rm) INTO v_fee
              FROM loan l
              JOIN rental_rate rr
                ON FLOOR(MONTHS_BETWEEN(l.due_date, l.decision_date)) BETWEEN rr.min_months AND rr.max_months
             WHERE l.loan_id = p_loan_id;
            add('<div class="todo-fee">Fee ' || CASE WHEN v_fee IS NULL THEN '' ELSE 'RM ' || v_fee || ' ' END
                || 'not paid yet <button type="button" class="t-Button t-Button--small" data-todo="paid" data-loan="'
                || p_loan_id || '" data-what="the fee' || CASE WHEN v_fee IS NULL THEN '' ELSE ' of RM ' || v_fee END
                || ' for request ' || p_loan_id || '">Paid</button></div>');
        END fee_line;
    BEGIN
        -- Nothing about anybody leaves before the second sign-in step (apex/stso-guard.js asks for it).
        IF v_state <> 'in' THEN
            RETURN '<div class="todo is-locked" data-guard="' || esc(v_state) || '" data-out="' || esc(v('LOGOUT_URL')) || '"><p class="todo-empty">'
                || 'One more step before the list opens. If nothing else appears here, refresh the page.</p></div>';
        END IF;

        IF v_teacher IS NOT NULL THEN
            SELECT full_name INTO v_tname FROM teacher WHERE teacher_id = v_teacher;
        END IF;

        SELECT COUNT(*) INTO v_pending FROM loan WHERE status = 'Pending';
        SELECT COUNT(*) INTO v_handover
          FROM loan_item li JOIN loan l ON l.loan_id = li.loan_id
         WHERE l.status = 'Approved' AND li.borrow_date IS NULL;
        SELECT COUNT(*), COUNT(CASE WHEN l.due_date < v_today THEN 1 END)
          INTO v_out_n, v_overdue
          FROM loan_item li JOIN loan l ON l.loan_id = li.loan_id
         WHERE l.status = 'Approved' AND li.borrow_date IS NOT NULL AND li.return_date IS NULL;

        add('<div class="todo" data-teacher="' || v_teacher || '">');

        -- who is signed in
        IF v_teacher IS NOT NULL THEN
            add('<p class="todo-who">Signed in as <strong>' || esc(v_tname) || '</strong>. '
                || 'Your name goes on every decision and return you record.</p>');
        ELSE
            add('<div class="todo-who is-choose"><label for="todo-teacher">'
                || esc(SYS_CONTEXT('APEX$SESSION', 'APP_USER'))
                || ' is not on the Teachers list. Record jobs as:</label> '
                || '<select id="todo-teacher" class="todo-select"><option value="">Choose a teacher</option>');
            FOR t IN (SELECT teacher_id, full_name FROM teacher ORDER BY full_name) LOOP
                add('<option value="' || t.teacher_id || '">' || esc(t.full_name) || '</option>');
            END LOOP;
            add('</select></div>');
        END IF;

        -- 1. requests to decide (the dashboard cards above already show the store totals,
        --    so each heading carries only its own count)
        add('<section class="todo-sec" id="todo-decide"><h2 class="todo-h">Requests to decide '
            || '<span class="todo-n' || CASE WHEN v_pending > 0 THEN ' is-due' END || '">' || v_pending || '</span></h2>'
            || '<p class="todo-hint">Sent from the borrowing form on the website. Approve when the instruments are free and in good order.</p>');
        IF v_pending = 0 THEN
            add('<p class="todo-empty">Nothing to decide. New requests from the borrowing form appear here.</p>');
        END IF;
        FOR r IN (SELECT l.loan_id, l.member_id, l.request_date, l.due_date,
                         m.full_name, m.class_name, s.section_name
                    FROM loan l
                    JOIN member m  ON m.member_id  = l.member_id
                    JOIN section s ON s.section_id = m.section_id
                   WHERE l.status = 'Pending'
                   ORDER BY l.request_date, l.loan_id) LOOP
            v_warn := NULL;
            add('<article class="todo-card"><div class="todo-main">'
                || '<h3 class="todo-name">' || esc(r.full_name) || '</h3>'
                || '<p class="todo-meta">' || esc(r.class_name) || ' &middot; ' || esc(r.section_name)
                || ' &middot; request ' || r.loan_id || ', sent ' || d(r.request_date) || '</p><ul class="todo-items">');
            SELECT COUNT(*) INTO v_asked FROM loan_item WHERE loan_id = r.loan_id;
            FOR i IN (SELECT li.instrument_code, ins.brand, ins.condition_grade, li.remark,
                             (SELECT COUNT(*) FROM v_open_items o
                               WHERE o.instrument_code = li.instrument_code) AS out_now
                        FROM loan_item li
                        JOIN instrument ins ON ins.instrument_code = li.instrument_code
                       WHERE li.loan_id = r.loan_id
                       ORDER BY li.instrument_code) LOOP
                add('<li><b>' || esc(i.instrument_code) || '</b> ' || esc(i.brand) || ', ' || LOWER(i.condition_grade)
                    || CASE WHEN i.remark IS NOT NULL THEN '<span class="todo-remark">&ldquo;' || esc(i.remark) || '&rdquo;</span>' END
                    || '</li>');
                v_club := CASE WHEN i.out_now > 0 THEN club_with(i.instrument_code) END;
                IF v_club IS NOT NULL THEN
                    v_warn := v_warn || '<li>' || esc(i.instrument_code) || ' is with ' || esc(v_club) || '.</li>';
                ELSIF i.out_now > 0 THEN
                    v_warn := v_warn || '<li>' || esc(i.instrument_code) || ' is already lent to someone else.</li>';
                ELSIF stays_at_school(i.instrument_code) = 'Y' THEN
                    v_warn := v_warn || '<li>' || esc(i.instrument_code) || ' stays at school and is not lent to students. Reject this request.</li>';
                ELSIF i.condition_grade NOT IN ('Good', 'Fair') THEN
                    v_warn := v_warn || '<li>' || esc(i.instrument_code) || ' is ' || LOWER(i.condition_grade) || '.</li>';
                END IF;
            END LOOP;
            add('</ul><p class="todo-meta">Until the end of <b>' || month_of(r.due_date) || '</b></p>');
            SELECT COUNT(*) INTO v_held FROM v_open_items WHERE member_id = r.member_id;
            IF v_held + v_asked > 2 THEN
                v_warn := v_warn || '<li>' || esc(r.full_name) || ' already has ' || v_held
                       || CASE WHEN v_held = 1 THEN ' instrument' ELSE ' instruments' END
                       || '. Nobody may hold more than 2.</li>';
            END IF;
            IF r.due_date < v_today THEN
                v_warn := v_warn || '<li>The return month has passed. Reject this request.</li>';
            END IF;
            IF v_warn IS NOT NULL THEN
                add('<ul class="todo-warn">' || v_warn || '</ul>');
            END IF;
            -- who else waits for the same instrument, and who asked first
            v_n := 0;
            FOR o IN (SELECT li.instrument_code, l.loan_id, l.request_date, m.full_name, m.class_name
                        FROM loan_item own
                        JOIN loan_item li ON li.instrument_code = own.instrument_code AND li.loan_id <> own.loan_id
                        JOIN loan l       ON l.loan_id = li.loan_id
                        JOIN member m     ON m.member_id = l.member_id
                       WHERE own.loan_id = r.loan_id
                         AND l.status = 'Pending'
                         AND NOT EXISTS (SELECT 1 FROM v_open_items x WHERE x.instrument_code = li.instrument_code)
                       ORDER BY li.instrument_code, l.request_date, l.loan_id) LOOP
                v_n := v_n + 1;
                add(CASE WHEN v_n = 1 THEN '<ul class="todo-also">' END
                    || '<li>' || esc(o.full_name) || ', ' || esc(o.class_name) || ', asked for ' || esc(o.instrument_code)
                    || CASE WHEN o.request_date < r.request_date OR (o.request_date = r.request_date AND o.loan_id < r.loan_id)
                            THEN ' earlier' ELSE ' later' END
                    || ': request ' || o.loan_id || ', sent ' || d(o.request_date) || '.</li>');
            END LOOP;
            IF v_n > 0 THEN
                add('</ul>');
            END IF;
            add('</div><div class="todo-acts">'
                || '<button type="button" class="t-Button t-Button--hot" data-todo="approve" data-loan="' || r.loan_id
                || '" data-what="request ' || r.loan_id || ' from ' || esc(r.full_name) || '">Approve</button>'
                || '<button type="button" class="t-Button" data-todo="open">Reject&hellip;</button></div>'
                || '<div class="todo-panel" hidden>'
                || '<label class="todo-label" for="todo-r' || r.loan_id || '">Reason (shown in the loan record on the website)</label>'
                || '<input type="text" class="todo-input" id="todo-r' || r.loan_id || '" maxlength="150" '
                || 'placeholder="e.g. Violin-3 is kept for the school concert">'
                || '<div class="todo-panel-acts"><button type="button" class="t-Button t-Button--danger" data-todo="reject" data-loan="'
                || r.loan_id || '">Reject request</button>'
                || '<button type="button" class="t-Button t-Button--noUI" data-todo="close">Cancel</button></div></div>'
                || '</article>');
        END LOOP;
        add('</section>');

        -- 2. instruments to hand over
        add('<section class="todo-sec" id="todo-handover"><h2 class="todo-h">Instruments to hand over '
            || '<span class="todo-n' || CASE WHEN v_handover > 0 THEN ' is-due' END || '">' || v_handover || '</span></h2>'
            || '<p class="todo-hint">Approved and waiting to be collected. Press Handed over when the member takes the instrument. If a signature is missing, have them sign the printed slip first.</p>');
        IF v_handover = 0 THEN
            add('<p class="todo-empty">Nothing to hand over.</p>');
        END IF;
        FOR r IN (SELECT l.loan_id, l.decision_date, l.due_date, m.full_name, m.class_name,
                         (SELECT COUNT(*) FROM loan_item c WHERE c.loan_id = l.loan_id AND c.borrow_date IS NOT NULL) AS taken,
                         (SELECT COUNT(*) FROM payment p WHERE p.loan_id = l.loan_id) AS paid
                    FROM loan l
                    JOIN member m ON m.member_id = l.member_id
                   WHERE l.status = 'Approved'
                     AND EXISTS (SELECT 1 FROM loan_item li
                                  WHERE li.loan_id = l.loan_id AND li.borrow_date IS NULL)
                   ORDER BY l.decision_date, l.loan_id) LOOP
            add('<article class="todo-card"><div class="todo-main">'
                || '<h3 class="todo-name">' || esc(r.full_name) || '</h3>'
                || '<p class="todo-meta">' || esc(r.class_name) || ' &middot; request ' || r.loan_id
                || ', approved ' || d(r.decision_date) || ' &middot; until the end of ' || month_of(r.due_date) || '</p>'
                || CASE WHEN v_today - r.decision_date >= 14
                        THEN '<p class="todo-wait">Waiting to be collected for ' || (v_today - r.decision_date) || ' days.</p>' END);
            fee_line(r.loan_id);
            add('</div><ul class="todo-rows">');
            v_open := NULL;
            v_n := 0;
            FOR i IN (SELECT li.instrument_code, ins.brand || CASE WHEN ins.condition_grade NOT IN ('Good', 'Fair')
~');
    add(q'^                                                                   THEN ', ' || LOWER(ins.condition_grade) END AS brand
                        FROM loan_item li
                        JOIN instrument ins ON ins.instrument_code = li.instrument_code
                       WHERE li.loan_id = r.loan_id AND li.borrow_date IS NULL
                       ORDER BY li.instrument_code) LOOP
                v_open := v_open || CASE WHEN v_open IS NOT NULL THEN ' and ' END || i.instrument_code;
                v_n := v_n + 1;
                add('<li><span><b>' || esc(i.instrument_code) || '</b> ' || esc(i.brand) || '</span>'
                    || '<button type="button" class="t-Button t-Button--hot" data-todo="handover" data-loan="' || r.loan_id
                    || '" data-code="' || esc(i.instrument_code) || '" data-what="' || esc(i.instrument_code)
                    || ' to ' || esc(r.full_name) || '">Handed over</button></li>');
            END LOOP;
            add('</ul><div class="todo-acts is-last"><button type="button" class="t-Button" data-todo="open">Not collected&hellip;</button></div>'
                || '<div class="todo-panel" tabindex="-1" hidden><p class="todo-ask">Did nobody come for <b>' || esc(v_open) || '</b>, or '
                || CASE WHEN v_n > 1 THEN 'are they not needed any more? They become' ELSE 'is it not needed any more? It becomes' END || ' free for others'
                || CASE WHEN r.taken > 0 THEN ' and ' || CASE WHEN v_n > 1 THEN 'come' ELSE 'comes' END || ' off request ' || r.loan_id || '.'
                        ELSE ', and request ' || r.loan_id || ' ends as not collected.' END
                || CASE WHEN r.paid > 0 THEN ' The fee is already paid. That stays in the records.' END || '</p>'
                || '<div class="todo-panel-acts"><button type="button" class="t-Button t-Button--danger" data-todo="uncollected" data-loan="'
                || r.loan_id || '">Not collected</button>'
                || '<button type="button" class="t-Button t-Button--noUI" data-todo="close">Cancel</button></div></div></article>');
        END LOOP;
        add('</section>');

        -- 3. instruments out on loan, overdue first
        add('<section class="todo-sec" id="todo-out"><h2 class="todo-h">Out on loan '
            || '<span class="todo-n">' || v_out_n || '</span>'
            || CASE WHEN v_overdue > 0 THEN ' <span class="todo-n is-late">' || v_overdue || ' overdue</span>' END
            || '</h2>'
            || '<p class="todo-hint">Press Returned when an instrument comes back. The loan closes by itself when everything on it is back.</p>');
        IF v_out_n = 0 THEN
            add('<p class="todo-empty">No instruments are out.</p>');
        END IF;
        FOR r IN (SELECT l.loan_id, l.due_date, m.full_name, m.class_name
                    FROM loan l
                    JOIN member m ON m.member_id = l.member_id
                   WHERE l.status = 'Approved'
                     AND EXISTS (SELECT 1 FROM loan_item li
                                  WHERE li.loan_id = l.loan_id
                                    AND li.borrow_date IS NOT NULL AND li.return_date IS NULL)
                   ORDER BY l.due_date, l.loan_id) LOOP
            add('<article class="todo-card' || CASE WHEN r.due_date < v_today THEN ' is-late' END || '"><div class="todo-main">'
                || '<h3 class="todo-name">' || esc(r.full_name) || '</h3>'
                || '<p class="todo-meta">' || esc(r.class_name) || ' &middot; request ' || r.loan_id || ' &middot; due '
                || CASE WHEN r.due_date < v_today
                        THEN '<b class="todo-late">' || d(r.due_date) || ', ' || (v_today - r.due_date)
                             || CASE WHEN v_today - r.due_date = 1 THEN ' day' ELSE ' days' END || ' late</b>'
                        ELSE d(r.due_date) END
                || '</p>');
            fee_line(r.loan_id);
            add('</div><ul class="todo-rows">');
            v_n := 0;
            FOR i IN (SELECT li.instrument_code, ins.brand, li.borrow_date
                        FROM loan_item li
                        JOIN instrument ins ON ins.instrument_code = li.instrument_code
                       WHERE li.loan_id = r.loan_id
                         AND li.borrow_date IS NOT NULL AND li.return_date IS NULL
                       ORDER BY li.instrument_code) LOOP
                v_n := v_n + 1;
                add('<li class="todo-row"><span><b>' || esc(i.instrument_code) || '</b> ' || esc(i.brand)
                    || ' &middot; since ' || d(i.borrow_date) || '</span>'
                    || '<button type="button" class="t-Button" data-todo="open">Returned&hellip;</button>'
                    || '<div class="todo-panel" hidden>'
                    || '<label class="todo-label" for="todo-c' || r.loan_id || v_n || '">Condition now</label>'
                    || '<select class="todo-select todo-cond" id="todo-c' || r.loan_id || v_n || '">'
                    || '<option value="">As before</option><option>Good</option><option>Fair</option><option>Damaged</option></select>'
                    || '<label class="todo-label" for="todo-n' || r.loan_id || v_n || '">Note (optional). Students can see it, so leave names out.</label>'
                    || '<input type="text" class="todo-input" id="todo-n' || r.loan_id || v_n || '" maxlength="150" '
                    || 'placeholder="e.g. one string missing">'
                    || '<div class="todo-panel-acts"><button type="button" class="t-Button t-Button--hot" data-todo="return" data-loan="'
                    || r.loan_id || '" data-code="' || esc(i.instrument_code) || '">Record return</button>'
                    || '<button type="button" class="t-Button t-Button--noUI" data-todo="close">Cancel</button></div></div></li>');
            END LOOP;
            add('</ul></article>');
        END LOOP;
        add('</section></div>');

        -- the buttons: one listener for the whole page, added once
        add(q'~<script>
(function () {
  if (window.stsoTodo) { return; }
  window.stsoTodo = true;
  var KEY = 'stso-todo-teacher';
  function teacher() {
    var s = document.getElementById('todo-teacher');
    return s ? s.value : '';
  }
  function remember() {
    var s = document.getElementById('todo-teacher');
    if (s) {
      if (!s.value && localStorage.getItem(KEY)) { s.value = localStorage.getItem(KEY); }
      s.onchange = function () { localStorage.setItem(KEY, s.value); };
    }
  }
  function refresh() {
    var r = apex.region('todo');
    if (r && r.refresh) { r.refresh(); } else { location.reload(); }
  }
  function send(btn, job, extra) {
    if (document.getElementById('todo-teacher') && !teacher() && job !== 'paid' && job !== 'handover' && job !== 'uncollected') {
      apex.message.showErrors([{ type: 'error', location: 'page', message: 'Choose which teacher you are, at the top of the list, first.', unsafe: false }]);
      return;
    }
    btn.disabled = true;
    apex.message.clearErrors();
    apex.server.process('TODO_ACTION', {
      x01: job, x02: btn.dataset.loan, x03: btn.dataset.code || '',
      x04: (extra && extra.text) || '', x05: teacher(), x06: (extra && extra.cond) || ''
    }, { dataType: 'json' }).done(function (res) {
      if (res.ok) {
        apex.message.showPageSuccess(res.message);
      } else {
        apex.message.showErrors([{ type: 'error', location: 'page', message: res.message, unsafe: false }]);
      }
      refresh();
    }).fail(function () {
      btn.disabled = false;
      apex.message.showErrors([{ type: 'error', location: 'page', message: 'Could not reach the database. Check the connection and try again.', unsafe: false }]);
    });
  }
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-todo]');
    if (!btn || !btn.closest('.todo')) { return; }
    var job = btn.dataset.todo, box = btn.closest('li, .todo-card'), panel = box && box.querySelector('.todo-panel');
    if (job === 'open') {
      btn.closest('.todo').querySelectorAll('.todo-panel').forEach(function (p) { p.hidden = true; });
      panel.hidden = false;
      (panel.querySelector('select, input') || panel).focus();
      return;
    }
    if (job === 'close') { btn.closest('.todo-panel').hidden = true; return; }
    if (job === 'reject') {
      send(btn, job, { text: btn.closest('.todo-panel').querySelector('input').value });
      return;
    }
    if (job === 'uncollected') { send(btn, job); return; }
    if (job === 'return') {
      var p = btn.closest('.todo-panel');
      send(btn, job, { cond: p.querySelector('select').value, text: p.querySelector('input').value });
      return;
    }
    var ask = { approve: 'Approve ', handover: 'Hand over ', paid: 'Record payment of ' }[job] + btn.dataset.what + '?';
    apex.message.confirm(ask, function (yes) { if (yes) { send(btn, job); } });
  });
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', remember); } else { remember(); }
  if (window.apex && apex.jQuery) { apex.jQuery('#todo').on('apexafterrefresh', remember); }
})();
</script>~');
        RETURN v_out;
    END render;

    -- The totals above the list, for the job todo_summary. The same numbers as the old public
    -- route api/summary, which 24_close_old_routes.sql closes.
    PROCEDURE write_summary IS
        v_today    DATE := TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24);
        v_instr    NUMBER;
        v_avail    NUMBER;
        v_on_loan  NUMBER;
        v_overdue  NUMBER;
        v_pending  NUMBER;
        v_worth    NUMBER;
        v_fees     NUMBER;
    BEGIN
        SELECT (SELECT COUNT(*) FROM instrument WHERE condition_grade <> 'Written Off'),
               (SELECT NVL(SUM(available), 0) FROM v_stock_dashboard),
               (SELECT COUNT(*) FROM v_open_items),
               (SELECT COUNT(*) FROM v_open_items WHERE borrow_date IS NOT NULL AND due_date < v_today),
               (SELECT COUNT(*) FROM loan WHERE status = 'Pending'),
               (SELECT NVL(SUM(price_rm), 0) FROM instrument WHERE condition_grade <> 'Written Off'),
               (SELECT NVL(SUM(r.fee_rm), 0) FROM payment p JOIN rental_rate r ON r.rate_code = p.rate_code)
          INTO v_instr, v_avail, v_on_loan, v_overdue, v_pending, v_worth, v_fees
          FROM dual;
        apex_json.open_object;
        apex_json.write('ok', TRUE);
        apex_json.write('instruments', v_instr);
        apex_json.write('available', v_avail);
        apex_json.write('on_loan', v_on_loan);
        apex_json.write('overdue', v_overdue);
        apex_json.write('pending_requests', v_pending);
        apex_json.write('asset_value_rm', v_worth);
        apex_json.write('fees_collected_rm', v_fees);
        apex_json.close_object;
    END write_summary;

    -- ------------------------------------------------------------------
    -- ajax
    -- ------------------------------------------------------------------
    PROCEDURE run_job IS
        v_job      VARCHAR2(80)  := SUBSTR(apex_application.g_x01, 1, 20);
        v_state    VARCHAR2(10);
        v_loan     NUMBER;
        v_code     VARCHAR2(80)  := SUBSTR(apex_application.g_x03, 1, 20);
        v_text     VARCHAR2(600) := TRIM(SUBSTR(REGEXP_REPLACE(apex_application.g_x04, '[[:cntrl:][:space:]]+', ' '), 1, 150));
        v_teacher  NUMBER;
        v_cond     VARCHAR2(48)  := SUBSTR(apex_application.g_x06, 1, 12);
        v_msg      VARCHAR2(400);
        v_free     VARCHAR2(80);
        v_closed   PLS_INTEGER;
        v_other    VARCHAR2(60);
    BEGIN
        -- 22_teacher_sign_in.sql, when it is installed: no job without the second sign-in
        -- step, and every job that changes something is written in the activity log first.
        IF has('STSO_GUARD') THEN
            IF v_job LIKE 'guard\_%' ESCAPE '\' THEN
                EXECUTE IMMEDIATE 'BEGIN stso_guard.teacher_ajax; END;';
                RETURN;
            END IF;
            EXECUTE IMMEDIATE 'BEGIN stso_guard.before_job(:j, :s); END;' USING IN v_job, OUT v_state;
            IF NVL(v_state, '-') <> 'in' THEN
                apex_json.open_object;
                apex_json.write('ok', FALSE);
                apex_json.write('guard', NVL(v_state, 'start'));
                apex_json.write('message', 'Type your sign-in code first.');
                apex_json.close_object;
                RETURN;
            END IF;
        END IF;

        v_loan := TO_NUMBER(apex_application.g_x02 DEFAULT NULL ON CONVERSION ERROR);
        v_teacher := current_teacher;
        IF v_teacher IS NULL THEN
            v_teacher := TO_NUMBER(apex_application.g_x05 DEFAULT NULL ON CONVERSION ERROR);
        END IF;

        -- Jobs of the optional migrations (12, 13, 15, 16, 18, 20, 26 and 28), which are installed after
        -- this package. Each one answers for itself. When its package is not there the
        -- job falls through to "Unknown job.", which the page shows as "not installed".
        v_other := CASE
                       WHEN v_job LIKE 'proof\_%' ESCAPE '\' THEN 'STSO_RECEIPTS.AJAX'
                       WHEN v_job LIKE 'login\_%' ESCAPE '\' THEN 'STSO_AUTH.TEACHER_AJAX'
                       WHEN v_job LIKE 'sign\_%'  ESCAPE '\' THEN 'STSO_SIGN.TEACHER_AJAX'
                       WHEN v_job LIKE 'store\_%' ESCAPE '\' THEN 'STSO_STORE.TEACHER_AJAX'
                       WHEN v_job LIKE 'club\_%'  ESCAPE '\' THEN 'STSO_CLUBS.TEACHER_AJAX'
                       WHEN v_job LIKE 'asset\_%' ESCAPE '\' THEN 'STSO_ASSETS.TEACHER_AJAX'
                       WHEN v_job LIKE 'mail\_%'  ESCAPE '\' THEN 'STSO_MAIL.TEACHER_AJAX'
                       WHEN v_job LIKE 'list\_%'  ESCAPE '\' THEN 'STSO_LISTS.TEACHER_AJAX'
                   END;
        IF v_other IS NOT NULL THEN
            SELECT COUNT(*) INTO v_closed FROM user_objects
             WHERE object_type = 'PACKAGE BODY'
               AND object_name = SUBSTR(v_other, 1, INSTR(v_other, '.') - 1);
            IF v_closed > 0 THEN
                EXECUTE IMMEDIATE 'BEGIN ' || v_other || '; END;';
                RETURN;
            END IF;
        END IF;
        IF v_job = 'todo_summary' THEN
            write_summary;
            RETURN;
        END IF;
        CASE v_job
            WHEN 'approve' THEN
                approve(v_loan, v_teacher);
                v_msg := 'Request ' || v_loan || ' approved. Its instruments are now under Instruments to hand over.';
            WHEN 'reject' THEN
                reject(v_loan, v_teacher, v_text);
                v_msg := 'Request ' || v_loan || ' rejected.';
            WHEN 'handover' THEN
                hand_over(v_loan, v_code);
                v_msg := v_code || ' handed over.';
            WHEN 'uncollected' THEN
                not_collected(v_loan, v_free);
                SELECT COUNT(*) INTO v_closed FROM loan WHERE loan_id = v_loan AND status = 'Closed';
                v_msg := v_free || CASE WHEN INSTR(v_free, ' and ') > 0 THEN ' are' ELSE ' is' END || ' no longer reserved. '
                      || CASE WHEN v_closed > 0 THEN 'Request ' || v_loan || ' is closed.' ELSE 'The rest of request ' || v_loan || ' stays on loan.' END;
            WHEN 'paid' THEN
                hold_loan(v_loan);
                mark_paid(v_loan);
                v_msg := 'Fee for request ' || v_loan || ' recorded as paid.';
            WHEN 'return' THEN
                mark_returned(v_loan, v_code, v_teacher, v_cond, v_text);
                SELECT COUNT(*) INTO v_closed FROM loan WHERE loan_id = v_loan AND status = 'Closed';
                v_msg := v_code || ' returned.'
                      || CASE WHEN v_closed > 0 THEN ' Everything on request ' || v_loan || ' is back, so the loan is closed.' END;
            ELSE
                RAISE_APPLICATION_ERROR(-20100, 'Unknown job.');
        END CASE;
        COMMIT;

        apex_json.open_object;
        apex_json.write('ok', TRUE);
        apex_json.write('message', v_msg);
        apex_json.close_object;
    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK;
            v_msg := friendly(SQLCODE, SQLERRM);
            apex_json.open_object;
            apex_json.write('ok', FALSE);
            apex_json.write('message', v_msg);
            apex_json.close_object;
    END run_job;

    PROCEDURE ajax IS
    BEGIN
        run_job;
        mail_work;   -- the job is saved and answered: now the emails about it
    END ajax;

END stso_todo;^');
    run(82, 'PACKAGE BODY', 'STSO_TODO');

    part('12_payment_proofs.sql', 'DuitNow receipts');
    add(q'~DECLARE
    v_exists PLS_INTEGER;
BEGIN
    SELECT COUNT(*) INTO v_exists FROM user_tables WHERE table_name = 'PAYMENT_PROOF';
    IF v_exists = 0 THEN
        EXECUTE IMMEDIATE q'[
            CREATE TABLE payment_proof (
                proof_id       NUMBER(8)      GENERATED BY DEFAULT ON NULL AS IDENTITY,
                loan_id        NUMBER(8)      NOT NULL,
                member_id      NUMBER(6)      NOT NULL,
                amount_rm      NUMBER(6,2)    NOT NULL,
                reference_note VARCHAR2(120 CHAR),
                receipt_data   CLOB,
                status         VARCHAR2(12)   DEFAULT 'Submitted' NOT NULL,
                submitted_at   DATE           DEFAULT TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24) NOT NULL,
                revision       NUMBER DEFAULT 1 NOT NULL,
                reviewed_user  VARCHAR2(255 CHAR),
                verified_by    NUMBER(4),
                verified_at    DATE,
                reject_reason  VARCHAR2(200 CHAR),
                CONSTRAINT pk_payment_proof      PRIMARY KEY (proof_id),
                CONSTRAINT uq_payment_proof_loan UNIQUE (loan_id),
                CONSTRAINT ck_proof_amount       CHECK (amount_rm > 0),
                CONSTRAINT ck_proof_status       CHECK (status IN ('Submitted', 'Verified', 'Rejected')),
                CONSTRAINT fk_proof_loan         FOREIGN KEY (loan_id)     REFERENCES loan (loan_id),
                CONSTRAINT fk_proof_member       FOREIGN KEY (member_id)   REFERENCES member (member_id),
                CONSTRAINT fk_proof_teacher      FOREIGN KEY (verified_by) REFERENCES teacher (teacher_id)
            )
        ]';
    ELSE
        SELECT COUNT(*) INTO v_exists FROM user_tab_columns
         WHERE table_name = 'PAYMENT_PROOF' AND column_name = 'REVISION';
        IF v_exists = 0 THEN
            EXECUTE IMMEDIATE 'ALTER TABLE payment_proof ADD revision NUMBER DEFAULT 1 NOT NULL';
        END IF;
        SELECT COUNT(*) INTO v_exists FROM user_tab_columns
         WHERE table_name = 'PAYMENT_PROOF' AND column_name = 'REVIEWED_USER';
        IF v_exists = 0 THEN
            EXECUTE IMMEDIATE 'ALTER TABLE payment_proof ADD reviewed_user VARCHAR2(255 CHAR)';
        END IF;
    END IF;
END;~');
    run(16);
    add(q'~CREATE OR REPLACE PACKAGE stso_receipts AS
    PROCEDURE submit_receipt(p_member NUMBER, p_loan NUMBER, p_amount NUMBER,
                             p_reference VARCHAR2, p_data VARCHAR2);
    PROCEDURE ajax;
END stso_receipts;~');
    run(61, 'PACKAGE', 'STSO_RECEIPTS');
    add(q'~CREATE OR REPLACE PACKAGE BODY stso_receipts AS
    PROCEDURE check_fee(p_loan NUMBER, p_member NUMBER, p_amount NUMBER) IS
        v_row loan%ROWTYPE;
        v_fee rental_rate.fee_rm%TYPE;
        v_count NUMBER;
    BEGIN
        SELECT * INTO v_row FROM loan WHERE loan_id = p_loan AND member_id = p_member FOR UPDATE;
        SELECT COUNT(*) INTO v_count FROM payment WHERE loan_id = p_loan;
        SELECT fee_rm INTO v_fee FROM rental_rate
         WHERE FLOOR(MONTHS_BETWEEN(v_row.due_date, v_row.decision_date)) BETWEEN min_months AND max_months
         FOR UPDATE;
        IF v_row.status NOT IN ('Approved','Closed') OR v_count <> 0
           OR p_amount IS NULL OR v_fee <> p_amount THEN
            raise_application_error(-20201, 'Check the request and fee.');
        END IF;
    END;

    PROCEDURE submit_receipt(p_member NUMBER, p_loan NUMBER, p_amount NUMBER,
                             p_reference VARCHAR2, p_data VARCHAR2) IS
        v_bytes RAW(32767);
        v_now DATE := CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24;
    BEGIN
        IF p_data IS NULL OR LENGTHB(p_data) NOT BETWEEN 100 AND 28000
           OR SUBSTR(p_data,1,23) <> 'data:image/jpeg;base64,'
           OR MOD(LENGTH(p_data)-23,4) <> 0
           OR REGEXP_LIKE(SUBSTR(p_data,24),'[^A-Za-z0-9+/=]') THEN
            raise_application_error(-20202, 'Invalid receipt.');
        END IF;
        v_bytes := utl_encode.base64_decode(utl_raw.cast_to_raw(SUBSTR(p_data,24)));
        IF v_bytes IS NULL OR RAWTOHEX(utl_raw.substr(v_bytes,1,3)) <> 'FFD8FF'
           OR RAWTOHEX(utl_raw.substr(v_bytes,-2,2)) <> 'FFD9' THEN
            raise_application_error(-20202, 'Invalid receipt.');
        END IF;
        check_fee(p_loan,p_member,p_amount);
        UPDATE payment_proof
           SET amount_rm = p_amount, reference_note = stso_secure.plain_text(p_reference, 120), receipt_data = p_data,
               status = 'Submitted', submitted_at = v_now, revision = revision + 1,
               verified_by = NULL, reviewed_user = NULL, verified_at = NULL, reject_reason = NULL
         WHERE loan_id = p_loan AND member_id = p_member AND status = 'Rejected';
        IF SQL%ROWCOUNT = 0 THEN
            -- Unique loan_id also prevents replacing an outstanding submission.
            INSERT INTO payment_proof(loan_id,member_id,amount_rm,reference_note,receipt_data,submitted_at)
            SELECT loan_id,member_id,p_amount,stso_secure.plain_text(p_reference, 120),p_data,v_now
              FROM loan WHERE loan_id = p_loan AND status = 'Approved';
            IF SQL%ROWCOUNT = 0 THEN
                raise_application_error(-20203,'Only an active request can start a payment.');
            END IF;
        END IF;
    END;

    PROCEDURE ajax IS
        v_user VARCHAR2(255) := SYS_CONTEXT('APEX$SESSION','APP_USER');
        v_job VARCHAR2(30) := apex_application.g_x01;
        v_items SYS_REFCURSOR;
        v_proof payment_proof%ROWTYPE;
        v_reason payment_proof.reject_reason%TYPE;
        v_teacher NUMBER;
        v_message VARCHAR2(400);
    BEGIN
        IF NVL(apex_application.g_flow_id,0) <> 166554 OR NVL(apex_application.g_flow_step_id,0) <> 1
           OR v_user IS NULL OR NOT apex_authentication.is_authenticated THEN
            raise_application_error(-20204,'Teachers app sign-in required.');
        END IF;

        IF v_job = 'proof_list' THEN
            OPEN v_items FOR
                SELECT p.proof_id AS "proof_id", p.loan_id AS "loan_id", p.revision AS "revision",
                       p.amount_rm AS "amount_rm", p.reference_note AS "reference_note", p.status AS "status",
                       TO_CHAR(p.verified_at, 'YYYY-MM-DD HH24:MI') AS "verified_at"
                  FROM payment_proof p
                 WHERE p.status = 'Verified'
                    OR (p.status IN ('Submitted','Rejected') AND NOT EXISTS
                        (SELECT 1 FROM payment f WHERE f.loan_id = p.loan_id))
                 ORDER BY p.proof_id DESC;
            apex_json.open_object;
            apex_json.write('items',v_items);
        ELSIF v_job IN ('proof_image','proof_verify','proof_reject') THEN
            BEGIN
                SELECT * INTO v_proof FROM payment_proof
                 WHERE loan_id = TO_NUMBER(apex_application.g_x02 DEFAULT NULL ON CONVERSION ERROR)
                   AND proof_id = TO_NUMBER(apex_application.g_x03 DEFAULT NULL ON CONVERSION ERROR)
                   AND revision = TO_NUMBER(apex_application.g_x04 DEFAULT NULL ON CONVERSION ERROR)
                   AND ((v_job = 'proof_image' AND status IN ('Submitted','Verified'))
                        OR (v_job <> 'proof_image' AND status = 'Submitted'));
            EXCEPTION
                WHEN NO_DATA_FOUND THEN
                    raise_application_error(-20206,'Receipt changed.');
            END;
            IF v_job = 'proof_image' THEN
                apex_json.open_object;
                apex_json.write('image',v_proof.receipt_data);
            ELSE
                check_fee(v_proof.loan_id,v_proof.member_id,v_proof.amount_rm);
                IF v_job = 'proof_verify' THEN
                    stso_todo.mark_paid(v_proof.loan_id);
                ELSE
                    v_reason := TRIM(apex_application.g_x06);
                    IF v_reason IS NULL THEN
                        raise_application_error(-20205,'Give a reason.');
                    END IF;
                END IF;
                v_teacher := stso_todo.current_teacher;
                IF v_teacher IS NULL THEN   -- an account that is not on the Teachers list says who it is
                    SELECT MAX(teacher_id) INTO v_teacher FROM teacher
                     WHERE teacher_id = TO_NUMBER(apex_application.g_x05 DEFAULT NULL ON CONVERSION ERROR);
                END IF;
                UPDATE payment_proof
                   SET status = CASE WHEN v_job = 'proof_verify' THEN 'Verified' ELSE 'Rejected' END,
                       verified_by = v_teacher, reviewed_user = v_user, reject_reason = v_reason,
                       verified_at = CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24,
                       -- A verified receipt is kept as the record of the payment (the
                       -- teachers' archive shows it). A rejected one is dropped: the
                       -- student sends a new picture and nobody needs the old one.
                       receipt_data = CASE WHEN v_job = 'proof_verify' THEN receipt_data END
                 WHERE proof_id = v_proof.proof_id AND revision = v_proof.revision AND status = 'Submitted';
                IF SQL%ROWCOUNT <> 1 THEN
                    raise_application_error(-20206,'Receipt changed.');
                END IF;
                COMMIT;
                apex_json.open_object;
            END IF;
        ELSE
            raise_application_error(-20207,'Unknown operation.');
        END IF;
        apex_json.write('ok',TRUE);
        apex_json.close_object;
    EXCEPTION WHEN OTHERS THEN
        ROLLBACK;
        v_message := stso_todo.friendly(SQLCODE,SQLERRM);
        apex_json.open_object;
        apex_json.write('ok',FALSE);
        apex_json.write('message',v_message);
        apex_json.close_object;
    END;
END stso_receipts;~');
    run(67, 'PACKAGE BODY', 'STSO_RECEIPTS');
    add(q'~DECLARE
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

    -- One route. What 24_close_old_routes.sql closed stays closed (the same as in 09).
    PROCEDURE post(p_route IN VARCHAR2, p_source IN CLOB) IS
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
                p_method         => 'POST',
                p_source_type    => ORDS.source_type_plsql,
                p_source         => p_source);
        END IF;
    END post;
BEGIN
    -- Update status handler to also include DuitNow receipt proof status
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
                     WHERE p.loan_id = r.loan_id) AS "fee_paid_rm",
                   (SELECT fee_rm FROM rental_rate WHERE FLOOR(MONTHS_BETWEEN(l.due_date,l.decision_date))
                     BETWEEN min_months AND max_months) AS "fee_due_rm",
                   (SELECT pp.status FROM payment_proof pp WHERE pp.loan_id = r.loan_id) AS "proof_status",
                   (SELECT pp.reject_reason FROM payment_proof pp WHERE pp.loan_id = r.loan_id) AS "proof_reject_reason"
              FROM v_loan_register r
              JOIN loan l ON l.loan_id = r.loan_id
             WHERE l.member_id = v_member
             ORDER BY r.request_date DESC, r.loan_id DESC, r.instrument_code;
        APEX_JSON.WRITE('items', v_items);
    END IF;
    APEX_JSON.CLOSE_OBJECT;
END;]');

    -- Student submits a DuitNow QR receipt screenshot for an unpaid approved loan
    post('payment-proof', q'[
DECLARE
    v_ok BOOLEAN := FALSE;
BEGIN
    BEGIN
        stso_receipts.submit_receipt(stso_portal.find_member(:full_name,:class_name,:ic4),
            TO_NUMBER(:loan_id), TO_NUMBER(:amount_rm), :reference_note, :receipt_data);
        COMMIT;
        v_ok := TRUE;
    EXCEPTION WHEN OTHERS THEN
        ROLLBACK;
    END;
    :status_code := CASE WHEN v_ok THEN 200 ELSE 400 END;
    OWA_UTIL.MIME_HEADER('application/json', TRUE);
    apex_json.open_object;
    apex_json.write('ok',v_ok);
    apex_json.write('message',CASE WHEN v_ok THEN 'Receipt sent for review.'
        ELSE 'Could not accept this receipt. Refresh My Request and check the amount and image.' END);
    apex_json.close_object;
END;]');
    COMMIT;
END;~');
    run(204);

    part('13_student_login.sql', 'student logins');
    add(q'^DECLARE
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
END;^');
    run(40);
    add(q'~CREATE OR REPLACE PACKAGE stso_auth AS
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
END stso_auth;~');
    run(128, 'PACKAGE', 'STSO_AUTH');
    add(q'~CREATE OR REPLACE PACKAGE BODY stso_auth AS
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
~');
    add(q'~            RAISE_APPLICATION_ERROR(-20304, v_name || ' already has a login. Use Reset password instead.');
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
~');
    add(q'~    -- =================================================================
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
END stso_auth;~');
    run(243, 'PACKAGE BODY', 'STSO_AUTH');
    add(q'~BEGIN
    DBMS_OUTPUT.PUT_LINE(stso_auth.tune);
    COMMIT;
END;~');
    run(1751);
    add(q'~DECLARE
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
END;~');
    run(1762);

    part('15_loan_signature.sql', 'signatures');
    add(q'^DECLARE
    v_n PLS_INTEGER;

    PROCEDURE create_if_missing (p_table IN VARCHAR2, p_sql IN VARCHAR2) IS
    BEGIN
        SELECT COUNT(*) INTO v_n FROM user_tables WHERE table_name = p_table;
        IF v_n = 0 THEN
            EXECUTE IMMEDIATE p_sql;
        END IF;
    END create_if_missing;

    -- for a database where a first draft of this script has run
    PROCEDURE add_if_missing (p_table IN VARCHAR2, p_column IN VARCHAR2, p_type IN VARCHAR2) IS
    BEGIN
        SELECT COUNT(*) INTO v_n FROM user_tab_columns WHERE table_name = p_table AND column_name = p_column;
        IF v_n = 0 THEN
            EXECUTE IMMEDIATE 'ALTER TABLE ' || p_table || ' ADD (' || p_column || ' ' || p_type || ')';
        END IF;
    END add_if_missing;
BEGIN
    -- The first line is the introduction, every other line one clause, "Heading: text".
    create_if_missing('LOAN_TERMS', q'~
CREATE TABLE loan_terms (
    terms_version  VARCHAR2(12)    NOT NULL,
    text_en        VARCHAR2(4000)  NOT NULL,
    text_ms        VARCHAR2(4000)  NOT NULL,
    CONSTRAINT pk_loan_terms PRIMARY KEY (terms_version)
)~');

    -- due_date and fee_rm are what the slip said when it was signed.
    -- signature_path is the drawing, "M12 80L14 78...", in a box of 600 by 240.
    -- adult is 'Y' when the student said they are 18 or older, so nobody signs with them.
    create_if_missing('LOAN_AGREEMENT', q'~
CREATE TABLE loan_agreement (
    loan_id         NUMBER(8)       NOT NULL,
    terms_version   VARCHAR2(12)    NOT NULL,
    signed_name     VARCHAR2(80)    NOT NULL,
    signed_at       DATE            NOT NULL,
    signed_how      VARCHAR2(5)     NOT NULL,
    signature_path  VARCHAR2(4000),
    due_date        DATE            NOT NULL,
    fee_rm          NUMBER(6,2)     NOT NULL,
    adult           CHAR(1)         DEFAULT 'N' NOT NULL,
    CONSTRAINT pk_loan_agreement  PRIMARY KEY (loan_id),
    CONSTRAINT ck_agreement_adult CHECK (adult IN ('Y', 'N')),
    CONSTRAINT ck_agreement_how   CHECK (signed_how IN ('Drawn', 'Typed')),
    CONSTRAINT ck_agreement_path  CHECK ((signed_how = 'Typed' AND signature_path IS NULL)
                                      OR (signed_how = 'Drawn' AND signature_path IS NOT NULL)),
    CONSTRAINT fk_agreement_loan  FOREIGN KEY (loan_id) REFERENCES loan (loan_id) ON DELETE CASCADE,
    CONSTRAINT fk_agreement_terms FOREIGN KEY (terms_version) REFERENCES loan_terms (terms_version)
)~');

    create_if_missing('LOAN_AGREEMENT_ITEM', q'~
CREATE TABLE loan_agreement_item (
    loan_id          NUMBER(8)     NOT NULL,
    instrument_code  VARCHAR2(20)  NOT NULL,
    price_rm         NUMBER(9,2)   NOT NULL,
    condition_grade  VARCHAR2(12),
    CONSTRAINT pk_agreement_item      PRIMARY KEY (loan_id, instrument_code),
    CONSTRAINT fk_agreement_item_loan FOREIGN KEY (loan_id) REFERENCES loan_agreement (loan_id) ON DELETE CASCADE,
    CONSTRAINT fk_agreement_item_inst FOREIGN KEY (instrument_code) REFERENCES instrument (instrument_code)
)~');

    create_if_missing('LOAN_AGREEMENT_PARENT', q'~
CREATE TABLE loan_agreement_parent (
    loan_id         NUMBER(8)          NOT NULL,
    full_name       VARCHAR2(80 CHAR)  NOT NULL,
    relation        VARCHAR2(8)        NOT NULL,
    signed_at       DATE               NOT NULL,
    signed_how      VARCHAR2(5)        NOT NULL,
    signature_path  VARCHAR2(4000),
    CONSTRAINT pk_agreement_parent      PRIMARY KEY (loan_id),
    CONSTRAINT ck_parent_relation       CHECK (relation IN ('Mother', 'Father', 'Guardian')),
    CONSTRAINT ck_parent_how            CHECK (signed_how IN ('Drawn', 'Typed')),
    CONSTRAINT ck_parent_path           CHECK ((signed_how = 'Typed' AND signature_path IS NULL)
                                            OR (signed_how = 'Drawn' AND signature_path IS NOT NULL)),
    CONSTRAINT fk_agreement_parent_loan FOREIGN KEY (loan_id) REFERENCES loan_agreement (loan_id) ON DELETE CASCADE
)~');

    -- A child of LOAN: a teacher also approves requests that were not signed on the website.
    create_if_missing('LOAN_AGREEMENT_TEACHER', q'~
CREATE TABLE loan_agreement_teacher (
    loan_id         NUMBER(8)     NOT NULL,
    teacher_id      NUMBER(4)     NOT NULL,
    full_name       VARCHAR2(80)  NOT NULL,
    signed_at       DATE          NOT NULL,
    signed_how      VARCHAR2(5)   NOT NULL,
    signature_path  VARCHAR2(4000),
    CONSTRAINT pk_agreement_teacher      PRIMARY KEY (loan_id),
    CONSTRAINT ck_teacher_how            CHECK (signed_how IN ('Drawn', 'Typed')),
    CONSTRAINT ck_teacher_path           CHECK ((signed_how = 'Typed' AND signature_path IS NULL)
                                             OR (signed_how = 'Drawn' AND signature_path IS NOT NULL)),
    CONSTRAINT fk_agreement_teacher_loan FOREIGN KEY (loan_id) REFERENCES loan (loan_id) ON DELETE CASCADE,
    CONSTRAINT fk_agreement_teacher_who  FOREIGN KEY (teacher_id) REFERENCES teacher (teacher_id)
)~');

    add_if_missing('LOAN_AGREEMENT_ITEM', 'CONDITION_GRADE', 'VARCHAR2(12)');
    add_if_missing('LOAN_AGREEMENT', 'ADULT', q'~CHAR(1) DEFAULT 'N' NOT NULL CONSTRAINT ck_agreement_adult CHECK (adult IN ('Y', 'N'))~');
END;^');
    run(49);
    add(q'~INSERT INTO loan_terms (terms_version, text_en, text_ms)
SELECT '2027-4',
       'This agreement is between the Symphony Orchestra Club of SMJK Sam Tet, Ipoh (STSO) and the student named on this slip (the borrower). It covers every instrument on this slip, with its case, bow and other parts. It starts when a teacher approves the request and signs for STSO.' || CHR(10) ||
       'Ownership: The instruments belong to STSO at all times. The borrower may not sell, pawn, lend or give them to anyone else.' || CHR(10) ||
       'Use: The borrower has special permission to take the instruments home to practise. They may be used only for that and for STSO rehearsals, lessons and performances.' || CHR(10) ||
       'Care: The borrower must look after the instruments as carefully as their own, keep them in their cases when nobody is playing them, and never leave them unattended in a public place or in a vehicle.' || CHR(10) ||
       'Reporting and repairs: The borrower must tell an STSO teacher at once about any damage, loss or theft. A theft must also be reported to the police. Only STSO may arrange repairs or changes to an instrument.' || CHR(10) ||
       'Loss and damage: The borrower is fully responsible for the instruments from the day they are collected until STSO has received them back, whatever the cause of the loss or damage. The borrower MUST pay the cost of repair or, if an instrument is lost, stolen or cannot be repaired, compensation based on the price on this slip. The amount is never more than that price for each instrument. Normal wear from playing is not damage.' || CHR(10) ||
       'Rental fee: The borrower must pay the rental fee on this slip once, after the request is approved. It is not a deposit and does not cover loss or damage.' || CHR(10) ||
       'Return: The borrower must return every instrument on or before the return date on this slip without being asked, in good condition and with no parts missing. The loan ends only when a teacher has checked the instrument and recorded its return.' || CHR(10) ||
       'Early return: STSO may take back the loan at any time, for example for a stock check, a performance or a repair. The borrower must then return the instruments by the date STSO gives.' || CHR(10) ||
       'Late return and breach: If the borrower returns an instrument late or breaks this agreement, STSO may end the loan at once and refuse new requests. The borrower stays responsible for the instruments until they are returned.' || CHR(10) ||
       'Personal data: STSO uses the names, signatures and payment receipt on this slip and the borrower''s class only to manage this loan and to keep a record of it. The signed slip is kept permanently as a record of STSO, also after the loan is over. Anyone named on this slip may ask a teacher to see or correct their data. The parent or guardian agrees to this for a borrower under 18.' || CHR(10) ||
       'Electronic signature: Whoever signs on the STSO website or in the STSO teachers'' app agrees to sign electronically. A signature drawn or typed there counts the same as one on paper.' || CHR(10) ||
       'Parent or guardian: If the borrower is under 18, a parent or guardian must also sign before the instruments are collected. By signing, they accept this agreement and promise, as a debt of their own, to pay STSO for any loss, damage or fee under it.' || CHR(10) ||
       'Law and language: The laws of Malaysia apply to this agreement. If the two languages differ, the Bahasa Malaysia text is followed.',
       'Perjanjian ini dibuat antara Kelab Orkestra Simfoni SMJK Sam Tet, Ipoh (STSO) dengan pelajar yang namanya tertera pada slip ini (peminjam). Perjanjian ini meliputi setiap instrumen pada slip ini berserta bekas, penggesek dan bahagian-bahagiannya yang lain. Perjanjian ini bermula apabila guru meluluskan permohonan dan menandatanganinya bagi pihak STSO.' || CHR(10) ||
       'Pemilikan: Instrumen kekal sebagai hak milik STSO pada setiap masa. Peminjam tidak boleh menjual, menggadai, meminjamkan atau memberikannya kepada orang lain.' || CHR(10) ||
       'Kegunaan: Peminjam diberi kebenaran khas untuk membawa pulang instrumen dengan tujuan menjalani latihan. Instrumen hanya boleh digunakan untuk latihan itu serta raptai, kelas dan persembahan STSO.' || CHR(10) ||
       'Penjagaan: Peminjam mesti menjaga instrumen seperti barang miliknya sendiri, menyimpannya di dalam bekas apabila tidak dimainkan, dan tidak meninggalkannya tanpa pengawasan di tempat awam atau di dalam kenderaan.' || CHR(10) ||
       'Laporan dan pembaikan: Peminjam mesti memberitahu guru STSO dengan segera tentang sebarang kerosakan, kehilangan atau kecurian. Kecurian mesti juga dilaporkan kepada polis. Hanya STSO boleh menguruskan pembaikan atau pengubahsuaian instrumen.' || CHR(10) ||
       'Kehilangan dan kerosakan: Peminjam bertanggungjawab sepenuhnya terhadap instrumen dari hari instrumen diambil sehingga STSO menerimanya semula, walau apa pun punca kehilangan atau kerosakan. Peminjam MESTI membayar kos pembaikan atau, jika instrumen hilang, dicuri atau tidak dapat dibaiki, ganti rugi berdasarkan harga yang dipaparkan pada slip ini. Jumlahnya tidak akan melebihi harga tersebut bagi setiap instrumen. Haus dan lusuh biasa akibat permainan tidak dikira sebagai kerosakan.' || CHR(10) ||
       'Bayaran sewa: Peminjam mesti membayar sewa yang dipaparkan pada slip ini sekali sahaja, selepas permohonan diluluskan. Bayaran ini bukan deposit dan tidak meliputi kehilangan atau kerosakan.' || CHR(10) ||
       'Pemulangan: Peminjam mesti memulangkan setiap instrumen pada atau sebelum tarikh pemulangan pada slip ini tanpa perlu diminta, dalam keadaan yang baik dan tanpa kehilangan mana-mana bahagian. Pinjaman tamat hanya selepas guru memeriksa instrumen dan merekodkan pemulangannya.' || CHR(10) ||
       'Penarikan balik: STSO berhak menarik balik peminjaman pada bila-bila masa, contohnya untuk penyemakan stok, persembahan atau pembaikan. Peminjam mesti memulangkan instrumen pada tarikh yang ditetapkan oleh STSO.' || CHR(10) ||
       'Kelewatan dan pelanggaran: Jika peminjam lewat memulangkan instrumen atau melanggar perjanjian ini, STSO boleh menamatkan pinjaman serta-merta dan menolak permohonan baharu. Peminjam kekal bertanggungjawab terhadap instrumen sehingga instrumen dipulangkan.' || CHR(10) ||
       'Data peribadi: STSO menggunakan nama, tandatangan dan resit bayaran pada slip ini serta kelas peminjam hanya untuk menguruskan pinjaman ini dan menyimpan rekodnya. Slip yang telah ditandatangani disimpan secara kekal sebagai rekod STSO, termasuk selepas pinjaman tamat. Sesiapa yang namanya tertera pada slip ini boleh meminta guru menunjukkan atau membetulkan datanya. Bagi peminjam di bawah 18 tahun, ibu bapa atau penjaga bersetuju bagi pihaknya.' || CHR(10) ||
       'Tandatangan elektronik: Sesiapa yang menandatangani di laman web STSO atau dalam aplikasi guru STSO bersetuju menandatangani secara elektronik. Tandatangan yang dilukis atau ditaip di situ sama kesannya dengan tandatangan di atas kertas.' || CHR(10) ||
       'Ibu bapa atau penjaga: Jika peminjam berumur di bawah 18 tahun, ibu bapa atau penjaga mesti turut menandatangani sebelum instrumen diambil. Dengan menandatanganinya, mereka menerima perjanjian ini dan berjanji, sebagai hutang mereka sendiri, untuk membayar STSO bagi sebarang kehilangan, kerosakan atau bayaran di bawahnya.' || CHR(10) ||
       'Undang-undang dan bahasa: Perjanjian ini tertakluk kepada undang-undang Malaysia. Jika terdapat perbezaan antara kedua-dua bahasa, teks Bahasa Malaysia diguna pakai.'
  FROM dual
 WHERE NOT EXISTS (SELECT 1 FROM loan_terms WHERE terms_version = '2027-4')~');
    run(154);
    add(q'~CREATE OR REPLACE TRIGGER trg_agreement_keep
BEFORE UPDATE OR DELETE ON loan_agreement
FOR EACH ROW
BEGIN
    IF UPDATING OR NOT stso_trg_ctx.g_deleting_loan_ids.EXISTS(:OLD.loan_id) THEN
        RAISE_APPLICATION_ERROR(-20403, 'A signed slip is a record. It cannot be changed or deleted.');
    END IF;
END trg_agreement_keep;~');
    run(193, 'TRIGGER', 'TRG_AGREEMENT_KEEP');
    add(q'~CREATE OR REPLACE TRIGGER trg_agreement_item_keep
BEFORE UPDATE OR DELETE ON loan_agreement_item
FOR EACH ROW
BEGIN
    IF UPDATING OR NOT stso_trg_ctx.g_deleting_loan_ids.EXISTS(:OLD.loan_id) THEN
        RAISE_APPLICATION_ERROR(-20403, 'A signed slip is a record. It cannot be changed or deleted.');
    END IF;
END trg_agreement_item_keep;~');
    run(203, 'TRIGGER', 'TRG_AGREEMENT_ITEM_KEEP');
    add(q'~CREATE OR REPLACE TRIGGER trg_agreement_parent_keep
BEFORE UPDATE OR DELETE ON loan_agreement_parent
FOR EACH ROW
BEGIN
    IF UPDATING OR NOT stso_trg_ctx.g_deleting_loan_ids.EXISTS(:OLD.loan_id) THEN
        RAISE_APPLICATION_ERROR(-20403, 'A signed slip is a record. It cannot be changed or deleted.');
    END IF;
END trg_agreement_parent_keep;~');
    run(213, 'TRIGGER', 'TRG_AGREEMENT_PARENT_KEEP');
    add(q'~CREATE OR REPLACE TRIGGER trg_agreement_teacher_keep
BEFORE UPDATE OR DELETE ON loan_agreement_teacher
FOR EACH ROW
BEGIN
    IF UPDATING OR NOT stso_trg_ctx.g_deleting_loan_ids.EXISTS(:OLD.loan_id) THEN
        RAISE_APPLICATION_ERROR(-20403, 'A signed slip is a record. It cannot be changed or deleted.');
    END IF;
END trg_agreement_teacher_keep;~');
    run(223, 'TRIGGER', 'TRG_AGREEMENT_TEACHER_KEEP');
    add(q'~CREATE OR REPLACE PACKAGE stso_sign AS
    -- the agreement students sign now (TERMS.version in web/js/agreement.js)
    c_terms  CONSTANT VARCHAR2(12) := '2027-4';

    -- 'Y' when the text is a drawing that could be a signature
    FUNCTION drawing_ok (p_signature IN VARCHAR2) RETURN VARCHAR2;

    -- The borrowing form with its signatures: all of it is kept, or nothing.
    -- p_parent: 'now' when a parent or guardian signs on the same screen (then the
    -- other p_parent_ values are needed), 'later' when one still has to sign, 'adult'
    -- when the student says they are 18 or older.
    -- Does not commit. o_error is a plain message, NULL when it worked.
    PROCEDURE sign_request (p_member_id        IN  NUMBER,
                            p_codes            IN  VARCHAR2,
                            p_due              IN  VARCHAR2,
                            p_remark           IN  VARCHAR2,
                            p_terms            IN  VARCHAR2,
                            p_agree            IN  VARCHAR2,
                            p_signature        IN  VARCHAR2,
                            p_typed_name       IN  VARCHAR2,
                            o_loan_id          OUT NUMBER,
                            o_due              OUT DATE,
                            o_error            OUT VARCHAR2,
                            p_parent           IN  VARCHAR2 DEFAULT 'later',
                            p_parent_name      IN  VARCHAR2 DEFAULT NULL,
                            p_parent_relation  IN  VARCHAR2 DEFAULT NULL,
                            p_parent_signature IN  VARCHAR2 DEFAULT NULL,
                            p_parent_agree     IN  VARCHAR2 DEFAULT NULL);

    -- A parent or guardian signs later, for a request that the student has signed.
    -- p_terms is the version the student signed. Does not commit.
    PROCEDURE sign_as_parent (p_loan_id   IN  NUMBER,
                              p_terms     IN  VARCHAR2,
                              p_name      IN  VARCHAR2,
                              p_relation  IN  VARCHAR2,
                              p_signature IN  VARCHAR2,
                              p_agree     IN  VARCHAR2,
                              o_error     OUT VARCHAR2);

    -- A teacher approves a request and signs for STSO, with a drawing or by typing their
    -- name: both are kept, or nothing. Stops with an error like stso_todo.approve (10),
    -- which it calls. Does not commit.
    PROCEDURE approve_signed (p_loan_id    IN NUMBER,
                              p_teacher_id IN NUMBER,
                              p_signature  IN VARCHAR2,
                              p_typed_name IN VARCHAR2);

    -- ORDS handlers, used like the api_* functions of stso_auth (13)
    FUNCTION api_request   (p_token IN VARCHAR2, p_codes IN VARCHAR2, p_due_month IN VARCHAR2,
                            p_remark IN VARCHAR2, p_terms IN VARCHAR2, p_agree IN VARCHAR2,
                            p_signature IN VARCHAR2, p_typed_name IN VARCHAR2,
                            p_parent IN VARCHAR2 DEFAULT NULL, p_parent_name IN VARCHAR2 DEFAULT NULL,
                            p_parent_relation IN VARCHAR2 DEFAULT NULL, p_parent_signature IN VARCHAR2 DEFAULT NULL,
                            p_parent_agree IN VARCHAR2 DEFAULT NULL) RETURN PLS_INTEGER;
    FUNCTION api_signature (p_token IN VARCHAR2, p_loan_id IN VARCHAR2) RETURN PLS_INTEGER;
    FUNCTION api_parent    (p_token IN VARCHAR2, p_loan_id IN VARCHAR2, p_terms IN VARCHAR2,
                            p_name IN VARCHAR2, p_relation IN VARCHAR2, p_signature IN VARCHAR2,
                            p_agree IN VARCHAR2) RETURN PLS_INTEGER;
    PROCEDURE write_result;

    -- Teachers: stso_todo.ajax passes every job starting with sign_ here.
    PROCEDURE teacher_ajax;
END stso_sign;~');
    run(233, 'PACKAGE', 'STSO_SIGN');
    add(q'~CREATE OR REPLACE PACKAGE BODY stso_sign AS
    c_signin    CONSTANT VARCHAR2(100) := 'Please sign in again.';
    c_must      CONSTANT VARCHAR2(100) := 'Choose your own password first.';
    c_broken    CONSTANT VARCHAR2(100) := 'Something went wrong on the server. Try again in a minute.';
    c_not_here  CONSTANT VARCHAR2(100) := 'You have no request with that number.';
    c_scribble  CONSTANT VARCHAR2(100) := 'That does not look like a signature. Clear it and sign again.';
    c_once      CONSTANT VARCHAR2(100) := 'A parent or guardian has already signed this request.';

    -- the answer that write_result sends
    g_kind    VARCHAR2(10);
    g_status  PLS_INTEGER;
    g_msg     VARCHAR2(400);
    g_loan    NUMBER;
    g_due     DATE;

    FUNCTION drawing_ok (p_signature IN VARCHAR2) RETURN VARCHAR2 IS
    BEGIN
        IF p_signature IS NULL OR LENGTHB(p_signature) > 4000 OR SUBSTR(p_signature, 1, 1) <> 'M' THEN
            RETURN 'N';
        END IF;
        -- nothing but "M12 80" and "L14 78", over and over
        IF REGEXP_REPLACE(p_signature, '[ML][0-9]{1,3} [0-9]{1,3}') IS NOT NULL THEN
            RETURN 'N';
        END IF;
        -- a dot or a slip of the finger is not a signature
        RETURN CASE WHEN REGEXP_COUNT(p_signature, 'L') >= 4 THEN 'Y' ELSE 'N' END;
    END drawing_ok;

    FUNCTION tidy_name (p_name IN VARCHAR2) RETURN VARCHAR2 IS
    BEGIN
        RETURN stso_secure.plain_text(p_name, 200);
    END tidy_name;

    -- Names are compared without caring about case or extra spaces.
    FUNCTION plain_name (p_name IN VARCHAR2) RETURN VARCHAR2 IS
    BEGIN
        RETURN UPPER(tidy_name(p_name));
    END plain_name;

    -- What is wrong with the part of the parent or guardian, or NULL.
    FUNCTION parent_problem (p_student IN VARCHAR2, p_name IN VARCHAR2, p_relation IN VARCHAR2,
                             p_signature IN VARCHAR2, p_agree IN VARCHAR2) RETURN VARCHAR2 IS
        v_name VARCHAR2(800) := tidy_name(p_name);
    BEGIN
        IF NVL(LENGTH(v_name), 0) NOT BETWEEN 2 AND 80 OR REGEXP_LIKE(v_name, '[0-9<>]') THEN
            RETURN 'Type the full name of the parent or guardian.';
        ELSIF plain_name(v_name) = plain_name(p_student) THEN
            RETURN 'Type the name of the parent or guardian here, not your own.';
        ELSIF NVL(p_relation, '-') NOT IN ('Mother', 'Father', 'Guardian') THEN
            RETURN 'Choose mother, father or guardian.';
        ELSIF p_signature IS NOT NULL AND drawing_ok(p_signature) <> 'Y' THEN
            RETURN c_scribble;
        ELSIF NVL(p_agree, '0') <> '1' THEN
            RETURN 'The parent or guardian has to tick their box too.';
        END IF;
        RETURN NULL;
    END parent_problem;

    -- No drawing means that they signed by typing their name.
    PROCEDURE keep_parent (p_loan_id IN NUMBER, p_name IN VARCHAR2, p_relation IN VARCHAR2, p_signature IN VARCHAR2) IS
        v_name  loan_agreement_parent.full_name%TYPE := tidy_name(p_name);
    BEGIN
        INSERT INTO loan_agreement_parent (loan_id, full_name, relation, signed_at, signed_how, signature_path)
        VALUES (p_loan_id, v_name, p_relation, stso_auth.now_myt,
                CASE WHEN p_signature IS NULL THEN 'Typed' ELSE 'Drawn' END, p_signature);
    END keep_parent;

    PROCEDURE sign_request (p_member_id        IN  NUMBER,
                            p_codes            IN  VARCHAR2,
                            p_due              IN  VARCHAR2,
                            p_remark           IN  VARCHAR2,
                            p_terms            IN  VARCHAR2,
                            p_agree            IN  VARCHAR2,
                            p_signature        IN  VARCHAR2,
                            p_typed_name       IN  VARCHAR2,
                            o_loan_id          OUT NUMBER,
                            o_due              OUT DATE,
                            o_error            OUT VARCHAR2,
                            p_parent           IN  VARCHAR2 DEFAULT 'later',
                            p_parent_name      IN  VARCHAR2 DEFAULT NULL,
                            p_parent_relation  IN  VARCHAR2 DEFAULT NULL,
                            p_parent_signature IN  VARCHAR2 DEFAULT NULL,
                            p_parent_agree     IN  VARCHAR2 DEFAULT NULL)
    IS
        v_name  member.full_name%TYPE;
        v_now   DATE := stso_auth.now_myt;
        v_fee   rental_rate.fee_rm%TYPE;
        v_path  loan_agreement.signature_path%TYPE;
        v_loan  loan.loan_id%TYPE;
        v_due   DATE;
    BEGIN
        SELECT MAX(full_name) INTO v_name FROM member WHERE member_id = p_member_id;
        IF v_name IS NULL THEN
            o_error := c_signin;
            RETURN;
        END IF;

        -- 1. The agreement and the signature. Without terms it is an old copy of the page.
        IF p_terms IS NULL OR p_terms <> c_terms THEN
            o_error := 'This page is out of date. Refresh it, then sign and send your request again.';
        ELSIF NVL(p_agree, '0') <> '1' THEN
            o_error := 'Tick the box to agree to the loan agreement first.';
        ELSIF p_signature IS NULL AND p_typed_name IS NULL THEN
            o_error := 'Sign in the box first.';
        ELSIF p_signature IS NOT NULL AND drawing_ok(p_signature) <> 'Y' THEN
            o_error := c_scribble;
        ELSIF p_signature IS NULL AND NVL(plain_name(p_typed_name), ' ') <> plain_name(v_name) THEN
            o_error := 'Type your full name exactly as it is on the slip.';
        ELSIF NVL(p_parent, 'later') NOT IN ('now', 'later', 'adult') THEN
            o_error := 'Choose if a parent or guardian signs now or later.';
        ELSIF p_parent = 'now' THEN
            o_error := parent_problem(v_name, p_parent_name, p_parent_relation, p_parent_signature, p_parent_agree);
        END IF;
        IF o_error IS NOT NULL THEN
            RETURN;
        END IF;
        v_path := p_signature;

        -- 2. The request itself, with the same rules as before.
        stso_auth.submit_request_for(p_member_id, p_codes, p_due, p_remark, v_loan, v_due, o_error);
        IF o_error IS NOT NULL THEN
            RETURN;
        END IF;

        -- 3. The slip as the student saw it.
        SELECT MAX(fee_rm) INTO v_fee
          FROM rental_rate
         WHERE FLOOR(MONTHS_BETWEEN(v_due, TRUNC(v_now))) BETWEEN min_months AND max_months;
        INSERT INTO loan_agreement (loan_id, terms_version, signed_name, signed_at, signed_how,
                                    signature_path, due_date, fee_rm, adult)
        VALUES (v_loan, c_terms, v_name, v_now, CASE WHEN v_path IS NULL THEN 'Typed' ELSE 'Drawn' END,
                v_path, v_due, v_fee, CASE WHEN p_parent = 'adult' THEN 'Y' ELSE 'N' END);
        INSERT INTO loan_agreement_item (loan_id, instrument_code, price_rm, condition_grade)
        SELECT li.loan_id, li.instrument_code, i.price_rm, i.condition_grade
          FROM loan_item li
          JOIN instrument i ON i.instrument_code = li.instrument_code
         WHERE li.loan_id = v_loan;
        IF p_parent = 'now' THEN
            keep_parent(v_loan, p_parent_name, p_parent_relation, p_parent_signature);
        END IF;
        o_loan_id := v_loan;
        o_due     := v_due;
    END sign_request;

    PROCEDURE sign_as_parent (p_loan_id   IN  NUMBER,
                              p_terms     IN  VARCHAR2,
                              p_name      IN  VARCHAR2,
                              p_relation  IN  VARCHAR2,
                              p_signature IN  VARCHAR2,
                              p_agree     IN  VARCHAR2,
                              o_error     OUT VARCHAR2)
    IS
        v_status  loan.status%TYPE;
        v_terms   loan_agreement.terms_version%TYPE;
        v_name    loan_agreement.signed_name%TYPE;
        v_done    PLS_INTEGER;
    BEGIN
        SELECT MAX(status) INTO v_status FROM loan WHERE loan_id = p_loan_id;
        SELECT MAX(terms_version), MAX(signed_name) INTO v_terms, v_name FROM loan_agreement WHERE loan_id = p_loan_id;
        SELECT COUNT(*) INTO v_done FROM loan_agreement_parent WHERE loan_id = p_loan_id;
        IF v_terms IS NULL THEN
            o_error := 'This request was not signed on the website. Print the slip and sign it by hand.';
        ELSIF v_done > 0 THEN
            o_error := c_once;
        ELSIF v_status NOT IN ('Pending', 'Approved') THEN
            o_error := 'This request is over, so nobody has to sign it any more.';
        ELSIF NVL(p_terms, '-') <> v_terms THEN
            o_error := 'This page is out of date. Refresh it, then sign again.';
        ELSE
            o_error := parent_problem(v_name, p_name, p_relation, p_signature, p_agree);
        END IF;
        IF o_error IS NULL THEN
            keep_parent(p_loan_id, p_name, p_relation, p_signature);
        END IF;
    EXCEPTION
        WHEN DUP_VAL_ON_INDEX THEN  -- signed on two phones at the same moment
            o_error := c_once;
    END sign_as_parent;

    PROCEDURE approve_signed (p_loan_id    IN NUMBER,
                              p_teacher_id IN NUMBER,
                              p_signature  IN VARCHAR2,
                              p_typed_name IN VARCHAR2)
    IS
        v_name  teacher.full_name%TYPE;
    BEGIN
        SELECT MAX(full_name) INTO v_name FROM teacher WHERE teacher_id = p_teacher_id;
        IF v_name IS NULL THEN
            NULL;   -- approve() says it: choose which teacher you are
        ELSIF p_signature IS NULL AND TRIM(p_typed_name) IS NULL THEN
            RAISE_APPLICATION_ERROR(-20404, 'Sign in the box first.');
        ELSIF p_signature IS NOT NULL AND drawing_ok(p_signature) <> 'Y' THEN
            RAISE_APPLICATION_ERROR(-20404, c_scribble);
        ELSIF p_signature IS NULL AND plain_name(p_typed_name) <> plain_name(v_name) THEN
            RAISE_APPLICATION_ERROR(-20404, 'Type your full name exactly like this: ' || v_name);
        END IF;
        stso_todo.approve(p_loan_id, p_teacher_id);
        INSERT INTO loan_agreement_teacher (loan_id, teacher_id, full_name, signed_at, signed_how, signature_path)
        VALUES (p_loan_id, p_teacher_id, v_name, stso_auth.now_myt,
                CASE WHEN p_signature IS NULL THEN 'Typed' ELSE 'Drawn' END, p_signature);
    END approve_signed;

    -- =================================================================
    -- JSON
    -- =================================================================
    -- The DuitNow receipt for this loan: while it waits to be checked, and for good once
    -- it is verified, then with the picture. Dynamic, because 12 is optional too.
    PROCEDURE write_receipt (p_loan_id IN NUMBER) IS
        v_n        PLS_INTEGER;
        v_row      SYS_REFCURSOR;
        v_status   VARCHAR2(12);
        v_amount   NUMBER;
        v_note     VARCHAR2(480);
        v_sent     DATE;
        v_checked  DATE;
        v_by       teacher.full_name%TYPE;
        v_picture  CLOB;
    BEGIN
        SELECT COUNT(*) INTO v_n FROM user_tables WHERE table_name = 'PAYMENT_PROOF';
        IF v_n = 0 THEN
            RETURN;
        END IF;
        OPEN v_row FOR q'[
            SELECT p.status, p.amount_rm, p.reference_note, p.submitted_at, p.verified_at, t.full_name,
                   CASE WHEN p.status = 'Verified' THEN p.receipt_data END
              FROM payment_proof p
              LEFT JOIN teacher t ON t.teacher_id = p.verified_by
             WHERE p.loan_id = :loan
               AND p.status IN ('Submitted', 'Verified')]' USING p_loan_id;
        FETCH v_row INTO v_status, v_amount, v_note, v_sent, v_checked, v_by, v_picture;
        IF v_row%FOUND THEN
            apex_json.open_object('receipt');
            apex_json.write('status', v_status);
            apex_json.write('amount_rm', v_amount);
            apex_json.write('reference', v_note);
            apex_json.write('sent_at', TO_CHAR(v_sent, 'YYYY-MM-DD HH24:MI'));
            apex_json.write('checked_by', v_by);
            apex_json.write('checked_at', TO_CHAR(v_checked, 'YYYY-MM-DD HH24:MI'));
            apex_json.write('image', v_picture);
            apex_json.close_object;
        END IF;
        CLOSE v_row;
    END write_receipt;

    -- Everything on the printed slip of one request (web/js/slip.js). The student gets
    -- it for their own requests only (api_signature checks that), the teachers for any.
    -- Only teachers get the drawing of the teacher who approved it.
    -- When nobody signed on the website, v_a stays empty: then it is the slip to print
    -- and sign by hand, with the agreement and the prices of now.
    PROCEDURE write_slip (p_loan_id IN NUMBER, p_for_teacher IN BOOLEAN) IS
        v_a        loan_agreement%ROWTYPE;
        v_g        loan_agreement_parent%ROWTYPE;
        v_s        loan_agreement_teacher%ROWTYPE;
        v_t        loan_terms%ROWTYPE;
        v_l        loan%ROWTYPE;
        v_name     member.full_name%TYPE;
        v_class    member.class_name%TYPE;
        v_teacher  teacher.full_name%TYPE;
        v_paid     DATE;
        v_fee      NUMBER;
        v_changed  PLS_INTEGER := 0;
        v_items    SYS_REFCURSOR;

        PROCEDURE write_day (p_name IN VARCHAR2, p_day IN DATE) IS
        BEGIN
            apex_json.write(p_name, TO_CHAR(p_day, 'YYYY-MM-DD'), p_write_null => TRUE);
        END write_day;

        PROCEDURE write_ink (p_before IN VARCHAR2, p_name IN VARCHAR2, p_at IN DATE, p_how IN VARCHAR2,
                             p_path IN VARCHAR2) IS
        BEGIN
            apex_json.write(NVL(p_before, 'signed_') || 'name', p_name, p_write_null => TRUE);
            apex_json.write(p_before || 'signed_at', TO_CHAR(p_at, 'YYYY-MM-DD"T"HH24:MI:SS"+08:00"'), p_write_null => TRUE);
            apex_json.write(p_before || 'how', p_how, p_write_null => TRUE);
            apex_json.write(p_before || 'signature', p_path, p_write_null => TRUE);
        END write_ink;
    BEGIN
        SELECT * INTO v_l FROM loan WHERE loan_id = p_loan_id;
        SELECT full_name, class_name INTO v_name, v_class FROM member WHERE member_id = v_l.member_id;
        SELECT MAX(full_name) INTO v_teacher FROM teacher WHERE teacher_id = v_l.teacher_id;
        FOR a IN (SELECT * FROM loan_agreement WHERE loan_id = p_loan_id) LOOP
            v_a := a;
        END LOOP;
        FOR g IN (SELECT * FROM loan_agreement_parent WHERE loan_id = p_loan_id) LOOP
            v_g := g;
        END LOOP;
        FOR s IN (SELECT * FROM loan_agreement_teacher WHERE loan_id = p_loan_id) LOOP
            v_s := s;
        END LOOP;
        SELECT * INTO v_t FROM loan_terms WHERE terms_version = NVL(v_a.terms_version, c_terms);

        -- The fee that was paid, or else what it is now (as fee_line in sql/10 shows it).
        SELECT MAX(p.paid_date), MAX(r.fee_rm) INTO v_paid, v_fee
          FROM payment p JOIN rental_rate r ON r.rate_code = p.rate_code
         WHERE p.loan_id = p_loan_id;
        IF v_paid IS NULL THEN
            SELECT MAX(fee_rm) INTO v_fee
              FROM rental_rate
             WHERE FLOOR(MONTHS_BETWEEN(v_l.due_date, NVL(v_l.decision_date, v_l.request_date)))
                   BETWEEN min_months AND max_months;
        END IF;

        -- Something else is lent now than what was signed for?
        IF v_a.loan_id IS NOT NULL THEN
            SELECT COUNT(*) INTO v_changed
              FROM loan_item li
             WHERE li.loan_id = p_loan_id
               AND NOT EXISTS (SELECT 1 FROM loan_agreement_item ai
                                WHERE ai.loan_id = li.loan_id
                                  AND ai.instrument_code = li.instrument_code);
            IF v_l.due_date <> v_a.due_date THEN
                v_changed := v_changed + 1;
            END IF;
        END IF;

        apex_json.write('loan_id', v_l.loan_id);
        apex_json.write('name', v_name);
        apex_json.write('class_name', v_class);
        apex_json.write('status', v_l.status);
        write_day('request_date', v_l.request_date);
        apex_json.write('decided_by', v_teacher, p_write_null => TRUE);
        write_day('decision_date', v_l.decision_date);
        write_day('paid_date', v_paid);
        write_ink('', v_a.signed_name, v_a.signed_at, v_a.signed_how, v_a.signature_path);
        write_ink('parent_', v_g.full_name, v_g.signed_at, v_g.signed_how, v_g.signature_path);
        apex_json.write('parent_relation', v_g.relation, p_write_null => TRUE);
        apex_json.write('adult', NVL(v_a.adult, 'N') = 'Y');
        write_ink('teacher_', v_s.full_name, v_s.signed_at, v_s.signed_how, CASE WHEN p_for_teacher THEN v_s.signature_path END);
        write_day('due_date', NVL(v_a.due_date, v_l.due_date));
        apex_json.write('fee_rm', v_fee);
        apex_json.write('changed', v_changed > 0);
        apex_json.open_object('terms');
        apex_json.write('version', v_t.terms_version);
        apex_json.write('en', v_t.text_en);
        apex_json.write('ms', v_t.text_ms);
        apex_json.close_object;
        -- The instruments, prices and conditions that were signed for, or else those of now
        OPEN v_items FOR
            SELECT x.instrument_code AS "instrument_code", x.price_rm AS "price_rm", x.condition_grade AS "condition",
                   s.section_name AS "section_name", i.brand AS "brand", i.serial_no AS "serial_no",
                   TO_CHAR(li.borrow_date, 'YYYY-MM-DD') AS "borrow_date",
                   TO_CHAR(li.return_date, 'YYYY-MM-DD') AS "return_date", li.return_sign AS "returned_to",
                   -- signed for, but nobody came: taken off the loan, or the whole loan ended that way
                   CASE WHEN v_l.status IN ('Approved', 'Closed') AND li.instrument_code IS NULL THEN 1
                        WHEN v_l.status = 'Closed' AND li.borrow_date IS NULL THEN 1 END AS "not_collected"
              FROM (SELECT instrument_code, price_rm, condition_grade
                      FROM loan_agreement_item
                     WHERE loan_id = v_a.loan_id
                     UNION ALL
                    SELECT i2.instrument_code, i2.price_rm, i2.condition_grade
                      FROM loan_item l2
                      JOIN instrument i2 ON i2.instrument_code = l2.instrument_code
                     WHERE l2.loan_id = p_loan_id
                       AND v_a.loan_id IS NULL) x
              JOIN instrument i ON i.instrument_code = x.instrument_code
              JOIN section s    ON s.section_id = i.section_id
              LEFT JOIN loan_item li ON li.loan_id = p_loan_id AND li.instrument_code = x.instrument_code
             ORDER BY x.instrument_code;
        apex_json.write('items', v_items);
        write_receipt(p_loan_id);
    END write_slip;

    -- =================================================================
    -- ORDS handlers
    -- =================================================================
    PROCEDURE reset_result (p_kind IN VARCHAR2) IS
    BEGIN
        g_kind   := p_kind;
        g_status := 500;
        g_msg    := c_broken;
        g_loan   := NULL;
        g_due    := NULL;
    END reset_result;

    -- The signed-in member, or NULL after setting the 401 or 403 answer.
    FUNCTION signed_in (p_token IN VARCHAR2) RETURN NUMBER IS
        v_status PLS_INTEGER := stso_auth.session_status(p_token);
    BEGIN
        IF v_status = 200 THEN
            RETURN stso_auth.session_member(p_token);
        END IF;
        g_status := v_status;
        g_msg    := CASE WHEN v_status = 403 THEN c_must ELSE c_signin END;
        RETURN NULL;
    END signed_in;

    FUNCTION api_request (p_token IN VARCHAR2, p_codes IN VARCHAR2, p_due_month IN VARCHAR2,
                          p_remark IN VARCHAR2, p_terms IN VARCHAR2, p_agree IN VARCHAR2,
                          p_signature IN VARCHAR2, p_typed_name IN VARCHAR2,
                          p_parent IN VARCHAR2 DEFAULT NULL, p_parent_name IN VARCHAR2 DEFAULT NULL,
                          p_parent_relation IN VARCHAR2 DEFAULT NULL, p_parent_signature IN VARCHAR2 DEFAULT NULL,
                          p_parent_agree IN VARCHAR2 DEFAULT NULL) RETURN PLS_INTEGER IS
        v_member NUMBER;
    BEGIN
        reset_result('request');
        v_member := signed_in(p_token);
        IF v_member IS NULL THEN
            RETURN g_status;
        END IF;
        sign_request(v_member, p_codes, p_due_month, p_remark, p_terms, p_agree, p_signature, p_typed_name,
                     g_loan, g_due, g_msg,
                     p_parent, p_parent_name, p_parent_relation, p_parent_signature, p_parent_agree);
        IF g_msg IS NULL THEN
            COMMIT;
            stso_todo.mail_work;
            g_status := 201;
        ELSE
            ROLLBACK;
            g_status := 400;
            g_loan   := NULL;
            g_due    := NULL;
        END IF;
        RETURN g_status;
    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK;
            stso_todo.note_error('me/request', SQLCODE, SQLERRM);
            reset_result('request');
            RETURN g_status;
    END api_request;

    FUNCTION api_signature (p_token IN VARCHAR2, p_loan_id IN VARCHAR2) RETURN PLS_INTEGER IS
        v_member NUMBER;
        v_loan   NUMBER := TO_NUMBER(p_loan_id DEFAULT NULL ON CONVERSION ERROR);
    BEGIN
        reset_result('signature');
        v_member := signed_in(p_token);
        IF v_member IS NULL THEN
            RETURN g_status;
        END IF;
        SELECT MAX(loan_id) INTO g_loan
          FROM loan
         WHERE loan_id = v_loan
           AND member_id = v_member;
        g_status := CASE WHEN g_loan IS NULL THEN 404 ELSE 200 END;
        g_msg    := CASE WHEN g_loan IS NULL THEN c_not_here END;
        RETURN g_status;
    EXCEPTION
        WHEN OTHERS THEN    -- read-only: nothing to roll back
            stso_todo.note_error('me/signature', SQLCODE, SQLERRM);
            reset_result('signature');
            RETURN g_status;
    END api_signature;

    FUNCTION api_parent (p_token IN VARCHAR2, p_loan_id IN VARCHAR2, p_terms IN VARCHAR2,
                         p_name IN VARCHAR2, p_relation IN VARCHAR2, p_signature IN VARCHAR2,
                         p_agree IN VARCHAR2) RETURN PLS_INTEGER IS
        v_member NUMBER;
        v_loan   NUMBER := TO_NUMBER(p_loan_id DEFAULT NULL ON CONVERSION ERROR);
    BEGIN
        reset_result('parent');
        v_member := signed_in(p_token);
        IF v_member IS NULL THEN
            RETURN g_status;
        END IF;
        SELECT MAX(loan_id) INTO v_loan
          FROM loan
         WHERE loan_id = v_loan
           AND member_id = v_member;
        IF v_loan IS NULL THEN
            g_status := 404;
            g_msg    := c_not_here;
            RETURN g_status;
        END IF;
        sign_as_parent(v_loan, p_terms, p_name, p_relation, p_signature, p_agree, g_msg);
        IF g_msg IS NULL THEN
            COMMIT;
            g_status := 200;
            g_loan   := v_loan;
        ELSE
            ROLLBACK;
            g_status := 400;
        END IF;
        RETURN g_status;
    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK;
            stso_todo.note_error('me/parent-signature', SQLCODE, SQLERRM);
            reset_result('parent');
            RETURN g_status;
    END api_parent;

    PROCEDURE write_result IS
    BEGIN
        apex_json.open_object;
        apex_json.write('ok', g_status IN (200, 201));
        IF g_status = 403 THEN
            apex_json.write('must_change', TRUE);
        ELSIF g_kind = 'request' AND g_status IN (201, 400) THEN
            apex_json.write('loan_id', g_loan);
            apex_json.write('due_date', TO_CHAR(g_due, 'YYYY-MM-DD'));
            IF g_status = 201 THEN
                apex_json.write('signed', TRUE);
            END IF;
        ELSIF g_kind = 'signature' AND g_status = 200 THEN
            write_slip(g_loan, p_for_teacher => FALSE);
        ELSIF g_kind = 'parent' AND g_status IN (200, 400) THEN
            apex_json.write('loan_id', g_loan);
        END IF;
        apex_json.write('message', g_msg);
        apex_json.close_object;
    END write_result;

    -- =================================================================
    -- Teachers (APEX app 166554, page 1, Ajax process TODO_ACTION)
    -- =================================================================
    PROCEDURE teacher_ajax IS
        v_user     VARCHAR2(255) := SYS_CONTEXT('APEX$SESSION', 'APP_USER');
        v_job      VARCHAR2(80)  := SUBSTR(apex_application.g_x01, 1, 20);
        v_loan     NUMBER;
        v_teacher  NUMBER;
        v_words    VARCHAR2(400);
        v_n        PLS_INTEGER;
        v_items    SYS_REFCURSOR;
    BEGIN
        -- the same guard as stso_auth.teacher_ajax
        IF NVL(apex_application.g_flow_id, 0) <> 166554 OR NVL(apex_application.g_flow_step_id, 0) <> 1
           OR v_user IS NULL OR NOT apex_authentication.is_authenticated THEN
            RAISE_APPLICATION_ERROR(-20401, 'Teachers app sign-in required.');
        END IF;
        v_loan := TO_NUMBER(apex_application.g_x02 DEFAULT NULL ON CONVERSION ERROR);

        IF v_job = 'sign_list' THEN
            OPEN v_items FOR
                SELECT a.loan_id AS "loan_id", a.signed_name AS "signed_name", a.signed_how AS "how",
                       TO_CHAR(a.signed_at, 'YYYY-MM-DD HH24:MI') AS "signed_at",
                       a.signature_path AS "signature",
                       CASE WHEN a.adult = 'Y' THEN 1 ELSE 0 END AS "adult",
                       g.full_name AS "parent_name", g.relation AS "parent_relation",
                       TO_CHAR(g.signed_at, 'YYYY-MM-DD HH24:MI') AS "parent_signed_at"
                  FROM loan_agreement a
                  JOIN loan l ON l.loan_id = a.loan_id
                  LEFT JOIN loan_agreement_parent g ON g.loan_id = a.loan_id
                 WHERE l.status IN ('Pending', 'Approved')
                 ORDER BY a.loan_id;
            apex_json.open_object;
            apex_json.write('ok', TRUE);
            apex_json.write('items', v_items);
            apex_json.close_object;
        ELSIF v_job = 'sign_view' THEN
            SELECT COUNT(*) INTO v_n FROM loan WHERE loan_id = v_loan;
            IF v_n = 0 THEN
                RAISE_APPLICATION_ERROR(-20402, 'That request no longer exists. Refresh the list.');
            END IF;
            apex_json.open_object;
            apex_json.write('ok', TRUE);
            write_slip(v_loan, p_for_teacher => TRUE);
            apex_json.close_object;
        ELSIF v_job = 'sign_approve' THEN
            -- x04 the drawing, or x07 the name when they type it; x05 the teacher, for an
            -- account that is not on the Teachers list
            v_teacher := stso_todo.current_teacher;
            IF v_teacher IS NULL THEN
                v_teacher := TO_NUMBER(apex_application.g_x05 DEFAULT NULL ON CONVERSION ERROR);
            END IF;
            approve_signed(v_loan, v_teacher, apex_application.g_x04, SUBSTR(apex_application.g_x07, 1, 200));
            COMMIT;
            apex_json.open_object;
            apex_json.write('ok', TRUE);
            apex_json.write('message', 'Request ' || v_loan || ' approved and signed. Its instruments are now under Instruments to hand over.');
            apex_json.close_object;
        ELSIF v_job = 'sign_find' THEN
            -- Every loan there ever was, newest first. x04: words from the name, the class,
            -- an instrument or the number on the slip, in any order.
            v_words := UPPER(TRIM(REGEXP_REPLACE(SUBSTR(apex_application.g_x04, 1, 100), '[[:space:],]+', ' ')));
            OPEN v_items FOR
                SELECT q.loan_id AS "loan_id", q.full_name AS "name", q.class_name AS "class_name",
                       q.codes AS "codes", q.status AS "status", q.out_now AS "out_now",
                       CASE WHEN q.status = 'Closed' AND q.taken = 0 THEN 1 END AS "not_collected",
                       TO_CHAR(q.request_date, 'YYYY-MM-DD') AS "request_date",
                       TO_CHAR(q.paid_date, 'YYYY-MM-DD') AS "paid_date"
                  FROM (SELECT l.loan_id, m.full_name, m.class_name, l.status, l.request_date, p.paid_date,
                               (SELECT LISTAGG(li.instrument_code, ', ') WITHIN GROUP (ORDER BY li.instrument_code)
                                  FROM loan_item li WHERE li.loan_id = l.loan_id) AS codes,
                               (SELECT COUNT(*) FROM loan_item lo
                                 WHERE lo.loan_id = l.loan_id AND lo.borrow_date IS NOT NULL AND lo.return_date IS NULL) AS out_now,
                               (SELECT COUNT(lt.borrow_date) FROM loan_item lt WHERE lt.loan_id = l.loan_id) AS taken
                          FROM loan l
                          JOIN member m ON m.member_id = l.member_id
                          LEFT JOIN payment p ON p.loan_id = l.loan_id) q
                 WHERE NOT EXISTS (SELECT 1
                                     FROM (SELECT REGEXP_SUBSTR(v_words, '[^ ]+', 1, LEVEL) AS word
                                             FROM dual
                                          CONNECT BY LEVEL <= REGEXP_COUNT(v_words, '[^ ]+')) w
                                    WHERE INSTR(UPPER(q.full_name || ' ' || q.class_name || ' ' || q.codes || ' STSO' || q.loan_id), w.word) = 0)
                 ORDER BY q.loan_id DESC
                 FETCH FIRST 51 ROWS ONLY;   -- the page shows 50, and says when there are more
            apex_json.open_object;
            apex_json.write('ok', TRUE);
            apex_json.write('items', v_items);
            apex_json.close_object;
        ELSE
            RAISE_APPLICATION_ERROR(-20400, 'Unknown job.');
        END IF;
    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK;
            apex_json.open_object;
            apex_json.write('ok', FALSE);
            apex_json.write('message', stso_todo.friendly(SQLCODE, SQLERRM));
            apex_json.close_object;
    END teacher_ajax;
END stso_sign;~');
    run(298, 'PACKAGE BODY', 'STSO_SIGN');
    add(q'~DECLARE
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
    -- Leave ORDS alone if the package failed to compile, or 13 was not run.
    SELECT COUNT(*) INTO v_exists FROM user_objects
     WHERE object_name = 'STSO_SIGN' AND object_type IN ('PACKAGE','PACKAGE BODY')
       AND status = 'VALID';
    IF v_exists <> 2 THEN
        RAISE_APPLICATION_ERROR(-20409, 'Check STSO_SIGN compilation before updating ORDS. Was 13_student_login.sql run?');
    END IF;
    SELECT COUNT(*) INTO v_exists FROM user_ords_modules WHERE name = 'stso.api';
    IF v_exists = 0 THEN
        RAISE_APPLICATION_ERROR(-20409, 'Run 13_student_login.sql first: it makes the API this belongs to.');
    END IF;

    -- The borrowing form, now with the agreement and the signature.
    post_handler('me/request', q'[
BEGIN
    :status_code := stso_sign.api_request(:token, :codes, :due_month, :remark,
                                          :terms, :agree, :signature, :typed_name,
                                          :parent, :parent_name, :parent_relation,
                                          :parent_signature, :parent_agree);
    OWA_UTIL.MIME_HEADER('application/json', TRUE);
    stso_sign.write_result;
END;]');

    -- The slip of one of the signed-in student's own requests.
    post_handler('me/signature', q'[
BEGIN
    :status_code := stso_sign.api_signature(:token, :loan_id);
    OWA_UTIL.MIME_HEADER('application/json', TRUE);
    stso_sign.write_result;
END;]');

    -- A parent or guardian signs one of them later.
    post_handler('me/parent-signature', q'[
BEGIN
    :status_code := stso_sign.api_parent(:token, :loan_id, :terms, :parent_name,
                                         :parent_relation, :parent_signature, :parent_agree);
    OWA_UTIL.MIME_HEADER('application/json', TRUE);
    stso_sign.write_result;
END;]');

    COMMIT;
END;~');
    run(906);

    part('16_store_checks.sql', 'damage and stock checks');
    add(q'^DECLARE
    PROCEDURE create_if_missing (p_name IN VARCHAR2, p_sql IN VARCHAR2) IS
        v_n PLS_INTEGER;
    BEGIN
        SELECT COUNT(*) INTO v_n FROM user_objects WHERE object_name = p_name;
        IF v_n = 0 THEN
            EXECUTE IMMEDIATE p_sql;
        END IF;
    END create_if_missing;
BEGIN
    -- closed_on is empty while the instrument is still damaged.
    -- loan_id is the loan it came back from, when that is known.
    create_if_missing('DAMAGE_REPORT', q'~
CREATE TABLE damage_report (
    report_id        NUMBER(8)      GENERATED BY DEFAULT ON NULL AS IDENTITY,
    instrument_code  VARCHAR2(20)   NOT NULL,
    loan_id          NUMBER(8),
    what             VARCHAR2(200)  NOT NULL,
    reported_on      DATE           NOT NULL,
    reported_by      VARCHAR2(255)  NOT NULL,
    closed_on        DATE,
    closed_by        VARCHAR2(255),
    outcome          VARCHAR2(12),
    cost_rm          NUMBER(8,2),
    repair_note      VARCHAR2(200),
    CONSTRAINT pk_damage_report  PRIMARY KEY (report_id),
    CONSTRAINT ck_damage_closed  CHECK ((closed_on IS NULL AND outcome IS NULL AND closed_by IS NULL AND cost_rm IS NULL)
                                     OR (closed_on IS NOT NULL AND outcome IS NOT NULL AND closed_on >= reported_on)),
    CONSTRAINT ck_damage_outcome CHECK (outcome IN ('Repaired', 'Written off')),
    CONSTRAINT ck_damage_cost    CHECK (cost_rm >= 0),
    CONSTRAINT fk_damage_inst    FOREIGN KEY (instrument_code) REFERENCES instrument (instrument_code) ON DELETE CASCADE,
    CONSTRAINT fk_damage_loan    FOREIGN KEY (loan_id) REFERENCES loan (loan_id) ON DELETE SET NULL
)~');
    -- one open report per instrument
    create_if_missing('UQ_DAMAGE_OPEN',
        'CREATE UNIQUE INDEX uq_damage_open ON damage_report (CASE WHEN closed_on IS NULL THEN instrument_code END)');
    create_if_missing('IX_DAMAGE_INST', 'CREATE INDEX ix_damage_inst ON damage_report (instrument_code)');

    create_if_missing('STOCK_CHECK', q'~
CREATE TABLE stock_check (
    check_id     NUMBER(6)      GENERATED BY DEFAULT ON NULL AS IDENTITY,
    started_at   DATE           NOT NULL,
    started_by   VARCHAR2(255)  NOT NULL,
    finished_at  DATE,
    finished_by  VARCHAR2(255),
    CONSTRAINT pk_stock_check     PRIMARY KEY (check_id),
    CONSTRAINT ck_stock_check_end CHECK ((finished_at IS NULL AND finished_by IS NULL)
                                      OR (finished_at >= started_at AND finished_by IS NOT NULL))
)~');
    -- one open stock check at a time; several teachers can count together
    create_if_missing('UQ_STOCK_CHECK_OPEN',
        'CREATE UNIQUE INDEX uq_stock_check_open ON stock_check (CASE WHEN finished_at IS NULL THEN 1 END)');

    -- expected: Store when it should be on the shelf, Loan when a student has it
    create_if_missing('STOCK_CHECK_ITEM', q'~
CREATE TABLE stock_check_item (
    check_id         NUMBER(6)     NOT NULL,
    instrument_code  VARCHAR2(20)  NOT NULL,
    expected         VARCHAR2(5)   NOT NULL,
    condition_grade  VARCHAR2(12)  NOT NULL,
    seen_at          DATE,
    CONSTRAINT pk_stock_check_item  PRIMARY KEY (check_id, instrument_code),
    CONSTRAINT ck_stock_check_exp   CHECK (expected IN ('Store', 'Loan')),
    CONSTRAINT fk_stock_check_item  FOREIGN KEY (check_id) REFERENCES stock_check (check_id) ON DELETE CASCADE,
    CONSTRAINT fk_stock_check_inst  FOREIGN KEY (instrument_code) REFERENCES instrument (instrument_code) ON DELETE CASCADE
)~');
END;^');
    run(27);
    add(q'~INSERT INTO damage_report (instrument_code, what, reported_on, reported_by)
SELECT i.instrument_code, NVL(i.remark, 'No note was written.'),
       TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24), 'Before damage reports were kept'
  FROM instrument i
 WHERE i.condition_grade = 'Damaged'
   AND NOT EXISTS (SELECT 1 FROM damage_report d
                    WHERE d.instrument_code = i.instrument_code AND d.closed_on IS NULL)~');
    run(97);
    add(q'~CREATE OR REPLACE TRIGGER trg_damage_log
AFTER UPDATE OF condition_grade ON instrument
FOR EACH ROW
WHEN (NEW.condition_grade <> OLD.condition_grade)
DECLARE
    v_today  DATE := TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24);
    v_loan   loan_item.loan_id%TYPE;
    v_who    damage_report.reported_by%TYPE;
    v_open   PLS_INTEGER;
BEGIN
    IF :NEW.condition_grade = 'Damaged' THEN
        SELECT COUNT(*) INTO v_open
          FROM damage_report
         WHERE instrument_code = :NEW.instrument_code
           AND closed_on IS NULL;
        IF v_open = 0 THEN
            -- the loan it came back from today, and the teacher who took it back
            SELECT MAX(loan_id), MAX(return_sign) KEEP (DENSE_RANK LAST ORDER BY loan_id)
              INTO v_loan, v_who
              FROM loan_item
             WHERE instrument_code = :NEW.instrument_code
               AND return_date = v_today;
            INSERT INTO damage_report (instrument_code, loan_id, what, reported_on, reported_by)
            VALUES (:NEW.instrument_code, v_loan,
                    CASE WHEN :NEW.remark IS NULL OR :NEW.remark = :OLD.remark THEN 'No note was written.'
                         ELSE :NEW.remark END,
                    v_today, COALESCE(v_who, SYS_CONTEXT('APEX$SESSION', 'APP_USER'), USER));
        END IF;
    ELSIF :OLD.condition_grade = 'Damaged' THEN
        UPDATE damage_report
           SET closed_on = v_today,
               closed_by = COALESCE(SYS_CONTEXT('APEX$SESSION', 'APP_USER'), USER),
               outcome   = CASE WHEN :NEW.condition_grade = 'Written Off' THEN 'Written off' ELSE 'Repaired' END
         WHERE instrument_code = :NEW.instrument_code
           AND closed_on IS NULL;
    END IF;
END trg_damage_log;~');
    run(111, 'TRIGGER', 'TRG_DAMAGE_LOG');
    add(q'~CREATE OR REPLACE PACKAGE stso_store AS
    -- Each job raises -205xx with a plain message. None of them commits.
    -- p_by is the teacher's name.
    PROCEDURE report_damage (p_code IN VARCHAR2, p_what IN VARCHAR2, p_by IN VARCHAR2);
    PROCEDURE mark_repaired (p_code IN VARCHAR2, p_condition IN VARCHAR2, p_note IN VARCHAR2,
                             p_cost IN NUMBER, p_by IN VARCHAR2);

    -- The open stock check, or a new one when there is none
    PROCEDURE start_check   (p_by IN VARCHAR2, o_check_id OUT NUMBER);
    -- p_codes: one or more codes with commas; p_seen: 'Y' seen, 'N' ticked by mistake
    PROCEDURE tick          (p_check_id IN NUMBER, p_codes IN VARCHAR2, p_seen IN VARCHAR2 DEFAULT 'Y');
    -- Brings an open check up to date with what went out, came back or was repaired since
    PROCEDURE catch_up      (p_check_id IN NUMBER);
    PROCEDURE finish_check  (p_check_id IN NUMBER, p_by IN VARCHAR2);
    PROCEDURE cancel_check  (p_check_id IN NUMBER);

    -- free, waiting (asked for), collect (approved), out, late, club (lent to a club, see
    -- 18_club_loans.sql), damaged or gone (written off)
    FUNCTION state_of (p_code IN VARCHAR2) RETURN VARCHAR2;

    -- stso_todo.ajax passes every job starting with store_ here.
    PROCEDURE teacher_ajax;
END stso_store;~');
    run(150, 'PACKAGE', 'STSO_STORE');
    add(q'~CREATE OR REPLACE PACKAGE BODY stso_store AS
    -- Only this package knows it, so SQL statements get it through a variable.
    FUNCTION now_myt RETURN DATE IS
    BEGIN
        RETURN CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24;
    END now_myt;

    -- The instrument, locked, or a plain error. Codes are found without caring about case.
    FUNCTION locked (p_code IN VARCHAR2) RETURN instrument%ROWTYPE IS
        v_i instrument%ROWTYPE;
    BEGIN
        SELECT * INTO v_i FROM instrument
         WHERE UPPER(instrument_code) = UPPER(TRIM(SUBSTR(p_code, 1, 40)))
           FOR UPDATE;
        RETURN v_i;
    EXCEPTION
        WHEN NO_DATA_FOUND THEN
            RAISE_APPLICATION_ERROR(-20501, NVL(TRIM(SUBSTR(p_code, 1, 40)), 'That') || ' is not in the instrument list.');
    END locked;

    FUNCTION state_of (p_code IN VARCHAR2) RETURN VARCHAR2 IS
        v_cond    instrument.condition_grade%TYPE;
        v_borrow  DATE;
        v_due     DATE;
        v_open    PLS_INTEGER;
        v_loan    loan.loan_id%TYPE;
        v_asked   PLS_INTEGER;
    BEGIN
        SELECT condition_grade INTO v_cond FROM instrument WHERE instrument_code = p_code;
        SELECT COUNT(*), MAX(borrow_date), MAX(due_date), MAX(loan_id) INTO v_open, v_borrow, v_due, v_loan
          FROM v_open_items WHERE instrument_code = p_code;
        IF v_open > 0 THEN
            RETURN CASE WHEN v_loan IS NULL   THEN 'club'
                        WHEN v_borrow IS NULL THEN 'collect'
                        WHEN v_due < TRUNC(now_myt) THEN 'late'
                        ELSE 'out' END;
        END IF;
        SELECT COUNT(*) INTO v_asked
          FROM loan_item li
          JOIN loan l ON l.loan_id = li.loan_id
         WHERE li.instrument_code = p_code
           AND l.status = 'Pending';
        RETURN CASE WHEN v_cond = 'Written Off' THEN 'gone'
                    WHEN v_cond = 'Damaged'     THEN 'damaged'
                    WHEN v_asked > 0            THEN 'waiting'
                    ELSE 'free' END;
    END state_of;

    -- The tables of 18_club_loans.sql, which is optional
    FUNCTION has_clubs RETURN BOOLEAN IS
        v_n PLS_INTEGER;
    BEGIN
        SELECT COUNT(*) INTO v_n FROM user_tables WHERE table_name = 'CLUB_LOAN_ITEM';
        RETURN v_n > 0;
    END has_clubs;

    PROCEDURE report_damage (p_code IN VARCHAR2, p_what IN VARCHAR2, p_by IN VARCHAR2) IS
        v_i     instrument%ROWTYPE := locked(p_code);
        v_what  VARCHAR2(200) := SUBSTRB(TRIM(p_what), 1, 200);
        v_loan  loan_item.loan_id%TYPE;
        v_back  DATE;
        v_club  DATE;
        v_today DATE := TRUNC(now_myt);
    BEGIN
        IF v_what IS NULL THEN
            RAISE_APPLICATION_ERROR(-20502, 'Write what is wrong with ' || v_i.instrument_code || ' first.');
        ELSIF v_i.condition_grade = 'Damaged' THEN
            RAISE_APPLICATION_ERROR(-20503, v_i.instrument_code || ' is already marked as damaged.');
        ELSIF v_i.condition_grade = 'Written Off' THEN
            RAISE_APPLICATION_ERROR(-20503, v_i.instrument_code || ' is written off.');
        ELSIF state_of(v_i.instrument_code) IN ('out', 'late', 'club') THEN
            RAISE_APPLICATION_ERROR(-20504, v_i.instrument_code || ' is out on loan. Take it back first, and choose Damaged there.');
        END IF;
        -- the last loan it came back from: that is who had it last
        SELECT MAX(loan_id) KEEP (DENSE_RANK LAST ORDER BY return_date, loan_id), MAX(return_date) INTO v_loan, v_back
          FROM loan_item
         WHERE instrument_code = v_i.instrument_code
           AND return_date IS NOT NULL;
        -- unless a club had it after that student
        IF v_loan IS NOT NULL AND has_clubs THEN
            EXECUTE IMMEDIATE 'SELECT MAX(returned_on) FROM club_loan_item WHERE instrument_code = :code'
                INTO v_club USING v_i.instrument_code;
            IF v_club >= v_back THEN
                v_loan := NULL;
            END IF;
        END IF;
        INSERT INTO damage_report (instrument_code, loan_id, what, reported_on, reported_by)
        VALUES (v_i.instrument_code, v_loan, v_what, v_today, p_by);
        -- What is wrong stays in the report, for teachers only: the instrument's own
        -- remark is shown to students.
        UPDATE instrument
           SET condition_grade = 'Damaged'
         WHERE instrument_code = v_i.instrument_code;
    END report_damage;

    PROCEDURE mark_repaired (p_code IN VARCHAR2, p_condition IN VARCHAR2, p_note IN VARCHAR2,
                             p_cost IN NUMBER, p_by IN VARCHAR2) IS
        v_i     instrument%ROWTYPE := locked(p_code);
        v_note  VARCHAR2(200) := SUBSTRB(TRIM(p_note), 1, 200);
        v_what  damage_report.what%TYPE;
        v_today DATE := TRUNC(now_myt);
    BEGIN
        IF v_i.condition_grade <> 'Damaged' THEN
            RAISE_APPLICATION_ERROR(-20505, v_i.instrument_code || ' is not marked as damaged.');
        ELSIF p_condition IS NULL OR p_condition NOT IN ('Good', 'Fair') THEN
            RAISE_APPLICATION_ERROR(-20506, 'Choose Good or Fair for the condition now.');
        ELSIF p_cost < 0 OR p_cost >= 100000 THEN
            RAISE_APPLICATION_ERROR(-20507, 'Check the cost of the repair.');
        END IF;
        SELECT MAX(what) INTO v_what
          FROM damage_report
         WHERE instrument_code = v_i.instrument_code
           AND closed_on IS NULL;
        UPDATE damage_report
           SET closed_on = v_today, closed_by = p_by, outcome = 'Repaired',
               cost_rm = ROUND(p_cost, 2), repair_note = v_note
         WHERE instrument_code = v_i.instrument_code
           AND closed_on IS NULL;
        -- A note written when it came back (stso_todo.mark_returned) is still the
        -- instrument's remark. It is about damage that is gone now.
        UPDATE instrument
           SET condition_grade = p_condition,
               remark = CASE WHEN remark = v_what THEN NULL ELSE remark END
         WHERE instrument_code = v_i.instrument_code;
    END mark_repaired;

    -- =================================================================
    -- Stock checks
    -- =================================================================
    PROCEDURE start_check (p_by IN VARCHAR2, o_check_id OUT NUMBER) IS
        v_now DATE := now_myt;
    BEGIN
        SELECT MAX(check_id) INTO o_check_id FROM stock_check WHERE finished_at IS NULL;
        IF o_check_id IS NOT NULL THEN
            RETURN;
        END IF;
        INSERT INTO stock_check (started_at, started_by)
        VALUES (v_now, p_by)
        RETURNING check_id INTO o_check_id;
        INSERT INTO stock_check_item (check_id, instrument_code, expected, condition_grade)
        SELECT o_check_id, i.instrument_code,
               CASE WHEN o.borrow_date IS NOT NULL THEN 'Loan' ELSE 'Store' END,
               i.condition_grade
          FROM instrument i
          LEFT JOIN v_open_items o ON o.instrument_code = i.instrument_code
         WHERE i.condition_grade <> 'Written Off';
    EXCEPTION
        WHEN DUP_VAL_ON_INDEX THEN   -- another teacher started one at the same moment
            RAISE_APPLICATION_ERROR(-20508, 'Another teacher has just started a stock check. Open it again to join in.');
    END start_check;

    PROCEDURE need_open (p_check_id IN NUMBER) IS
        v_n PLS_INTEGER;
    BEGIN
        SELECT COUNT(*) INTO v_n FROM stock_check WHERE check_id = p_check_id AND finished_at IS NULL;
        IF v_n = 0 THEN
            RAISE_APPLICATION_ERROR(-20509, 'This stock check is already finished.');
        END IF;
    END need_open;

    PROCEDURE tick (p_check_id IN NUMBER, p_codes IN VARCHAR2, p_seen IN VARCHAR2 DEFAULT 'Y') IS
        v_code  VARCHAR2(40);
        v_now   DATE := now_myt;
        v_k     PLS_INTEGER := 1;
    BEGIN
        need_open(p_check_id);
        LOOP
            v_code := TRIM(SUBSTR(REGEXP_SUBSTR(p_codes, '[^,]+', 1, v_k), 1, 40));
            EXIT WHEN v_code IS NULL OR v_k > 300;
            UPDATE stock_check_item
               SET seen_at = CASE WHEN p_seen = 'N' THEN NULL ELSE NVL(seen_at, v_now) END
             WHERE check_id = p_check_id
               AND UPPER(instrument_code) = UPPER(v_code);
            IF SQL%ROWCOUNT = 0 AND p_seen <> 'N' THEN
                -- added to the instrument list after the check began
                INSERT INTO stock_check_item (check_id, instrument_code, expected, condition_grade, seen_at)
                SELECT p_check_id, i.instrument_code, 'Store', i.condition_grade, v_now
                  FROM instrument i
                 WHERE UPPER(i.instrument_code) = UPPER(v_code)
                   AND i.condition_grade <> 'Written Off';
            END IF;
            v_k := v_k + 1;
        END LOOP;
    END tick;

    -- Instruments go out, come back, get repaired or written off while a count goes on,
    -- which may take days. This brings the list up to date with what happened.
    PROCEDURE catch_up (p_check_id IN NUMBER) IS
        v_now DATE := now_myt;
    BEGIN
        FOR r IN (SELECT c.instrument_code, c.expected, i.condition_grade,
                         CASE WHEN o.borrow_date IS NOT NULL THEN 'Loan' ELSE 'Store' END AS now_at
                    FROM stock_check_item c
                    JOIN instrument i ON i.instrument_code = c.instrument_code
                    LEFT JOIN v_open_items o ON o.instrument_code = c.instrument_code
                   WHERE c.check_id = p_check_id
                     AND (i.condition_grade <> c.condition_grade
                          OR c.expected <> CASE WHEN o.borrow_date IS NOT NULL THEN 'Loan' ELSE 'Store' END))
        LOOP
            -- One that came back was in a teacher's hands, so it was seen. One that went
            -- out was counted before, perhaps, but it is with a student now.
            UPDATE stock_check_item
               SET condition_grade = r.condition_grade,
                   expected = r.now_at,
                   seen_at = CASE WHEN r.expected = r.now_at THEN seen_at
                                  WHEN r.now_at = 'Store' THEN NVL(seen_at, v_now) END
             WHERE check_id = p_check_id
               AND instrument_code = r.instrument_code;
        END LOOP;
        DELETE FROM stock_check_item
         WHERE check_id = p_check_id
           AND condition_grade = 'Written Off';
    END catch_up;

    PROCEDURE finish_check (p_check_id IN NUMBER, p_by IN VARCHAR2) IS
        v_now DATE := now_myt;
    BEGIN
        need_open(p_check_id);
        catch_up(p_check_id);
        UPDATE stock_check
           SET finished_at = v_now, finished_by = p_by
         WHERE check_id = p_check_id;
    END finish_check;

    PROCEDURE cancel_check (p_check_id IN NUMBER) IS
    BEGIN
        need_open(p_check_id);
        DELETE FROM stock_check WHERE check_id = p_check_id;
    END cancel_check;

    -- =================================================================
    -- JSON for the scanner (docs/SCANNER.md)
    -- =================================================================
    -- The code as it is in the list, or a plain error. Checked before any JSON is
    -- written: half an answer followed by an error would not be JSON.
    FUNCTION real_code (p_code IN VARCHAR2) RETURN VARCHAR2 IS
        v_code instrument.instrument_code%TYPE;
    BEGIN
        SELECT MAX(instrument_code) INTO v_code
          FROM instrument
         WHERE UPPER(instrument_code) = UPPER(TRIM(SUBSTR(p_code, 1, 40)));
        IF v_code IS NULL THEN
            RAISE_APPLICATION_ERROR(-20501, NVL(TRIM(SUBSTR(p_code, 1, 40)), 'That') || ' is not in the instrument list.');
        END IF;
        RETURN v_code;
    END real_code;

    PROCEDURE write_item (p_code IN VARCHAR2) IS
        v_i        instrument%ROWTYPE;
        v_section  section.section_name%TYPE;
        v_state    VARCHAR2(10) := state_of(p_code);
        v_today    DATE := TRUNC(now_myt);
        v_cur      SYS_REFCURSOR;
    BEGIN
        SELECT * INTO v_i FROM instrument WHERE instrument_code = p_code;
        SELECT section_name INTO v_section FROM section WHERE section_id = v_i.section_id;

        apex_json.open_object('item');
        apex_json.write('code', v_i.instrument_code);
        apex_json.write('section', v_section);
        apex_json.write('brand', v_i.brand);
        apex_json.write('serial_no', v_i.serial_no, p_write_null => TRUE);
        apex_json.write('price_rm', v_i.price_rm);
        apex_json.write('condition', v_i.condition_grade);
        apex_json.write('remark', v_i.remark, p_write_null => TRUE);
        apex_json.write('state', v_state);
        apex_json.write('school_only', stso_todo.stays_at_school(p_code) = 'Y');

        -- who has it, or is about to collect it (BR8: one loan at most)
        OPEN v_cur FOR
            SELECT o.loan_id AS "loan_id", m.full_name AS "name", m.class_name AS "class_name",
                   TO_CHAR(o.borrow_date, 'YYYY-MM-DD') AS "borrow_date",
                   TO_CHAR(o.due_date, 'YYYY-MM-DD') AS "due_date",
                   GREATEST(0, v_today - o.due_date) AS "days_late",
                   (SELECT MAX(r.fee_rm) FROM rental_rate r
                     WHERE FLOOR(MONTHS_BETWEEN(l.due_date, l.decision_date)) BETWEEN r.min_months AND r.max_months) AS "fee_rm",
                   (SELECT COUNT(*) FROM payment p WHERE p.loan_id = o.loan_id) AS "fee_paid"
              FROM v_open_items o
              JOIN loan l   ON l.loan_id = o.loan_id
              JOIN member m ON m.member_id = o.member_id
             WHERE o.instrument_code = v_i.instrument_code;
        apex_json.write('loan', v_cur);

        IF v_state = 'club' THEN
            OPEN v_cur FOR q'[
                SELECT c.club_loan_id AS "club_loan_id", c.club_name AS "club", c.person AS "person", c.purpose AS "purpose",
                       TO_CHAR(c.lent_on, 'YYYY-MM-DD') AS "lent_on", TO_CHAR(c.due_date, 'YYYY-MM-DD') AS "due_date",
                       GREATEST(0, :today - c.due_date) AS "days_late"
                  FROM club_loan_item ci
                  JOIN club_loan c ON c.club_loan_id = ci.club_loan_id
                 WHERE ci.returned_on IS NULL
                   AND ci.instrument_code = :code]' USING v_today, p_code;
            apex_json.write('club', v_cur);
        END IF;

        OPEN v_cur FOR
            SELECT l.loan_id AS "loan_id", m.full_name AS "name", m.class_name AS "class_name",
                   TO_CHAR(l.request_date, 'YYYY-MM-DD') AS "request_date"
              FROM loan_item li
              JOIN loan l   ON l.loan_id = li.loan_id
              JOIN member m ON m.member_id = l.member_id
             WHERE li.instrument_code = v_i.instrument_code
               AND l.status = 'Pending'
             ORDER BY l.request_date, l.loan_id;
        apex_json.write('asked', v_cur);

        -- who had it before: students, and clubs with the person who collected it
        OPEN v_cur FOR q'[
            WITH had AS (
                SELECT li.instrument_code AS code, m.full_name AS who, m.class_name AS of_what,
                       li.borrow_date AS day_out, li.return_date AS day_back, li.loan_id AS no
                  FROM loan_item li
                  JOIN loan l   ON l.loan_id = li.loan_id
                  JOIN member m ON m.member_id = l.member_id]'
                || CASE WHEN has_clubs THEN q'[
                 UNION ALL
                SELECT ci.instrument_code, c.club_name, c.person, c.lent_on, ci.returned_on, c.club_loan_id
                  FROM club_loan_item ci
                  JOIN club_loan c ON c.club_loan_id = ci.club_loan_id]' END
                || q'[)
            SELECT who AS "name", of_what AS "class_name",
                   TO_CHAR(day_out, 'YYYY-MM-DD') AS "borrow_date", TO_CHAR(day_back, 'YYYY-MM-DD') AS "return_date"
              FROM had
             WHERE code = :code
               AND day_back IS NOT NULL
             ORDER BY day_back DESC, no DESC
             FETCH FIRST 5 ROWS ONLY]' USING p_code;
        apex_json.write('history', v_cur);

        OPEN v_cur FOR
            SELECT d.what AS "what", TO_CHAR(d.reported_on, 'YYYY-MM-DD') AS "reported_on",
                   d.reported_by AS "reported_by",
                   (SELECT m.full_name FROM loan l JOIN member m ON m.member_id = l.member_id
                     WHERE l.loan_id = d.loan_id) AS "last_with",
                   TO_CHAR(d.closed_on, 'YYYY-MM-DD') AS "closed_on",
                   d.outcome AS "outcome", d.cost_rm AS "cost_rm", d.repair_note AS "repair_note"
              FROM damage_report d
             WHERE d.instrument_code = v_i.instrument_code
             ORDER BY d.reported_on DESC, d.report_id DESC
             FETCH FIRST 5 ROWS ONLY;
        apex_json.write('damage', v_cur);
        apex_json.close_object;
    END write_item;

    PROCEDURE write_check (p_check_id IN NUMBER) IS
        v_c    stock_check%ROWTYPE;
        v_cur  SYS_REFCURSOR;
    BEGIN
        SELECT * INTO v_c FROM stock_check WHERE check_id = p_check_id;
        apex_json.open_object('check');
        apex_json.write('check_id', v_c.check_id);
        apex_json.write('started_at', TO_CHAR(v_c.started_at, 'YYYY-MM-DD HH24:MI'));
        apex_json.write('started_by', v_c.started_by);
        apex_json.write('finished_at', TO_CHAR(v_c.finished_at, 'YYYY-MM-DD HH24:MI'), p_write_null => TRUE);
        apex_json.write('finished_by', v_c.finished_by, p_write_null => TRUE);
        -- Who has a lent instrument is only told while the check is open.
        OPEN v_cur FOR
            SELECT c.instrument_code AS "code", s.section_name AS "section", i.brand AS "brand",
                   c.condition_grade AS "condition", c.expected AS "expected",
                   TO_CHAR(c.seen_at, 'YYYY-MM-DD HH24:MI') AS "seen_at",
                   CASE WHEN v_c.finished_at IS NULL AND c.expected = 'Loan' THEN
                       NVL((SELECT m.full_name FROM v_open_items o JOIN member m ON m.member_id = o.member_id
                             WHERE o.instrument_code = c.instrument_code),
                           stso_todo.club_with(c.instrument_code)) END AS "holder"
              FROM stock_check_item c
              JOIN instrument i ON i.instrument_code = c.instrument_code
              JOIN section s    ON s.section_id = i.section_id
             WHERE c.check_id = p_check_id
             ORDER BY s.section_name, LENGTH(c.instrument_code), c.instrument_code;
        apex_json.write('items', v_cur);
        apex_json.close_object;
    END write_check;

    PROCEDURE write_past IS
        v_cur SYS_REFCURSOR;
    BEGIN
        OPEN v_cur FOR
            SELECT c.check_id AS "check_id",
                   TO_CHAR(c.finished_at, 'YYYY-MM-DD HH24:MI') AS "finished_at",
                   c.finished_by AS "finished_by",
                   COUNT(CASE WHEN i.expected = 'Store' THEN 1 END) AS "in_store",
                   COUNT(CASE WHEN i.expected = 'Store' AND i.seen_at IS NULL THEN 1 END) AS "missing"
              FROM stock_check c
              JOIN stock_check_item i ON i.check_id = c.check_id
             WHERE c.finished_at IS NOT NULL
             GROUP BY c.check_id, c.finished_at, c.finished_by
             ORDER BY c.finished_at DESC
             FETCH FIRST 10 ROWS ONLY;
        apex_json.write('past', v_cur);
    END write_past;

    PROCEDURE teacher_ajax IS
        v_user   VARCHAR2(255) := SYS_CONTEXT('APEX$SESSION', 'APP_USER');
        v_job    VARCHAR2(80)  := SUBSTR(apex_application.g_x01, 1, 20);
        v_id     NUMBER;
        v_code   VARCHAR2(160) := stso_secure.plain_text(apex_application.g_x03, 40);
        v_text   VARCHAR2(800) := stso_secure.plain_text(apex_application.g_x04, 200);
        v_by     teacher.full_name%TYPE;
        v_msg    VARCHAR2(400);
        v_cur    SYS_REFCURSOR;

        -- The teacher's name goes on every record, as on the To do list.
        PROCEDURE need_name IS
            v_teacher NUMBER := stso_todo.current_teacher;
        BEGIN
            IF v_teacher IS NULL THEN
                v_teacher := TO_NUMBER(apex_application.g_x05 DEFAULT NULL ON CONVERSION ERROR);
            END IF;
            SELECT MAX(full_name) INTO v_by FROM teacher WHERE teacher_id = v_teacher;
            IF v_by IS NULL THEN
                RAISE_APPLICATION_ERROR(-20101, 'Choose which teacher you are first.');
            END IF;
        END need_name;

        PROCEDURE answer IS
        BEGIN
            apex_json.open_object;
            apex_json.write('ok', TRUE);
            apex_json.write('message', v_msg, p_write_null => TRUE);
        END answer;
    BEGIN
        -- the same guard as the other teacher_ajax procedures
        IF NVL(apex_application.g_flow_id, 0) <> 166554 OR NVL(apex_application.g_flow_step_id, 0) <> 1
           OR v_user IS NULL OR NOT apex_authentication.is_authenticated THEN
            RAISE_APPLICATION_ERROR(-20510, 'Teachers app sign-in required.');
        END IF;
        v_id := TO_NUMBER(apex_application.g_x02 DEFAULT NULL ON CONVERSION ERROR);

        IF v_job = 'store_codes' THEN
            answer;
            OPEN v_cur FOR
                SELECT i.instrument_code AS "code", s.section_name AS "section"
                  FROM instrument i
                  JOIN section s ON s.section_id = i.section_id
                 ORDER BY s.section_name, LENGTH(i.instrument_code), i.instrument_code;
            apex_json.write('items', v_cur);

        ELSIF v_job = 'store_find' THEN
            v_code := real_code(v_code);
            answer;
            write_item(v_code);

        ELSIF v_job = 'store_repairs' THEN
            answer;
            OPEN v_cur FOR
                SELECT d.instrument_code AS "code", s.section_name AS "section", i.brand AS "brand",
                       d.what AS "what", TO_CHAR(d.reported_on, 'YYYY-MM-DD') AS "reported_on",
                       d.reported_by AS "reported_by",
                       (SELECT m.full_name FROM loan l JOIN member m ON m.member_id = l.member_id
                         WHERE l.loan_id = d.loan_id) AS "last_with"
                  FROM damage_report d
                  JOIN instrument i ON i.instrument_code = d.instrument_code
                  JOIN section s    ON s.section_id = i.section_id
                 WHERE d.closed_on IS NULL
                 ORDER BY d.reported_on, d.report_id;
            apex_json.write('open', v_cur);
            -- one line per year: how many repairs, and what they cost
            OPEN v_cur FOR
                SELECT EXTRACT(YEAR FROM closed_on) AS "year", COUNT(*) AS "repairs", NVL(SUM(cost_rm), 0) AS "cost_rm"
                  FROM damage_report
                 WHERE outcome = 'Repaired'
                 GROUP BY EXTRACT(YEAR FROM closed_on)
                 ORDER BY EXTRACT(YEAR FROM closed_on) DESC;
            apex_json.write('years', v_cur);

        ELSIF v_job = 'store_damage' THEN
            need_name;
            v_code := real_code(v_code);
            report_damage(v_code, v_text, v_by);
            COMMIT;
            v_msg := 'Damage reported for ' || v_code || '. It cannot be lent until it is repaired.';
            answer;
            write_item(v_code);

        ELSIF v_job = 'store_fixed' THEN
            need_name;
            v_code := real_code(v_code);
            IF TRIM(apex_application.g_x07) IS NOT NULL
               AND TO_NUMBER(apex_application.g_x07 DEFAULT NULL ON CONVERSION ERROR) IS NULL THEN
                RAISE_APPLICATION_ERROR(-20507, 'Type the cost as a number, for example 45 or 45.50.');
            END IF;
            mark_repaired(v_code, SUBSTR(apex_application.g_x06, 1, 12), v_text,
                          TO_NUMBER(TRIM(apex_application.g_x07) DEFAULT NULL ON CONVERSION ERROR), v_by);
            COMMIT;
            v_msg := v_code || ' is repaired and can be lent again.';
            answer;
            write_item(v_code);

        ELSIF v_job = 'store_check' THEN
            SELECT MAX(check_id) INTO v_id FROM stock_check WHERE finished_at IS NULL;
            IF v_id IS NOT NULL THEN
                catch_up(v_id);
                COMMIT;
            END IF;
            answer;
            IF v_id IS NOT NULL THEN
                write_check(v_id);
            END IF;
            write_past;

        ELSIF v_job = 'store_check_start' THEN
            need_name;
            start_check(v_by, v_id);
            COMMIT;
            answer;
            write_check(v_id);

        ELSIF v_job = 'store_check_tick' THEN
            tick(v_id, apex_application.g_x03, CASE WHEN apex_application.g_x04 = '0' THEN 'N' ELSE 'Y' END);
            COMMIT;
            -- everything seen so far, so two teachers counting together stay in step
            answer;
            OPEN v_cur FOR
                SELECT instrument_code AS "code"
                  FROM stock_check_item
                 WHERE check_id = v_id
                   AND seen_at IS NOT NULL;
            apex_json.write('seen', v_cur);

        ELSIF v_job = 'store_check_finish' THEN
            need_name;
            finish_check(v_id, v_by);
            COMMIT;
            v_msg := 'Stock check saved.';
            answer;
            write_check(v_id);

        ELSIF v_job = 'store_check_cancel' THEN
            cancel_check(v_id);
            COMMIT;
            v_msg := 'Stock check cancelled. Nothing was saved.';
            answer;

        ELSIF v_job = 'store_check_view' THEN
            SELECT MAX(check_id) INTO v_id FROM stock_check WHERE check_id = v_id;
            IF v_id IS NULL THEN
                RAISE_APPLICATION_ERROR(-20511, 'That stock check is not there any more.');
            END IF;
            answer;
            write_check(v_id);

        ELSE
            RAISE_APPLICATION_ERROR(-20500, 'Unknown job.');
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
END stso_store;~');
    run(175, 'PACKAGE BODY', 'STSO_STORE');

    part('18_club_loans.sql', 'loans to clubs');
    add(q'^DECLARE
    FUNCTION missing (p_name IN VARCHAR2) RETURN BOOLEAN IS
        v_n PLS_INTEGER;
    BEGIN
        SELECT COUNT(*) INTO v_n FROM user_objects WHERE object_name = p_name;
        RETURN v_n = 0;
    END missing;
BEGIN
    IF missing('SCHOOL_ONLY_SECTION') THEN
        EXECUTE IMMEDIATE q'~
CREATE TABLE school_only_section (
    section_id  NUMBER(4)      NOT NULL,
    closed_on   DATE           NOT NULL,
    closed_by   VARCHAR2(255)  NOT NULL,
    CONSTRAINT pk_school_only_section PRIMARY KEY (section_id),
    CONSTRAINT fk_school_only_section FOREIGN KEY (section_id) REFERENCES section (section_id) ON DELETE CASCADE
)~';
        -- Only the first time: after that the list is what the teachers made of it.
        EXECUTE IMMEDIATE q'~
INSERT INTO school_only_section (section_id, closed_on, closed_by)
SELECT section_id, TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24), 'The first list'
  FROM section
 WHERE UPPER(section_name) IN ('PERCUSSION', 'DOUBLE BASS', 'TUBA')~';
        COMMIT;
    END IF;

    IF missing('CLUB_TERMS') THEN
        EXECUTE IMMEDIATE q'~
CREATE TABLE club_terms (
    terms_version  VARCHAR2(12)    NOT NULL,
    text_en        VARCHAR2(4000)  NOT NULL,
    text_ms        VARCHAR2(4000)  NOT NULL,
    CONSTRAINT pk_club_terms PRIMARY KEY (terms_version)
)~';
    END IF;

    -- person: the teacher or student of the club who collects the instruments. Only a
    -- name, no phone number. person_signature is empty when they sign the printed slip.
    -- first_due is the date on the signed slip, due_date the one that counts now.
    IF missing('CLUB_LOAN') THEN
        EXECUTE IMMEDIATE q'~
CREATE TABLE club_loan (
    club_loan_id      NUMBER(6)           GENERATED BY DEFAULT ON NULL AS IDENTITY,
    club_name         VARCHAR2(80 CHAR)   NOT NULL,
    person            VARCHAR2(80 CHAR)   NOT NULL,
    purpose           VARCHAR2(120 CHAR)  NOT NULL,
    lent_on           DATE                NOT NULL,
    first_due         DATE                NOT NULL,
    due_date          DATE                NOT NULL,
    moved_on          DATE,
    moved_by          VARCHAR2(80),
    terms_version     VARCHAR2(12)        NOT NULL,
    person_signature  VARCHAR2(4000),
    lent_by           VARCHAR2(80)        NOT NULL,
    signed_at         DATE                NOT NULL,
    signed_how        VARCHAR2(5)         NOT NULL,
    signature_path    VARCHAR2(4000),
    CONSTRAINT pk_club_loan        PRIMARY KEY (club_loan_id),
    CONSTRAINT ck_club_loan_dates  CHECK (first_due >= lent_on AND due_date >= lent_on),
    CONSTRAINT ck_club_loan_moved  CHECK ((moved_on IS NULL AND moved_by IS NULL)
                                       OR (moved_on IS NOT NULL AND moved_by IS NOT NULL)),
    CONSTRAINT ck_club_loan_how    CHECK (signed_how IN ('Drawn', 'Typed')),
    CONSTRAINT ck_club_loan_path   CHECK ((signed_how = 'Typed' AND signature_path IS NULL)
                                       OR (signed_how = 'Drawn' AND signature_path IS NOT NULL)),
    CONSTRAINT fk_club_loan_terms  FOREIGN KEY (terms_version) REFERENCES club_terms (terms_version)
)~';
    END IF;

    -- price_rm and condition_out are what the slip said on the day it was signed.
    IF missing('CLUB_LOAN_ITEM') THEN
        EXECUTE IMMEDIATE q'~
CREATE TABLE club_loan_item (
    club_loan_id     NUMBER(6)      NOT NULL,
    instrument_code  VARCHAR2(20)   NOT NULL,
    price_rm         NUMBER(9,2)    NOT NULL,
    condition_out    VARCHAR2(12)   NOT NULL,
    returned_on      DATE,
    returned_to      VARCHAR2(80),
    condition_in     VARCHAR2(12),
    note             VARCHAR2(200),
    CONSTRAINT pk_club_loan_item  PRIMARY KEY (club_loan_id, instrument_code),
    CONSTRAINT ck_club_item_back  CHECK ((returned_on IS NULL AND returned_to IS NULL AND condition_in IS NULL AND note IS NULL)
                                      OR (returned_on IS NOT NULL AND returned_to IS NOT NULL AND condition_in IS NOT NULL)),
    CONSTRAINT ck_club_item_in    CHECK (condition_in IN ('Good', 'Fair', 'Damaged')),
    CONSTRAINT fk_club_item_loan  FOREIGN KEY (club_loan_id) REFERENCES club_loan (club_loan_id) ON DELETE CASCADE,
    CONSTRAINT fk_club_item_inst  FOREIGN KEY (instrument_code) REFERENCES instrument (instrument_code)
)~';
    END IF;
    -- one club at a time
    IF missing('UQ_CLUB_ITEM_OPEN') THEN
        EXECUTE IMMEDIATE 'CREATE UNIQUE INDEX uq_club_item_open ON club_loan_item (CASE WHEN returned_on IS NULL THEN instrument_code END)';
    END IF;
    IF missing('IX_CLUB_ITEM_INST') THEN
        EXECUTE IMMEDIATE 'CREATE INDEX ix_club_item_inst ON club_loan_item (instrument_code)';
    END IF;
END;^');
    run(35);
    add(q'~INSERT INTO club_terms (terms_version, text_en, text_ms)
SELECT 'C1',
'The club named on this slip borrows these instruments from the Symphony Orchestra Club of SMJK Sam Tet, Ipoh (STSO) for the purpose given here.
Ownership: The instruments belong to STSO at all times. The club may not lend them to anyone else.
Use and care: The club uses the instruments only for this purpose, looks after them as carefully as its own, and never leaves them unattended in a public place.
Loss and damage: The club tells an STSO teacher at once about any damage, loss or theft. Only STSO may arrange repairs. The club pays the cost of repair or, if an instrument is lost, stolen or cannot be repaired, compensation of no more than its price on this slip. Normal wear from playing is not damage.
Return: The club returns every instrument with all its parts on or before the return date, without being asked. STSO may ask for it back earlier. The loan ends only when a teacher has checked the instruments and recorded their return.
Signatures and personal data: Whoever signs for the club accepts these conditions on its behalf. A signature in the STSO teachers'' app counts the same as one on paper. STSO keeps this slip permanently as a record, with the names and signatures on it.
Language: If the two languages differ, the Bahasa Malaysia text is followed.',
'Kelab yang namanya tertera pada slip ini meminjam instrumen-instrumen ini daripada Kelab Orkestra Simfoni SMJK Sam Tet, Ipoh (STSO) untuk tujuan yang dinyatakan di sini.
Pemilikan: Instrumen kekal sebagai hak milik STSO pada setiap masa. Kelab tidak boleh meminjamkannya kepada orang lain.
Kegunaan dan penjagaan: Kelab menggunakan instrumen hanya untuk tujuan ini, menjaganya seperti barang miliknya sendiri, dan tidak meninggalkannya tanpa pengawasan di tempat awam.
Kehilangan dan kerosakan: Kelab memberitahu guru STSO dengan segera tentang sebarang kerosakan, kehilangan atau kecurian. Hanya STSO boleh menguruskan pembaikan. Kelab membayar kos pembaikan atau, jika instrumen hilang, dicuri atau tidak dapat dibaiki, ganti rugi yang tidak melebihi harganya pada slip ini. Haus dan lusuh biasa akibat permainan tidak dikira sebagai kerosakan.
Pemulangan: Kelab memulangkan setiap instrumen berserta semua bahagiannya pada atau sebelum tarikh pemulangan, tanpa perlu diminta. STSO boleh memintanya semula lebih awal. Pinjaman tamat hanya selepas guru memeriksa instrumen dan merekodkan pemulangannya.
Tandatangan dan data peribadi: Sesiapa yang menandatangani bagi pihak kelab menerima syarat-syarat ini bagi pihaknya. Tandatangan dalam aplikasi guru STSO sama kesannya dengan tandatangan di atas kertas. STSO menyimpan slip ini secara kekal sebagai rekod, berserta nama dan tandatangan padanya.
Bahasa: Jika terdapat perbezaan antara kedua-dua bahasa, teks Bahasa Malaysia diguna pakai.'
  FROM dual
 WHERE NOT EXISTS (SELECT 1 FROM club_terms WHERE terms_version = 'C1')~');
    run(139);
    add(q'~CREATE OR REPLACE VIEW v_open_items AS
SELECT li.loan_id,
       li.instrument_code,
       l.member_id,
       li.borrow_date,
       l.due_date
  FROM loan_item li
  JOIN loan l ON l.loan_id = li.loan_id
 WHERE l.status = 'Approved'
   AND li.return_date IS NULL
 UNION ALL
SELECT CAST(NULL AS NUMBER),
       ci.instrument_code,
       CAST(NULL AS NUMBER),
       c.lent_on,
       c.due_date
  FROM club_loan_item ci
  JOIN club_loan c ON c.club_loan_id = ci.club_loan_id
 WHERE ci.returned_on IS NULL~');
    run(164);
    add(q'~CREATE OR REPLACE PROCEDURE check_school_rules (p_loan_id IN NUMBER) IS
    v_status  loan.status%TYPE;
    v_member  loan.member_id%TYPE;
    v_text    VARCHAR2(400);
BEGIN
    SELECT MAX(status), MAX(member_id) INTO v_status, v_member FROM loan WHERE loan_id = p_loan_id;
    IF v_status IS NULL OR v_status NOT IN ('Pending', 'Approved') THEN
        RETURN;
    END IF;

    SELECT MIN(li.instrument_code || ' stays at school. ' || s.section_name || ' is not lent to students.')
      INTO v_text
      FROM loan_item li
      JOIN instrument i          ON i.instrument_code = li.instrument_code
      JOIN school_only_section o ON o.section_id = i.section_id
      JOIN section s             ON s.section_id = i.section_id
     WHERE li.loan_id = p_loan_id
       AND li.borrow_date IS NULL
       AND li.return_date IS NULL;
    IF v_text IS NOT NULL THEN
        RAISE_APPLICATION_ERROR(-20601, v_text);
    END IF;

    IF v_status = 'Approved' THEN
        -- One teacher approves while another lends the same instrument to a club: lock
        -- first, so the second one waits and then sees what the first one did. The
        -- same rows in the same order as check_loan_rules (02_triggers.sql).
        SELECT member_id INTO v_member FROM member WHERE member_id = v_member FOR UPDATE;
        FOR r IN (SELECT i.instrument_code
                    FROM instrument i
                   WHERE i.instrument_code IN (SELECT li.instrument_code FROM loan_item li WHERE li.loan_id = p_loan_id)
                   ORDER BY i.instrument_code
                     FOR UPDATE) LOOP
            NULL;
        END LOOP;
        SELECT MIN(ci.instrument_code || ' is with ' || c.club_name || ' until '
                   || TO_CHAR(c.due_date, 'FMDD Mon YYYY', 'NLS_DATE_LANGUAGE=ENGLISH') || '.')
          INTO v_text
          FROM loan_item li
          JOIN club_loan_item ci ON ci.instrument_code = li.instrument_code
          JOIN club_loan c       ON c.club_loan_id = ci.club_loan_id
         WHERE li.loan_id = p_loan_id
           AND li.return_date IS NULL
           AND ci.returned_on IS NULL;
        IF v_text IS NOT NULL THEN
            RAISE_APPLICATION_ERROR(-20602, v_text);
        END IF;
    END IF;
END check_school_rules;~');
    run(189, 'PROCEDURE', 'CHECK_SCHOOL_RULES');
    add(q'~CREATE OR REPLACE TRIGGER trg_loan_school
FOR UPDATE OF status ON loan
COMPOUND TRIGGER
    TYPE t_ids IS TABLE OF BOOLEAN INDEX BY PLS_INTEGER;
    g_ids t_ids;

    AFTER EACH ROW IS
    BEGIN
        IF :OLD.status = 'Pending' AND :NEW.status = 'Approved' THEN
            g_ids(:NEW.loan_id) := TRUE;
        END IF;
    END AFTER EACH ROW;

    AFTER STATEMENT IS
        v_id PLS_INTEGER := g_ids.FIRST;
    BEGIN
        WHILE v_id IS NOT NULL LOOP
            check_school_rules(v_id);
            v_id := g_ids.NEXT(v_id);
        END LOOP;
    END AFTER STATEMENT;
END trg_loan_school;~');
    run(241, 'TRIGGER', 'TRG_LOAN_SCHOOL');
    add(q'~CREATE OR REPLACE TRIGGER trg_loan_item_school
FOR INSERT OR UPDATE OF loan_id, instrument_code ON loan_item
COMPOUND TRIGGER
    TYPE t_ids IS TABLE OF BOOLEAN INDEX BY PLS_INTEGER;
    g_ids t_ids;

    AFTER EACH ROW IS
    BEGIN
        g_ids(:NEW.loan_id) := TRUE;
    END AFTER EACH ROW;

    AFTER STATEMENT IS
        v_id PLS_INTEGER := g_ids.FIRST;
    BEGIN
        WHILE v_id IS NOT NULL LOOP
            check_school_rules(v_id);
            v_id := g_ids.NEXT(v_id);
        END LOOP;
    END AFTER STATEMENT;
END trg_loan_item_school;~');
    run(266, 'TRIGGER', 'TRG_LOAN_ITEM_SCHOOL');
    add(q'~CREATE OR REPLACE TRIGGER trg_club_loan_keep
BEFORE DELETE OR UPDATE OF club_loan_id, club_name, person, purpose, lent_on, first_due, terms_version,
                           person_signature, lent_by, signed_at, signed_how, signature_path ON club_loan
FOR EACH ROW
BEGIN
    RAISE_APPLICATION_ERROR(-20612, 'A club loan is a record. It cannot be changed or deleted.');
END trg_club_loan_keep;~');
    run(292, 'TRIGGER', 'TRG_CLUB_LOAN_KEEP');
    add(q'~CREATE OR REPLACE TRIGGER trg_club_item_keep
BEFORE DELETE OR UPDATE ON club_loan_item
FOR EACH ROW
BEGIN
    IF DELETING OR :OLD.returned_on IS NOT NULL
       OR :OLD.club_loan_id <> :NEW.club_loan_id OR :OLD.instrument_code <> :NEW.instrument_code
       OR :OLD.price_rm <> :NEW.price_rm OR :OLD.condition_out <> :NEW.condition_out THEN
        RAISE_APPLICATION_ERROR(-20612, 'A club loan is a record. It cannot be changed or deleted.');
    END IF;
END trg_club_item_keep;~');
    run(301, 'TRIGGER', 'TRG_CLUB_ITEM_KEEP');
    add(q'~CREATE OR REPLACE PACKAGE stso_clubs AS
    -- the conditions a club signs now
    c_terms  CONSTANT VARCHAR2(12) := 'C1';

    -- Each job raises -206xx with a plain message. None of them commits.
    -- p_by is the teacher's name, which goes on the record.

    -- p_codes: one or more codes with commas. p_from and p_until: '2026-12-31'.
    -- The teacher signs with a drawing or by typing their name, as in stso_sign (15).
    -- p_person_signature is the drawing of who collects them, or empty: then they sign
    -- the printed slip.
    PROCEDURE lend (p_club             IN  VARCHAR2,
                    p_person           IN  VARCHAR2,
                    p_purpose          IN  VARCHAR2,
                    p_codes            IN  VARCHAR2,
                    p_from             IN  VARCHAR2,
                    p_until            IN  VARCHAR2,
                    p_by               IN  VARCHAR2,
                    p_signature        IN  VARCHAR2,
                    p_typed_name       IN  VARCHAR2,
                    p_person_signature IN  VARCHAR2,
                    o_club_loan_id     OUT NUMBER);

    -- One instrument is back. Damaged needs a note: what is wrong with it.
    PROCEDURE take_back (p_club_loan_id IN NUMBER, p_code IN VARCHAR2, p_condition IN VARCHAR2,
                         p_note IN VARCHAR2, p_by IN VARCHAR2);

    -- The club may keep them longer, or has to bring them back earlier.
    PROCEDURE move_date (p_club_loan_id IN NUMBER, p_until IN VARCHAR2, p_by IN VARCHAR2);

    -- The sections that stay at school from now on: their numbers with commas, or 0 for none.
    PROCEDURE set_sections (p_ids IN VARCHAR2, p_by IN VARCHAR2);

    -- stso_todo.ajax passes every job starting with club_ here.
    PROCEDURE teacher_ajax;
END stso_clubs;~');
    run(313, 'PACKAGE', 'STSO_CLUBS');
    add(q'~CREATE OR REPLACE PACKAGE BODY stso_clubs AS
    c_most  CONSTANT PLS_INTEGER := 40;   -- instruments on one slip

    -- Only this package knows these, so SQL statements get them through a variable.
    FUNCTION now_myt RETURN DATE IS
    BEGIN
        RETURN CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24;
    END now_myt;

    FUNCTION day_name (p_day IN DATE) RETURN VARCHAR2 IS
    BEGIN
        RETURN TO_CHAR(p_day, 'FMDD Mon YYYY', 'NLS_DATE_LANGUAGE=ENGLISH');
    END day_name;

    FUNCTION tidy (p_text IN VARCHAR2) RETURN VARCHAR2 IS
    BEGIN
        RETURN stso_secure.plain_text(p_text, 400);
    END tidy;

    -- The same test as stso_sign.drawing_ok (15), which may not be installed.
    FUNCTION is_drawing (p_signature IN VARCHAR2) RETURN BOOLEAN IS
    BEGIN
        RETURN LENGTHB(p_signature) <= 4000
           AND SUBSTR(p_signature, 1, 1) = 'M'
           AND REGEXP_REPLACE(p_signature, '[ML][0-9]{1,3} [0-9]{1,3}') IS NULL
           AND REGEXP_COUNT(p_signature, 'L') >= 4;
    END is_drawing;

    -- '2026-12-31' as a date, or NULL
    FUNCTION as_day (p_text IN VARCHAR2) RETURN DATE IS
    BEGIN
        IF p_text IS NULL OR NOT REGEXP_LIKE(p_text, '^[0-9]{4}-[0-9]{2}-[0-9]{2}$') THEN
            RETURN NULL;
        END IF;
        RETURN TO_DATE(p_text, 'YYYY-MM-DD');
    EXCEPTION
        WHEN OTHERS THEN
            RETURN NULL;   -- 31 February
    END as_day;

    FUNCTION until_day (p_text IN VARCHAR2) RETURN DATE IS
        v_day    DATE := as_day(p_text);
        v_today  DATE := TRUNC(now_myt);
    BEGIN
        IF v_day IS NULL OR v_day < v_today OR v_day > ADD_MONTHS(v_today, 12) THEN
            RAISE_APPLICATION_ERROR(-20604, 'Choose a return date between today and a year from now.');
        END IF;
        RETURN v_day;
    END until_day;

    -- Everything that keeps this instrument from going to a club, or NULL. The caller
    -- has locked its row.
    FUNCTION not_free (p_i IN instrument%ROWTYPE) RETURN VARCHAR2 IS
        v_club     club_loan.club_name%TYPE;
        v_student  PLS_INTEGER;
    BEGIN
        SELECT MAX(c.club_name) INTO v_club
          FROM club_loan_item ci
          JOIN club_loan c ON c.club_loan_id = ci.club_loan_id
         WHERE ci.instrument_code = p_i.instrument_code
           AND ci.returned_on IS NULL;
        IF v_club IS NOT NULL THEN
            RETURN p_i.instrument_code || ' is already with ' || v_club || '.';
        END IF;
        SELECT COUNT(*) INTO v_student
          FROM loan_item li
          JOIN loan l ON l.loan_id = li.loan_id
         WHERE li.instrument_code = p_i.instrument_code
           AND l.status = 'Approved'
           AND li.return_date IS NULL;
        IF v_student > 0 THEN
            RETURN p_i.instrument_code || ' is on loan to a student.';
        ELSIF p_i.condition_grade NOT IN ('Good', 'Fair') THEN
            RETURN p_i.instrument_code || ' is ' || LOWER(p_i.condition_grade) || ' and cannot be lent.';
        END IF;
        RETURN NULL;
    END not_free;

    PROCEDURE lend (p_club             IN  VARCHAR2,
                    p_person           IN  VARCHAR2,
                    p_purpose          IN  VARCHAR2,
                    p_codes            IN  VARCHAR2,
                    p_from             IN  VARCHAR2,
                    p_until            IN  VARCHAR2,
                    p_by               IN  VARCHAR2,
                    p_signature        IN  VARCHAR2,
                    p_typed_name       IN  VARCHAR2,
                    p_person_signature IN  VARCHAR2,
                    o_club_loan_id     OUT NUMBER)
    IS
        TYPE t_rows IS TABLE OF instrument%ROWTYPE INDEX BY VARCHAR2(20);
        v_rows     t_rows;                       -- by code, so sorted: every lock is taken in that order
        v_i        instrument%ROWTYPE;
        v_part     VARCHAR2(4000);
        v_code     VARCHAR2(20);
        v_why      VARCHAR2(400);
        v_club     VARCHAR2(1600) := tidy(p_club);
        v_person   VARCHAR2(1600) := tidy(p_person);
        v_purpose  VARCHAR2(1600) := tidy(p_purpose);
        v_from     DATE := as_day(p_from);
        v_until    DATE;
        v_now      DATE := now_myt;
        v_k        PLS_INTEGER := 1;
        v_loan     club_loan.club_loan_id%TYPE;
    BEGIN
        IF NVL(LENGTH(v_club), 0) NOT BETWEEN 2 AND 80 THEN
            RAISE_APPLICATION_ERROR(-20603, 'Type the name of the club, with at most 80 letters.');
        ELSIF NVL(LENGTH(v_person), 0) NOT BETWEEN 2 AND 80 OR REGEXP_LIKE(v_person, '[0-9<>]') THEN
            RAISE_APPLICATION_ERROR(-20603, 'Type the name of the person who collects them.');
        ELSIF NVL(LENGTH(v_purpose), 0) NOT BETWEEN 2 AND 120 THEN
            RAISE_APPLICATION_ERROR(-20603, 'Write what the club needs them for, with at most 120 letters.');
        ELSIF v_from IS NULL OR v_from > TRUNC(v_now) OR v_from < ADD_MONTHS(TRUNC(v_now), -12) THEN
            RAISE_APPLICATION_ERROR(-20604, 'Choose the day the club got them: today, or a day in the past year.');
        END IF;
        v_until := until_day(p_until);

        -- the instruments, each one once
        LOOP
            v_part := REGEXP_SUBSTR(p_codes, '[^,]+', 1, v_k);
            EXIT WHEN v_part IS NULL;
            v_code := SUBSTR(TRIM(v_part), 1, 20);
            IF v_code IS NOT NULL THEN
                SELECT MAX(instrument_code) INTO v_i.instrument_code FROM instrument WHERE UPPER(instrument_code) = UPPER(v_code);
                IF v_i.instrument_code IS NULL THEN
                    RAISE_APPLICATION_ERROR(-20605, v_code || ' is not in the instrument list.');
                END IF;
                v_rows(v_i.instrument_code) := v_i;
                IF v_rows.COUNT > c_most THEN
                    RAISE_APPLICATION_ERROR(-20605, 'One slip holds at most ' || c_most || ' instruments. Record the others on a second one.');
                END IF;
            END IF;
            v_k := v_k + 1;
        END LOOP;
        IF v_rows.COUNT = 0 THEN
            RAISE_APPLICATION_ERROR(-20605, 'Choose at least one instrument.');
        END IF;

        -- the signatures
        IF p_signature IS NULL AND TRIM(p_typed_name) IS NULL THEN
            RAISE_APPLICATION_ERROR(-20606, 'Sign in the box first.');
        ELSIF p_signature IS NOT NULL AND NOT is_drawing(p_signature) THEN
            RAISE_APPLICATION_ERROR(-20606, 'That does not look like a signature. Clear it and sign again.');
        ELSIF p_signature IS NULL AND UPPER(tidy(p_typed_name)) <> UPPER(tidy(p_by)) THEN
            RAISE_APPLICATION_ERROR(-20606, 'Type your full name exactly like this: ' || p_by);
        ELSIF p_person_signature IS NOT NULL AND NOT is_drawing(p_person_signature) THEN
            RAISE_APPLICATION_ERROR(-20606, 'The signature of ' || v_person || ' is very short. Clear it and sign again, or leave the box empty.');
        END IF;

        -- Nobody else can lend them from here on.
        v_code := v_rows.FIRST;
        WHILE v_code IS NOT NULL LOOP
            SELECT * INTO v_i FROM instrument WHERE instrument_code = v_code FOR UPDATE;
            v_why := not_free(v_i);
            IF v_why IS NOT NULL THEN
                RAISE_APPLICATION_ERROR(-20605, v_why);
            END IF;
            v_rows(v_code) := v_i;
            v_code := v_rows.NEXT(v_code);
        END LOOP;

        INSERT INTO club_loan (club_name, person, purpose, lent_on, first_due, due_date, terms_version,
                               person_signature, lent_by, signed_at, signed_how, signature_path)
        VALUES (v_club, v_person, v_purpose, v_from, v_until, v_until, c_terms,
                p_person_signature, p_by, v_now, CASE WHEN p_signature IS NULL THEN 'Typed' ELSE 'Drawn' END, p_signature)
        RETURNING club_loan_id INTO v_loan;

        v_code := v_rows.FIRST;
        WHILE v_code IS NOT NULL LOOP
            v_i := v_rows(v_code);
            INSERT INTO club_loan_item (club_loan_id, instrument_code, price_rm, condition_out)
            VALUES (v_loan, v_i.instrument_code, v_i.price_rm, v_i.condition_grade);
            v_code := v_rows.NEXT(v_code);
        END LOOP;
        o_club_loan_id := v_loan;
    END lend;

    PROCEDURE take_back (p_club_loan_id IN NUMBER, p_code IN VARCHAR2, p_condition IN VARCHAR2,
                         p_note IN VARCHAR2, p_by IN VARCHAR2)
    IS
        v_note   VARCHAR2(200) := SUBSTRB(tidy(p_note), 1, 200);
        v_today  DATE := TRUNC(now_myt);
        v_club   club_loan.club_name%TYPE;
        v_n      PLS_INTEGER;
    BEGIN
        IF p_condition IS NULL OR p_condition NOT IN ('Good', 'Fair', 'Damaged') THEN
            RAISE_APPLICATION_ERROR(-20607, 'Choose Good, Fair or Damaged for ' || p_code || '.');
        ELSIF p_condition = 'Damaged' AND v_note IS NULL THEN
            RAISE_APPLICATION_ERROR(-20607, 'Write what is wrong with ' || p_code || '.');
        END IF;
        UPDATE club_loan_item
           SET returned_on = v_today, returned_to = p_by, condition_in = p_condition, note = v_note
         WHERE club_loan_id = p_club_loan_id
           AND instrument_code = p_code
           AND returned_on IS NULL;
        IF SQL%ROWCOUNT = 0 THEN
            RAISE_APPLICATION_ERROR(-20608, NVL(p_code, 'That') || ' is not out with this club any more. The list has been refreshed.');
        END IF;

        -- A damage report of its own (16, optional): without it the trigger there would
        -- name the last student who had the instrument.
        IF p_condition = 'Damaged' THEN
            SELECT COUNT(*) INTO v_n FROM user_tables WHERE table_name = 'DAMAGE_REPORT';
            IF v_n > 0 THEN
                SELECT club_name INTO v_club FROM club_loan WHERE club_loan_id = p_club_loan_id;
                EXECUTE IMMEDIATE q'[
                    INSERT INTO damage_report (instrument_code, what, reported_on, reported_by)
                    SELECT :code, :what, :today, :who FROM dual
                     WHERE NOT EXISTS (SELECT 1 FROM damage_report WHERE instrument_code = :same AND closed_on IS NULL)]'
                    USING p_code, SUBSTRB(v_note || ' (came back from ' || v_club || ')', 1, 200), v_today, p_by, p_code;
            END IF;
        END IF;
        UPDATE instrument
           SET condition_grade = p_condition
         WHERE instrument_code = p_code
           AND condition_grade <> p_condition;
    END take_back;

    PROCEDURE move_date (p_club_loan_id IN NUMBER, p_until IN VARCHAR2, p_by IN VARCHAR2) IS
        v_until  DATE := until_day(p_until);
        v_today  DATE := TRUNC(now_myt);
    BEGIN
        UPDATE club_loan c
           SET due_date = v_until, moved_on = v_today, moved_by = p_by
         WHERE club_loan_id = p_club_loan_id
           AND EXISTS (SELECT 1 FROM club_loan_item ci
                        WHERE ci.club_loan_id = c.club_loan_id
                          AND ci.returned_on IS NULL);
        IF SQL%ROWCOUNT = 0 THEN
            RAISE_APPLICATION_ERROR(-20608, 'Everything on this slip is back. The list has been refreshed.');
        END IF;
    END move_date;

    PROCEDURE set_sections (p_ids IN VARCHAR2, p_by IN VARCHAR2) IS
        v_today  DATE := TRUNC(now_myt);
        v_ids    VARCHAR2(4000) := ',' || REPLACE(SUBSTR(p_ids, 1, 3900), ' ') || ',';
    BEGIN
        IF p_ids IS NULL OR REGEXP_LIKE(p_ids, '[^0-9, ]') THEN   -- never open everything by mistake
            RAISE_APPLICATION_ERROR(-20611, 'This page is out of date. Refresh it and try again.');
        END IF;
        DELETE FROM school_only_section WHERE INSTR(v_ids, ',' || section_id || ',') = 0;
        INSERT INTO school_only_section (section_id, closed_on, closed_by)
        SELECT s.section_id, v_today, p_by
          FROM section s
         WHERE INSTR(v_ids, ',' || s.section_id || ',') > 0
           AND NOT EXISTS (SELECT 1 FROM school_only_section o WHERE o.section_id = s.section_id);
    END set_sections;

    -- =================================================================
    -- JSON for the teachers' app (docs/CLUB_LOANS.md)
    -- =================================================================
    PROCEDURE write_day (p_name IN VARCHAR2, p_day IN DATE) IS
    BEGIN
        apex_json.write(p_name, TO_CHAR(p_day, 'YYYY-MM-DD'), p_write_null => TRUE);
    END write_day;

    -- One loan as the list shows it: open_object ... close_object is up to the caller.
    PROCEDURE write_loan (p_loan IN club_loan%ROWTYPE) IS
        v_today  DATE := TRUNC(now_myt);
        v_out    PLS_INTEGER;
        v_cur    SYS_REFCURSOR;
    BEGIN
        SELECT COUNT(*) INTO v_out FROM club_loan_item WHERE club_loan_id = p_loan.club_loan_id AND returned_on IS NULL;
        apex_json.write('club_loan_id', p_loan.club_loan_id);
        apex_json.write('club', p_loan.club_name);
        apex_json.write('person', p_loan.person);
        apex_json.write('purpose', p_loan.purpose);
        write_day('lent_on', p_loan.lent_on);
        write_day('due_date', p_loan.due_date);
        write_day('first_due', p_loan.first_due);
        write_day('moved_on', p_loan.moved_on);
        apex_json.write('moved_by', p_loan.moved_by, p_write_null => TRUE);
        apex_json.write('lent_by', p_loan.lent_by);
        apex_json.write('person_signed', p_loan.person_signature IS NOT NULL);
        apex_json.write('out_now', v_out);
        apex_json.write('days_late', CASE WHEN v_out > 0 THEN GREATEST(0, v_today - p_loan.due_date) ELSE 0 END);
        OPEN v_cur FOR
            SELECT ci.instrument_code AS "code", s.section_name AS "section", i.brand AS "brand",
                   i.serial_no AS "serial_no", i.remark AS "remark", ci.price_rm AS "price_rm",
                   ci.condition_out AS "condition_out",
                   TO_CHAR(ci.returned_on, 'YYYY-MM-DD') AS "returned_on", ci.returned_to AS "returned_to",
                   ci.condition_in AS "condition_in", ci.note AS "note"
              FROM club_loan_item ci
              JOIN instrument i ON i.instrument_code = ci.instrument_code
              JOIN section s    ON s.section_id = i.section_id
             WHERE ci.club_loan_id = p_loan.club_loan_id
             ORDER BY s.section_name, LENGTH(ci.instrument_code), ci.instrument_code;
        apex_json.write('items', v_cur);
    END write_loan;

    -- What clubs have now, the most urgent first
    PROCEDURE write_open IS
    BEGIN
        apex_json.open_array('open');
        FOR c IN (SELECT * FROM club_loan c
                   WHERE EXISTS (SELECT 1 FROM club_loan_item ci
                                  WHERE ci.club_loan_id = c.club_loan_id AND ci.returned_on IS NULL)
                   ORDER BY c.due_date, c.club_loan_id) LOOP
            apex_json.open_object;
            write_loan(c);
            apex_json.close_object;
        END LOOP;
        apex_json.close_array;
    END write_open;

    -- The rest of the screen: loans that are over, the setting, the clubs so far, the conditions
    PROCEDURE write_rest IS
        v_cur  SYS_REFCURSOR;
    BEGIN
        apex_json.open_array('past');
        FOR c IN (SELECT * FROM club_loan c
                   WHERE NOT EXISTS (SELECT 1 FROM club_loan_item ci
                                      WHERE ci.club_loan_id = c.club_loan_id AND ci.returned_on IS NULL)
                   ORDER BY c.lent_on DESC, c.club_loan_id DESC
                   FETCH FIRST 100 ROWS ONLY) LOOP
            apex_json.open_object;
            write_loan(c);
            apex_json.close_object;
        END LOOP;
        apex_json.close_array;

        OPEN v_cur FOR
            SELECT s.section_id AS "section_id", s.section_name AS "section",
                   COUNT(i.instrument_code) AS "instruments",
                   MAX(CASE WHEN o.section_id IS NULL THEN 0 ELSE 1 END) AS "school_only"
              FROM section s
              LEFT JOIN school_only_section o ON o.section_id = s.section_id
              LEFT JOIN instrument i ON i.section_id = s.section_id AND i.condition_grade <> 'Written Off'
             GROUP BY s.section_id, s.section_name
             ORDER BY s.section_name;
        apex_json.write('sections', v_cur);

        OPEN v_cur FOR
            SELECT MAX(club_name) KEEP (DENSE_RANK LAST ORDER BY club_loan_id) AS "club",
                   MAX(person) KEEP (DENSE_RANK LAST ORDER BY club_loan_id) AS "person"
              FROM club_loan
             GROUP BY UPPER(club_name)
             ORDER BY MAX(club_loan_id) DESC
             FETCH FIRST 20 ROWS ONLY;
        apex_json.write('clubs', v_cur);

        FOR t IN (SELECT * FROM club_terms WHERE terms_version = c_terms) LOOP
            apex_json.open_object('terms');
            apex_json.write('version', t.terms_version);
            apex_json.write('en', t.text_en);
            apex_json.write('ms', t.text_ms);
            apex_json.close_object;
        END LOOP;
    END write_rest;

    PROCEDURE teacher_ajax IS
        v_user  VARCHAR2(255) := SYS_CONTEXT('APEX$SESSION', 'APP_USER');
        v_job   VARCHAR2(80)  := SUBSTR(apex_application.g_x01, 1, 20);
        v_id    NUMBER;
        v_by    teacher.full_name%TYPE;
        v_msg   VARCHAR2(400);
        v_form  CLOB := apex_application.g_x08;   -- club_lend and club_back send their form as JSON
        v_club     VARCHAR2(1000);
        v_person   VARCHAR2(1000);
        v_purpose  VARCHAR2(1000);
        v_from     VARCHAR2(40);
        v_until    VARCHAR2(40);
        v_n     PLS_INTEGER := 0;
        v_left  PLS_INTEGER;
        v_loan  club_loan%ROWTYPE;
        v_t     club_terms%ROWTYPE;
        v_cur   SYS_REFCURSOR;
        c_old_page CONSTANT VARCHAR2(60) := 'This page is out of date. Refresh it and try again.';

        -- The teacher's name goes on every record, as on the To do list.
        PROCEDURE need_name IS
            v_teacher NUMBER := stso_todo.current_teacher;
        BEGIN
            IF v_teacher IS NULL THEN
                v_teacher := TO_NUMBER(apex_application.g_x05 DEFAULT NULL ON CONVERSION ERROR);
            END IF;
            SELECT MAX(full_name) INTO v_by FROM teacher WHERE teacher_id = v_teacher;
            IF v_by IS NULL THEN
                RAISE_APPLICATION_ERROR(-20101, 'Choose which teacher you are first.');
            END IF;
        END need_name;

        PROCEDURE answer IS
        BEGIN
            apex_json.open_object;
            apex_json.write('ok', TRUE);
            apex_json.write('message', v_msg, p_write_null => TRUE);
        END answer;

        -- Reads a loan before any JSON is written: half an answer and an error are not JSON.
        PROCEDURE need_loan IS
        BEGIN
            SELECT * INTO v_loan FROM club_loan WHERE club_loan_id = v_id;
        EXCEPTION
            WHEN NO_DATA_FOUND THEN
                RAISE_APPLICATION_ERROR(-20609, 'That club loan is not there. Refresh the list.');
        END need_loan;
    BEGIN
        -- the same guard as the other teacher_ajax procedures
        IF NVL(apex_application.g_flow_id, 0) <> 166554 OR NVL(apex_application.g_flow_step_id, 0) <> 1
           OR v_user IS NULL OR NOT apex_authentication.is_authenticated THEN
            RAISE_APPLICATION_ERROR(-20610, 'Teachers app sign-in required.');
        END IF;
        v_id := TO_NUMBER(apex_application.g_x02 DEFAULT NULL ON CONVERSION ERROR);

        IF v_job = 'club_now' THEN
            answer;
            write_open;

        ELSIF v_job = 'club_list' THEN
            answer;
            write_open;
            write_rest;

        ELSIF v_job = 'club_free' THEN
            answer;
            OPEN v_cur FOR
                SELECT i.instrument_code AS "code", s.section_name AS "section", i.brand AS "brand",
                       i.remark AS "remark", i.condition_grade AS "condition", i.price_rm AS "price_rm",
                       (SELECT COUNT(*) FROM loan_item li JOIN loan l ON l.loan_id = li.loan_id
                         WHERE li.instrument_code = i.instrument_code AND l.status = 'Pending') AS "asked"
                  FROM instrument i
                  JOIN section s ON s.section_id = i.section_id
                 WHERE i.condition_grade IN ('Good', 'Fair')
                   AND NOT EXISTS (SELECT 1 FROM v_open_items o WHERE o.instrument_code = i.instrument_code)
                 ORDER BY s.section_name, LENGTH(i.instrument_code), i.instrument_code;
            apex_json.write('items', v_cur);

        ELSIF v_job = 'club_lend' THEN
            need_name;
            BEGIN
                SELECT f.club, f.person, f.purpose, f.day_from, f.day_until
                  INTO v_club, v_person, v_purpose, v_from, v_until
                  FROM JSON_TABLE(v_form, '$'
                           COLUMNS (club      VARCHAR2(1000) PATH '$.club',
                                    person    VARCHAR2(1000) PATH '$.person',
                                    purpose   VARCHAR2(1000) PATH '$.purpose',
                                    day_from  VARCHAR2(40)   PATH '$.from',
                                    day_until VARCHAR2(40)   PATH '$.until')) f;
            EXCEPTION
                WHEN NO_DATA_FOUND THEN   -- not JSON
                    RAISE_APPLICATION_ERROR(-20611, c_old_page);
            END;
            lend(v_club, v_person, v_purpose, SUBSTR(apex_application.g_x03, 1, 4000), v_from, v_until,
                 v_by, apex_application.g_x04, SUBSTR(apex_application.g_x07, 1, 400), apex_application.g_x09, v_id);
            COMMIT;
            need_loan;
            v_msg := 'Lent to ' || v_loan.club_name || ' until ' || day_name(v_loan.due_date) || '.';
            answer;
            apex_json.write('club_loan_id', v_id);

        ELSIF v_job = 'club_back' THEN
            need_name;
            need_loan;
            FOR r IN (SELECT f.code, f.condition_now, f.what
                        FROM JSON_TABLE(v_form, '$[*]'
                                 COLUMNS (code          VARCHAR2(20)  PATH '$.code',
                                          condition_now VARCHAR2(12)  PATH '$.condition',
                                          what          VARCHAR2(800) PATH '$.note')) f
                       ORDER BY f.code) LOOP
                take_back(v_id, r.code, r.condition_now, r.what, v_by);
                v_n := v_n + 1;
                v_msg := r.code;
            END LOOP;
            IF v_n = 0 THEN
                RAISE_APPLICATION_ERROR(-20607, 'Tick the instruments that are back.');
            END IF;
            COMMIT;
            SELECT COUNT(*) INTO v_left FROM club_loan_item WHERE club_loan_id = v_id AND returned_on IS NULL;
            v_msg := CASE WHEN v_n = 1 THEN v_msg || ' is' ELSE v_n || ' instruments are' END || ' back from ' || v_loan.club_name || '.'
                  || CASE WHEN v_left = 0 THEN ' That was everything.' ELSE ' Still out: ' || v_left || '.' END;
            answer;

        ELSIF v_job = 'club_until' THEN
            need_name;
            need_loan;
            move_date(v_id, SUBSTR(apex_application.g_x06, 1, 10), v_by);
            COMMIT;
            need_loan;
            v_msg := v_loan.club_name || ' may keep them until ' || day_name(v_loan.due_date) || '.';
            answer;

        ELSIF v_job = 'club_slip' THEN
            need_loan;
            SELECT * INTO v_t FROM club_terms WHERE terms_version = v_loan.terms_version;
            answer;
            write_loan(v_loan);
            apex_json.write('person_signature', v_loan.person_signature, p_write_null => TRUE);
            apex_json.write('signed_at', TO_CHAR(v_loan.signed_at, 'YYYY-MM-DD"T"HH24:MI:SS"+08:00"'));
            apex_json.write('how', v_loan.signed_how);
            apex_json.write('signature', v_loan.signature_path, p_write_null => TRUE);
            apex_json.open_object('terms');
            apex_json.write('version', v_t.terms_version);
            apex_json.write('en', v_t.text_en);
            apex_json.write('ms', v_t.text_ms);
            apex_json.close_object;

        ELSIF v_job = 'club_sections' THEN
            need_name;
            set_sections(apex_application.g_x03, v_by);
            COMMIT;
            SELECT LISTAGG(s.section_name, ', ') WITHIN GROUP (ORDER BY s.section_name) INTO v_msg
              FROM school_only_section o
              JOIN section s ON s.section_id = o.section_id;
            v_msg := CASE WHEN v_msg IS NULL THEN 'Saved. Students can ask for every instrument now.'
                          ELSE 'Saved. These stay at school: ' || v_msg || '.' END;
            answer;

        ELSE
            RAISE_APPLICATION_ERROR(-20610, 'Unknown job.');
        END IF;
        apex_json.close_object;
    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK;
            v_msg := CASE WHEN SQLCODE BETWEEN -40999 AND -40400 THEN c_old_page   -- the form is not JSON
                          ELSE stso_todo.friendly(SQLCODE, SQLERRM) END;
            apex_json.open_object;
            apex_json.write('ok', FALSE);
            apex_json.write('message', v_msg);
            apex_json.close_object;
    END teacher_ajax;
END stso_clubs;~');
    run(351, 'PACKAGE BODY', 'STSO_CLUBS');

    part('20_instrument_record.sql', 'the instrument record');
    add(q'^DECLARE
    v_n PLS_INTEGER;
BEGIN
    SELECT COUNT(*) INTO v_n FROM user_objects WHERE object_name = 'INSTRUMENT_ORIGIN';
    IF v_n = 0 THEN
        -- came_in is only a year: for most instruments nobody knows the day.
        EXECUTE IMMEDIATE q'~
CREATE TABLE instrument_origin (
    instrument_code  VARCHAR2(20)  NOT NULL,
    paid_by          VARCHAR2(10),
    came_in          NUMBER(4),
    noted_on         DATE          NOT NULL,
    noted_by         VARCHAR2(80)  NOT NULL,
    CONSTRAINT pk_instrument_origin  PRIMARY KEY (instrument_code),
    CONSTRAINT ck_origin_paid_by     CHECK (paid_by IN ('STSO', 'PIBG', 'School', 'Government', 'Gift')),
    CONSTRAINT ck_origin_came_in     CHECK (came_in BETWEEN 1950 AND 2100),
    CONSTRAINT fk_instrument_origin  FOREIGN KEY (instrument_code) REFERENCES instrument (instrument_code) ON DELETE CASCADE
)~';
    END IF;
END;^');
    run(23);
    add(q'~CREATE OR REPLACE PACKAGE stso_assets AS

    -- Writes down who paid for these instruments (codes with commas) and the year they
    -- came. NULL leaves a value as it is, 'None' takes it away. o_count: how many.
    PROCEDURE note_origin (p_codes IN VARCHAR2, p_paid_by IN VARCHAR2, p_year IN VARCHAR2,
                           p_by IN VARCHAR2, o_count OUT PLS_INTEGER);

    -- the jobs asset_list and asset_note of TODO_ACTION, called by stso_todo.ajax
    PROCEDURE teacher_ajax;

END stso_assets;~');
    run(45, 'PACKAGE', 'STSO_ASSETS');
    add(q'~CREATE OR REPLACE PACKAGE BODY stso_assets AS

    PROCEDURE note_origin (p_codes IN VARCHAR2, p_paid_by IN VARCHAR2, p_year IN VARCHAR2,
                           p_by IN VARCHAR2, o_count OUT PLS_INTEGER) IS
        v_today  DATE        := TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24);
        v_last   PLS_INTEGER := EXTRACT(YEAR FROM v_today);
        v_year   NUMBER;
        v_asked  VARCHAR2(40);
        v_code   instrument.instrument_code%TYPE;
    BEGIN
        o_count := 0;
        IF p_paid_by IS NULL AND p_year IS NULL THEN
            RAISE_APPLICATION_ERROR(-20701, 'Choose who paid, or type the year.');
        END IF;
        IF p_paid_by NOT IN ('STSO', 'PIBG', 'School', 'Government', 'Gift', 'None') THEN
            RAISE_APPLICATION_ERROR(-20702, 'Choose who paid from the list.');
        END IF;
        IF p_year <> 'None' THEN
            v_year := CASE WHEN REGEXP_LIKE(p_year, '^[0-9]{4}$') THEN TO_NUMBER(p_year) END;
            IF v_year IS NULL OR v_year NOT BETWEEN 1950 AND v_last THEN
                RAISE_APPLICATION_ERROR(-20703, 'Type the year with four digits, from 1950 to ' || v_last || '.');
            END IF;
        END IF;

        LOOP
            v_asked := TRIM(SUBSTR(REGEXP_SUBSTR(p_codes, '[^,]+', 1, o_count + 1), 1, 40));
            EXIT WHEN v_asked IS NULL;
            BEGIN
                -- The lock lets two teachers who write about the same instrument take turns.
                SELECT instrument_code INTO v_code FROM instrument
                 WHERE UPPER(instrument_code) = UPPER(v_asked) FOR UPDATE;
            EXCEPTION
                WHEN NO_DATA_FOUND THEN
                    RAISE_APPLICATION_ERROR(-20704, v_asked || ' is not in the instrument list. Nothing was saved.');
            END;
            MERGE INTO instrument_origin o
            USING (SELECT v_code AS code FROM dual) n ON (o.instrument_code = n.code)
             WHEN MATCHED THEN UPDATE
              SET o.paid_by  = CASE WHEN p_paid_by IS NULL THEN o.paid_by ELSE NULLIF(p_paid_by, 'None') END,
                  o.came_in  = CASE WHEN p_year IS NULL THEN o.came_in ELSE v_year END,
                  o.noted_on = v_today,
                  o.noted_by = p_by
             WHEN NOT MATCHED THEN INSERT (instrument_code, paid_by, came_in, noted_on, noted_by)
             VALUES (n.code, NULLIF(p_paid_by, 'None'), v_year, v_today, p_by);
            o_count := o_count + 1;
        END LOOP;
        IF o_count = 0 THEN
            RAISE_APPLICATION_ERROR(-20705, 'Tick the instruments first.');
        END IF;
        DELETE FROM instrument_origin WHERE paid_by IS NULL AND came_in IS NULL;
    END note_origin;

    -- ------------------------------------------------------------------
    -- teacher_ajax
    -- ------------------------------------------------------------------
    PROCEDURE teacher_ajax IS
        v_user     VARCHAR2(255) := SYS_CONTEXT('APEX$SESSION', 'APP_USER');
        v_job      VARCHAR2(80)  := SUBSTR(apex_application.g_x01, 1, 20);
        v_teacher  NUMBER;
        v_by       teacher.full_name%TYPE;
        v_msg      VARCHAR2(400);
        v_n        PLS_INTEGER;
        v_cur      SYS_REFCURSOR;
    BEGIN
        -- the same guard as the other teacher_ajax procedures
        IF NVL(apex_application.g_flow_id, 0) <> 166554 OR NVL(apex_application.g_flow_step_id, 0) <> 1
           OR v_user IS NULL OR NOT apex_authentication.is_authenticated THEN
            RAISE_APPLICATION_ERROR(-20705, 'Teachers app sign-in required.');
        END IF;

        IF v_job = 'asset_list' THEN
            apex_json.open_object;
            apex_json.write('ok', TRUE);
            OPEN v_cur FOR
                SELECT i.instrument_code AS "code", s.section_name AS "section", i.brand AS "brand",
                       i.serial_no AS "serial_no", i.price_rm AS "price_rm", i.condition_grade AS "condition",
                       i.remark AS "remark", o.paid_by AS "paid_by", o.came_in AS "came_in"
                  FROM instrument i
                  JOIN section s ON s.section_id = i.section_id
                  LEFT JOIN instrument_origin o ON o.instrument_code = i.instrument_code
                 ORDER BY s.section_name, LENGTH(i.instrument_code), i.instrument_code;
            apex_json.write('items', v_cur);
            apex_json.close_object;

        ELSIF v_job = 'asset_note' THEN
            -- The teacher's name goes on every record, as on the To do list.
            v_teacher := stso_todo.current_teacher;
            IF v_teacher IS NULL THEN
                v_teacher := TO_NUMBER(apex_application.g_x05 DEFAULT NULL ON CONVERSION ERROR);
            END IF;
            SELECT MAX(full_name) INTO v_by FROM teacher WHERE teacher_id = v_teacher;
            IF v_by IS NULL THEN
                RAISE_APPLICATION_ERROR(-20101, 'Choose which teacher you are first.');
            END IF;
            note_origin(apex_application.g_x03, SUBSTR(apex_application.g_x04, 1, 20),
                        SUBSTR(TRIM(apex_application.g_x06), 1, 20), v_by, v_n);
            COMMIT;
            v_msg := 'Saved for ' || CASE WHEN v_n = 1 THEN TRIM(REPLACE(apex_application.g_x03, ',')) ELSE v_n || ' instruments' END || '.';
            apex_json.open_object;
            apex_json.write('ok', TRUE);
            apex_json.write('message', v_msg);
            apex_json.close_object;

        ELSE
            RAISE_APPLICATION_ERROR(-20705, 'Unknown job.');
        END IF;
    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK;
            v_msg := stso_todo.friendly(SQLCODE, SQLERRM);
            apex_json.open_object;
            apex_json.write('ok', FALSE);
            apex_json.write('message', v_msg);
            apex_json.close_object;
    END teacher_ajax;

END stso_assets;~');
    run(58, 'PACKAGE BODY', 'STSO_ASSETS');

    part('28_real_lists.sql', 'students and instruments from a list');
    add(q'~DECLARE
    v_n PLS_INTEGER := 0;
BEGIN
    FOR c IN (SELECT column_name
                FROM user_tab_columns
               WHERE table_name = 'MEMBER' AND column_name IN ('IC_NO', 'PHONE_NO') AND nullable = 'N') LOOP
        EXECUTE IMMEDIATE 'ALTER TABLE member MODIFY (' || c.column_name || ' NULL)';
        v_n := v_n + 1;
    END LOOP;
    IF v_n > 0 THEN
        DBMS_OUTPUT.PUT_LINE('A member needs no IC number and no phone number any more.');
        BEGIN
            DBMS_UTILITY.COMPILE_SCHEMA(SYS_CONTEXT('USERENV', 'CURRENT_SCHEMA'), compile_all => FALSE);   -- what reads these columns, now instead of at the next click
        EXCEPTION
            WHEN OTHERS THEN NULL;   -- Oracle does it by itself later
        END;
    END IF;
END;~');
    run(24);
    add(q'~CREATE OR REPLACE PACKAGE stso_lists AS

    c_most  CONSTANT PLS_INTEGER := 500;   -- rows at once

    -- What becomes of one row of a list. state:
    --   new    it is added
    --   there  the database has it already, or it stands on this list twice
    --   look   a student with this name is in another class: nothing happens
    --   bad    it cannot be read
    -- why says it in words, when there is something to say. {7} in it means row 7 of
    -- the same list: the screen knows which line of the Excel file that is.
    TYPE t_line IS RECORD (
        state            VARCHAR2(5),
        why              VARCHAR2(300),
        full_name        member.full_name%TYPE,
        class_name       member.class_name%TYPE,
        section_id       section.section_id%TYPE,
        instrument_code  instrument.instrument_code%TYPE,
        brand            instrument.brand%TYPE,
        serial_no        instrument.serial_no%TYPE,
        price_rm         instrument.price_rm%TYPE,
        condition_grade  instrument.condition_grade%TYPE,
        remark           instrument.remark%TYPE
    );
    TYPE t_lines IS TABLE OF t_line INDEX BY PLS_INTEGER;

    -- Looks at a list and changes nothing. p_kind is 'students' or 'instruments',
    -- p_rows a JSON array with one array for each row, p_count how many rows there are:
    --   students     [name, class, section]
    --   instruments  [code, section, brand, serial number, price, condition, remark]
    FUNCTION judge (p_kind IN VARCHAR2, p_rows IN CLOB, p_count IN NUMBER) RETURN t_lines;

    -- Adds the rows that are new: all of them, or none. p_new is how many the teacher
    -- saw before pressing the button; another number means that something changed since.
    -- Does not commit.
    PROCEDURE add_new (p_kind IN VARCHAR2, p_rows IN CLOB, p_count IN NUMBER, p_new IN NUMBER, o_added OUT PLS_INTEGER);

    -- the jobs list_start, list_check and list_save of TODO_ACTION, called by stso_todo.ajax
    PROCEDURE teacher_ajax;

END stso_lists;~');
    run(44, 'PACKAGE', 'STSO_LISTS');
    add(q'~CREATE OR REPLACE PACKAGE BODY stso_lists AS

    TYPE t_words IS TABLE OF VARCHAR2(400) INDEX BY VARCHAR2(400);
    TYPE t_ids   IS TABLE OF NUMBER        INDEX BY VARCHAR2(400);

    -- What a brand says when the list has none. The column cannot be empty.
    c_no_brand  CONSTANT VARCHAR2(20) := 'Not known';

    c_broken    CONSTANT VARCHAR2(80) := 'The list did not arrive in one piece. Paste it again.';

    -- Only for comparing: "Siti Aisyah bte. Ali" and "SITI  AISYAH BTE ALI" are one student,
    -- "5 Bestari" and "5BESTARI" one class, "Double Bass" and "double-bass" one section.
    FUNCTION plain (p_text IN VARCHAR2) RETURN VARCHAR2 IS
        c_signs CONSTANT VARCHAR2(100) := ' .,;:''"`()/\@_-' || UNISTR('\2018\2019\201C\201D\2013\2014\00A0');
    BEGIN
        RETURN NVL(SUBSTRB(TRANSLATE(UPPER(p_text), '*' || c_signs, '*'), 1, 400), '?');
    END plain;

    -- Only for comparing: "Violin 01", "VIOLIN-1" and "violin1" are one instrument. "1-2" and "12" are two.
    FUNCTION plain_code (p_code IN VARCHAR2) RETURN VARCHAR2 IS
        v VARCHAR2(400) := REGEXP_REPLACE(UPPER(SUBSTRB(p_code, 1, 100)), '[ ._/-]+', '-');
    BEGIN
        v := REGEXP_REPLACE(v, '([^0-9])-', '\1');
        v := REGEXP_REPLACE(v, '-([^0-9]|$)', '\1');
        RETURN NVL(REGEXP_REPLACE(v, '(^|[^0-9])0+([0-9])', '\1\2'), '?');
    END plain_code;

    -- A cell as it is kept: clean text, and nothing for "-", "n/a" and "tiada".
    FUNCTION cell (p_text IN VARCHAR2) RETURN VARCHAR2 IS
        v VARCHAR2(1600) := stso_secure.plain_text(p_text, 400);
    BEGIN
        RETURN CASE WHEN UPPER(v) IN ('-', '--', UNISTR('\2013'), UNISTR('\2014'), 'N/A', 'NA', 'NIL', 'NONE', 'NULL', 'TIADA') THEN NULL ELSE v END;
    END cell;

    FUNCTION judge (p_kind IN VARCHAR2, p_rows IN CLOB, p_count IN NUMBER) RETURN t_lines IS
        v_lines     t_lines;
        v_one       t_line;
        v_empty     t_line;
        v_sections  t_ids;     -- its name -> its number
        v_there     t_words;   -- a student or a code -> what the database has, or {7} for row 7 of this list
        v_names     t_words;   -- a name -> the class
        v_serials   t_words;   -- a serial number -> the code, or {7}

        -- Sets v_one for one student
        PROCEDURE one_student (p_n IN PLS_INTEGER, p_name IN VARCHAR2, p_class IN VARCHAR2, p_section IN VARCHAR2) IS
            v_key VARCHAR2(810) := plain(p_name) || '|' || plain(p_class);
        BEGIN
            v_one.why := CASE
                WHEN p_name IS NULL THEN 'There is no name.'
                -- an IC or phone number, an email, a formula, a class, the numbers in front of the names
                WHEN REGEXP_LIKE(p_name, '[0-9]{4}|[^ ]@[^ ]+[.][A-Za-z]{2}|^[=+#0-9-]|^[0-9 .,/()-]+$') OR LENGTH(plain(p_name)) < 2 THEN 'This is not a name.'
                WHEN LENGTHB(p_name) > 80 THEN 'The name is too long.'
                WHEN p_class IS NULL THEN 'There is no class.'
                WHEN REGEXP_LIKE(p_class, '[0-9]{5}|@|^[=+#-]') THEN 'This is not a class.'
                WHEN LENGTHB(p_class) > 20 THEN 'The class is too long.'
                WHEN p_section IS NULL THEN 'There is no section.'
                WHEN NOT v_sections.EXISTS(plain(p_section)) THEN 'There is no section ' || SUBSTR(p_section, 1, 40) || '.'
            END;
            IF v_one.why IS NOT NULL THEN
                v_one.state := 'bad';
            ELSIF v_there.EXISTS(v_key) THEN
                v_one.state := 'there';
                v_one.why := CASE
                    WHEN v_there(v_key) LIKE '{%' THEN 'The same student is on line ' || v_there(v_key) || '.'
                    WHEN plain(v_there(v_key)) <> plain(p_section) THEN 'Is here in the section ' || v_there(v_key) || '.'
                END;
            ELSIF v_names.EXISTS(plain(p_name)) THEN
                v_one.state := 'look';
                v_one.why := 'Somebody with this name is in ' || v_names(plain(p_name)) || ' already.';
            ELSE
                v_one.state      := 'new';
                v_one.full_name  := p_name;
                v_one.class_name := p_class;
                v_one.section_id := v_sections(plain(p_section));
                v_there(v_key)   := '{' || p_n || '}';
            END IF;
        END one_student;

        -- Sets v_one for one instrument
        PROCEDURE one_instrument (p_n IN PLS_INTEGER, p_code IN VARCHAR2, p_section IN VARCHAR2, p_brand IN VARCHAR2, p_serial IN VARCHAR2,
                                  p_price IN VARCHAR2, p_condition IN VARCHAR2, p_remark IN VARCHAR2) IS
            v_key     VARCHAR2(400) := plain_code(p_code);
            v_serial  VARCHAR2(400) := SUBSTRB(UPPER(p_serial), 1, 400);
            v_is      VARCHAR2(400) := SUBSTRB(NVL(p_brand, c_no_brand), 1, 100) || CASE WHEN p_serial IS NOT NULL THEN ', ' || SUBSTRB(p_serial, 1, 100) END;
        BEGIN
            v_one.why := CASE
                WHEN p_code IS NULL THEN 'There is no code.'
                WHEN NOT REGEXP_LIKE(p_code, '^[A-Za-z0-9][A-Za-z0-9 ._/-]*$') THEN 'A code has only letters, numbers, spaces and - . / _'
                WHEN LENGTHB(p_code) > 20 THEN 'The code is too long.'
                WHEN p_section IS NULL THEN 'There is no section.'
                WHEN NOT v_sections.EXISTS(plain(p_section)) THEN 'There is no section ' || SUBSTR(p_section, 1, 40) || '.'
                WHEN LENGTHB(p_brand) > 40 THEN 'The brand is too long.'
                WHEN LENGTHB(p_serial) > 40 THEN 'The serial number is too long.'
                WHEN LENGTHB(p_remark) > 200 THEN 'The remark is too long.'
                WHEN p_price IS NULL THEN 'There is no price.'
                WHEN NOT REGEXP_LIKE(p_price, '^[0-9]{1,7}([.][0-9]{1,2})?$') THEN 'The price is not a number.'
                WHEN REGEXP_LIKE(p_price, '^[0.]+$') THEN 'The price is 0.'
                WHEN NVL(p_condition, 'Good') NOT IN ('Good', 'Fair', 'Damaged', 'Written Off') THEN 'The condition is not Good, Fair, Damaged or Written Off.'
            END;
            IF v_one.why IS NOT NULL THEN
                v_one.state := 'bad';
            ELSIF v_there.EXISTS(v_key) AND v_there(v_key) LIKE '{%' THEN
                v_one.state := 'bad';
                v_one.why := 'The same code is on line ' || v_there(v_key) || '.';
            ELSIF v_there.EXISTS(v_key) THEN
                v_one.state := 'there';
                v_one.why := CASE WHEN plain(v_there(v_key)) <> plain(v_is) THEN 'Is here as ' || v_there(v_key) || '.' END;
            ELSIF p_serial IS NOT NULL AND v_serials.EXISTS(v_serial) THEN
                v_one.state := 'bad';
                v_one.why := CASE
                    WHEN v_serials(v_serial) LIKE '{%' THEN 'The same serial number is on line ' || v_serials(v_serial) || '.'
                    ELSE 'The serial number belongs to ' || v_serials(v_serial) || '.'
                END;
            ELSE
                v_one.state           := 'new';
                v_one.instrument_code := p_code;
                v_one.section_id      := v_sections(plain(p_section));
                v_one.brand           := NVL(p_brand, c_no_brand);
                v_one.serial_no       := p_serial;
                v_one.price_rm        := TO_NUMBER(p_price, '9999999D99', 'NLS_NUMERIC_CHARACTERS=''.,''');
                v_one.condition_grade := NVL(p_condition, 'Good');
                v_one.remark          := p_remark;
                v_there(v_key)        := '{' || p_n || '}';
                IF p_serial IS NOT NULL THEN
                    v_serials(v_serial) := '{' || p_n || '}';
                END IF;
            END IF;
        END one_instrument;
    BEGIN
        IF p_kind IS NULL OR p_kind NOT IN ('students', 'instruments') THEN
            RAISE_APPLICATION_ERROR(-20901, 'Choose students or instruments first.');
        END IF;
        IF p_count > c_most THEN
            RAISE_APPLICATION_ERROR(-20902, 'That is too much at once. Paste at most ' || c_most || ' lines, and the rest afterwards.');
        END IF;

        FOR s IN (SELECT section_id, section_name FROM section) LOOP
            v_sections(plain(s.section_name)) := s.section_id;
        END LOOP;
        IF p_kind = 'students' THEN
            FOR m IN (SELECT m.full_name, m.class_name, s.section_name FROM member m JOIN section s ON s.section_id = m.section_id) LOOP
                v_there(plain(m.full_name) || '|' || plain(m.class_name)) := m.section_name;
                v_names(plain(m.full_name)) := m.class_name;
            END LOOP;
        ELSE
            FOR i IN (SELECT instrument_code, brand, serial_no FROM instrument) LOOP
                v_there(plain_code(i.instrument_code)) := i.brand || CASE WHEN i.serial_no IS NOT NULL THEN ', ' || i.serial_no END;
                IF i.serial_no IS NOT NULL THEN
                    v_serials(UPPER(i.serial_no)) := i.instrument_code;
                END IF;
            END LOOP;
        END IF;

        FOR r IN (SELECT f.n, f.c1, f.c2, f.c3, f.c4, f.c5, f.c6, f.c7
                    FROM JSON_TABLE(p_rows, '$[*]'
                             COLUMNS (n  FOR ORDINALITY,
                                      c1 VARCHAR2(4000) PATH '$[0]',
                                      c2 VARCHAR2(4000) PATH '$[1]',
                                      c3 VARCHAR2(4000) PATH '$[2]',
                                      c4 VARCHAR2(4000) PATH '$[3]',
                                      c5 VARCHAR2(4000) PATH '$[4]',
                                      c6 VARCHAR2(4000) PATH '$[5]',
                                      c7 VARCHAR2(4000) PATH '$[6]')) f
                   ORDER BY f.n) LOOP
            EXIT WHEN r.n > c_most;
            v_one := v_empty;
            IF p_kind = 'students' THEN
                one_student(r.n, cell(r.c1), cell(r.c2), cell(r.c3));
            ELSE
                one_instrument(r.n, cell(r.c1), cell(r.c2), cell(r.c3), cell(r.c4), cell(r.c5), cell(r.c6), cell(r.c7));
            END IF;
            v_lines(r.n) := v_one;
        END LOOP;
        -- A list that lost its end on the way must not look like a short one.
        IF v_lines.COUNT = 0 OR v_lines.COUNT <> NVL(p_count, 0) THEN
            RAISE_APPLICATION_ERROR(-20903, c_broken);
        END IF;
        RETURN v_lines;
    EXCEPTION
        WHEN OTHERS THEN
            IF SQLCODE BETWEEN -40699 AND -40400 THEN   -- no JSON: cut off in the middle of a row
                RAISE_APPLICATION_ERROR(-20903, c_broken);
            END IF;
            RAISE;
    END judge;

    PROCEDURE add_new (p_kind IN VARCHAR2, p_rows IN CLOB, p_count IN NUMBER, p_new IN NUMBER, o_added OUT PLS_INTEGER) IS
        v_lines  t_lines;
        v_n      PLS_INTEGER := 0;
    BEGIN
        o_added := 0;
        -- One list at a time. Somebody who saves the same list at this moment waits here,
        -- and then finds the rows of the first one in the table.
        FOR s IN (SELECT section_id FROM section ORDER BY section_id FOR UPDATE) LOOP
            NULL;
        END LOOP;
        v_lines := judge(p_kind, p_rows, p_count);
        FOR i IN 1 .. v_lines.COUNT LOOP
            IF v_lines(i).state = 'new' THEN
                v_n := v_n + 1;
            END IF;
        END LOOP;
        IF v_n <> NVL(p_new, -1) THEN
            RAISE_APPLICATION_ERROR(-20904, 'Something changed in the meantime, so nothing was added. Look at the list again.');
        END IF;
        IF v_n = 0 THEN
            RAISE_APPLICATION_ERROR(-20905, 'There is nothing new on this list.');
        END IF;
        FOR i IN 1 .. v_lines.COUNT LOOP
            IF v_lines(i).state = 'new' AND p_kind = 'students' THEN
                INSERT INTO member (full_name, class_name, section_id)
                VALUES (v_lines(i).full_name, v_lines(i).class_name, v_lines(i).section_id);
                o_added := o_added + 1;
            ELSIF v_lines(i).state = 'new' THEN
                INSERT INTO instrument (instrument_code, section_id, brand, serial_no, price_rm, condition_grade, remark)
                VALUES (v_lines(i).instrument_code, v_lines(i).section_id, v_lines(i).brand, v_lines(i).serial_no,
                        v_lines(i).price_rm, v_lines(i).condition_grade, v_lines(i).remark);
                o_added := o_added + 1;
            END IF;
        END LOOP;
    END add_new;

    -- ------------------------------------------------------------------
    -- teacher_ajax. x02 students or instruments, x03 x07 x08 x09 the rows (each a piece of
    -- the JSON array, cut between two rows and without the brackets), x06 how many rows,
    -- x04 how many new ones the teacher saw.
    -- ------------------------------------------------------------------
    PROCEDURE teacher_ajax IS
        v_user   VARCHAR2(255) := SYS_CONTEXT('APEX$SESSION', 'APP_USER');
        v_job    VARCHAR2(80)  := SUBSTR(apex_application.g_x01, 1, 20);
        v_kind   VARCHAR2(80)  := SUBSTR(apex_application.g_x02, 1, 20);
        v_count  NUMBER := TO_NUMBER(apex_application.g_x06 DEFAULT NULL ON CONVERSION ERROR);
        v_rows   CLOB;
        v_lines  t_lines;
        v_msg    VARCHAR2(400);
        v_n      PLS_INTEGER := 0;
        v_m      PLS_INTEGER := 0;

        PROCEDURE piece (p_text IN VARCHAR2) IS
        BEGIN
            IF p_text IS NOT NULL THEN
                v_rows := v_rows || CASE WHEN v_rows IS NULL THEN '[' ELSE ',' END || p_text;
            END IF;
        END piece;

        FUNCTION all_rows RETURN CLOB IS
        BEGIN
            v_rows := NULL;
            piece(apex_application.g_x03);
            piece(apex_application.g_x07);
            piece(apex_application.g_x08);
            piece(apex_application.g_x09);
            RETURN v_rows || ']';
        END all_rows;
    BEGIN
        -- the same guard as the other teacher_ajax procedures
        IF NVL(apex_application.g_flow_id, 0) <> 166554 OR NVL(apex_application.g_flow_step_id, 0) <> 1
           OR v_user IS NULL OR NOT apex_authentication.is_authenticated THEN
            RAISE_APPLICATION_ERROR(-20906, 'Teachers app sign-in required.');
        END IF;

        IF v_job = 'list_start' THEN
            SELECT COUNT(*) INTO v_n FROM member;
            SELECT COUNT(*) INTO v_m FROM instrument;
            apex_json.open_object;
            apex_json.write('ok', TRUE);
            apex_json.write('students', v_n);
            apex_json.write('instruments', v_m);
            apex_json.open_array('sections');
            FOR s IN (SELECT section_name FROM section ORDER BY section_name) LOOP
                apex_json.write(s.section_name);
            END LOOP;
            apex_json.close_array;
            apex_json.close_object;

        ELSIF v_job = 'list_check' THEN
            v_lines := judge(v_kind, all_rows, v_count);
            apex_json.open_object;
            apex_json.write('ok', TRUE);
            apex_json.open_array('rows');   -- only those that are not added
            FOR i IN 1 .. v_lines.COUNT LOOP
                IF v_lines(i).state = 'new' THEN
                    v_n := v_n + 1;
                ELSE
                    apex_json.open_object;
                    apex_json.write('n', i);
                    apex_json.write('state', v_lines(i).state);
                    apex_json.write('why', v_lines(i).why);
                    apex_json.close_object;
                END IF;
            END LOOP;
            apex_json.close_array;
            apex_json.write('new', v_n);
            apex_json.close_object;

        ELSIF v_job = 'list_save' THEN
            add_new(v_kind, all_rows, v_count, TO_NUMBER(apex_application.g_x04 DEFAULT NULL ON CONVERSION ERROR), v_n);
            COMMIT;
            v_msg := v_n || ' ' || CASE WHEN v_n = 1 THEN RTRIM(v_kind, 's') ELSE v_kind END || ' added.';
            apex_json.open_object;
            apex_json.write('ok', TRUE);
            apex_json.write('message', v_msg);
            apex_json.write('added', v_n);
            apex_json.close_object;

        ELSE
            RAISE_APPLICATION_ERROR(-20906, 'Unknown job.');
        END IF;
    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK;
            v_msg := stso_todo.friendly(SQLCODE, SQLERRM);
            apex_json.open_object;
            apex_json.write('ok', FALSE);
            apex_json.write('message', v_msg);
            apex_json.close_object;
    END teacher_ajax;

END stso_lists;~');
    run(87, 'PACKAGE BODY', 'STSO_LISTS');

    part('26_emails.sql', 'emails to students, switched off');
    add(q'^DECLARE
    v_n PLS_INTEGER;

    FUNCTION missing (p_name IN VARCHAR2) RETURN BOOLEAN IS
        v_found PLS_INTEGER;
    BEGIN
        SELECT COUNT(*) INTO v_found FROM user_objects WHERE object_name = p_name;
        RETURN v_found = 0;
    END missing;
BEGIN
    IF missing('MEMBER_ACCOUNT') THEN
        RAISE_APPLICATION_ERROR(-20850, 'Run 13_student_login.sql first. Emails go to the address that a student signs in with.');
    END IF;

    IF missing('MAIL_SETTING') THEN
        EXECUTE IMMEDIATE q'~
CREATE TABLE mail_setting (
    setting_id    NUMBER(1)      DEFAULT 1 NOT NULL,
    is_on         CHAR(1)        DEFAULT 'N' NOT NULL,
    from_name     VARCHAR2(60),
    from_address  VARCHAR2(100)  NOT NULL,
    reply_to      VARCHAR2(100),
    last_daily    DATE,
    changed_on    DATE,
    changed_by    VARCHAR2(80),
    CONSTRAINT pk_mail_setting  PRIMARY KEY (setting_id),
    CONSTRAINT ck_mail_one_line CHECK (setting_id = 1),
    CONSTRAINT ck_mail_is_on    CHECK (is_on IN ('Y', 'N'))
)~';
        -- The address that oracleapex.com itself sends from
        EXECUTE IMMEDIATE q'~
INSERT INTO mail_setting (from_name, from_address)
VALUES ('Sam Tet Symphony Orchestra', 'dbtools-apexext-noreply@oracleapex.com')~';
        COMMIT;
    END IF;

    -- once_key: what makes an email the only one of its kind, for example approved:57
    IF missing('MAIL_OUT') THEN
        EXECUTE IMMEDIATE q'~
CREATE TABLE mail_out (
    mail_id    NUMBER(10)     GENERATED BY DEFAULT ON NULL AS IDENTITY,
    kind       VARCHAR2(10)   NOT NULL,
    member_id  NUMBER(6),
    loan_id    NUMBER(8),
    for_date   DATE,
    once_key   VARCHAR2(60)   NOT NULL,
    made_on    DATE           NOT NULL,
    state      VARCHAR2(8)    DEFAULT 'waiting' NOT NULL,
    next_try   DATE           NOT NULL,
    tries      NUMBER(2)      DEFAULT 0 NOT NULL,
    given_on   DATE,
    apex_id    NUMBER,
    problem    VARCHAR2(400),
    CONSTRAINT pk_mail_out        PRIMARY KEY (mail_id),
    CONSTRAINT uq_mail_out_once   UNIQUE (once_key),
    CONSTRAINT ck_mail_out_kind   CHECK (kind IN ('welcome', 'password', 'received', 'approved', 'declined', 'lapsed',
                                                  'receipt', 'due', 'late', 'returned', 'test')),
    CONSTRAINT ck_mail_out_state  CHECK (state IN ('waiting', 'given', 'sent', 'failed', 'dropped')),
    CONSTRAINT ck_mail_out_member CHECK (member_id IS NOT NULL OR kind = 'test'),
    CONSTRAINT fk_mail_out_member FOREIGN KEY (member_id) REFERENCES member (member_id) ON DELETE CASCADE,
    CONSTRAINT fk_mail_out_loan   FOREIGN KEY (loan_id)   REFERENCES loan (loan_id)     ON DELETE CASCADE
)~';
        EXECUTE IMMEDIATE 'CREATE INDEX ix_mail_out_state ON mail_out (state, next_try)';
    END IF;

    -- An outbox from before 'lapsed' was one of the kinds
    SELECT COUNT(*) INTO v_n FROM user_constraints
     WHERE constraint_name = 'CK_MAIL_OUT_KIND' AND search_condition_vc LIKE '%''lapsed''%';
    IF v_n = 0 THEN
        EXECUTE IMMEDIATE 'ALTER TABLE mail_out DROP CONSTRAINT ck_mail_out_kind';
        EXECUTE IMMEDIATE q'~
ALTER TABLE mail_out ADD CONSTRAINT ck_mail_out_kind
    CHECK (kind IN ('welcome', 'password', 'received', 'approved', 'declined', 'lapsed', 'receipt', 'due', 'late', 'returned', 'test'))~';
    END IF;
END;^');
    run(26);
    add(q'~CREATE OR REPLACE PACKAGE stso_mail AS

    -- 'Y' when emails are switched on. The website tells the student (me/data).
    FUNCTION is_on RETURN VARCHAR2;

    -- These three queue an email in the transaction of what it is about, and never fail:
    -- the triggers on LOAN and PAYMENT_PROOF, and stso_auth.change_password.
    PROCEDURE loan_changed     (p_loan_id IN NUMBER, p_member_id IN NUMBER, p_old IN VARCHAR2, p_new IN VARCHAR2);
    PROCEDURE receipt_refused  (p_loan_id IN NUMBER, p_member_id IN NUMBER, p_revision IN NUMBER);
    PROCEDURE password_changed (p_member_id IN NUMBER, p_first IN VARCHAR2);

    -- The reminders that are due on this day. Each goes out once, also when a day was missed.
    PROCEDURE queue_reminders (p_today IN DATE);

    -- Sends what waits, and on the first call after 8 in the morning the reminders of the
    -- day. Saved at once, in a transaction of its own. Never fails.
    PROCEDURE work (p_max IN PLS_INTEGER DEFAULT 5);

    -- One email of the outbox as it would go out now. o_to is NULL when it no longer makes sense.
    PROCEDURE compose (p_mail_id IN NUMBER, o_to OUT VARCHAR2, o_subject OUT VARCHAR2, o_text OUT VARCHAR2, o_html OUT VARCHAR2);
    -- The same email about somebody made up
    PROCEDURE sample  (p_kind IN VARCHAR2, o_subject OUT VARCHAR2, o_text OUT VARCHAR2, o_html OUT VARCHAR2);

    -- "Lim Jia Hui" -> "Jia Hui", as on the website (web/js/pages/home.js)
    FUNCTION first_name (p_full IN VARCHAR2) RETURN VARCHAR2;
    -- The last Monday to Friday on or before a day
    FUNCTION school_day (p_day IN DATE) RETURN DATE;

    -- the jobs mail_* of TODO_ACTION, called by stso_todo.ajax
    PROCEDURE teacher_ajax;

END stso_mail;~');
    run(103, 'PACKAGE', 'STSO_MAIL');
    add(q'~CREATE OR REPLACE PACKAGE BODY stso_mail AS

    c_site      CONSTANT VARCHAR2(60) := 'https://stso-inventory.vercel.app/';
    c_office    CONSTANT VARCHAR2(20) := '05-254 5457';
    c_a_day     CONSTANT PLS_INTEGER  := 300;   -- for everybody together: the hosting has a limit of its own
    c_a_student CONSTANT PLS_INTEGER  := 8;     -- for one student, and as many about passwords, which must never be crowded out
    c_tests     CONSTANT PLS_INTEGER  := 20;
    c_tries     CONSTANT PLS_INTEGER  := 5;
    c_too_old   CONSTANT PLS_INTEGER  := 3;     -- days. Later than that, an email only confuses.
    c_keep_days CONSTANT PLS_INTEGER  := 365;

    c_nl    CONSTANT VARCHAR2(2)   := CHR(13) || CHR(10);
    c_font  CONSTANT VARCHAR2(120) := 'font-family:-apple-system,BlinkMacSystemFont,''Segoe UI'',Roboto,Helvetica,Arial,sans-serif;';
    c_table CONSTANT VARCHAR2(80)  := '<table role="presentation" cellpadding="0" cellspacing="0" border="0"';
    g_html  VARCHAR2(32767);   -- the email that is being written, and the same as plain text
    g_text  VARCHAR2(32767);

    -- What an email can say. Which of it is filled depends on the kind.
    TYPE t_mail IS RECORD (
        kind          VARCHAR2(10),
        name          VARCHAR2(80),    -- the first name
        loan_id       NUMBER,
        code1         VARCHAR2(20),
        code2         VARCHAR2(20),    -- BR6: never more than two
        today         DATE,
        at_time       DATE,            -- when a password was changed
        asked_on      DATE,
        due           DATE,
        taken_on      DATE,
        back_on       DATE,
        fee           NUMBER,
        paid_on       DATE,
        needs_parent  BOOLEAN DEFAULT FALSE,
        reason        VARCHAR2(400)    -- what the teacher wrote
    );

    FUNCTION now_myt RETURN DATE IS
    BEGIN
        RETURN CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24;
    END now_myt;

    FUNCTION is_on RETURN VARCHAR2 IS
        v_on mail_setting.is_on%TYPE;
    BEGIN
        SELECT MAX(is_on) INTO v_on FROM mail_setting WHERE setting_id = 1;
        RETURN NVL(v_on, 'N');
    END is_on;

    FUNCTION school_day (p_day IN DATE) RETURN DATE IS
        v_after_monday PLS_INTEGER := MOD(TRUNC(p_day) - DATE '2000-01-03', 7);   -- that was a Monday
    BEGIN
        RETURN TRUNC(p_day) - GREATEST(v_after_monday - 4, 0);
    END school_day;

    FUNCTION first_name (p_full IN VARCHAR2) RETURN VARCHAR2 IS
        c_surnames CONSTANT VARCHAR2(700) := ' ang au chan chang chew chia chin chong choo choong chow chua chuah fong foo gan goh heng ho hong hoo khoo koh kok kong '
            || 'lai lam lau law lee leong liew lim ling loh loke low lu mah ng ong pang phang poh quek seah see sim siew soh soo tai tan tang tay teh teng '
            || 'teo teoh tey toh tong wee wong woo yap yee yeo yeoh yew yong yu ';
        v_full VARCHAR2(200) := TRIM(REGEXP_REPLACE(SUBSTR(p_full, 1, 200), '[[:space:]]+', ' '));
        v_n    PLS_INTEGER   := NVL(REGEXP_COUNT(v_full, '[^ ]+'), 0);
        v_name VARCHAR2(200);

        FUNCTION word (p_k IN PLS_INTEGER) RETURN VARCHAR2 IS
        BEGIN
            RETURN REGEXP_SUBSTR(v_full, '[^ ]+', 1, p_k);
        END word;
    BEGIN
        FOR k IN 2 .. v_n LOOP
            IF LOWER(word(k)) IN ('bin', 'binti', 'bt', 'bte', 'a/l', 'a/p', 's/o', 'd/o', 'anak') THEN
                RETURN SUBSTR(word(1) || CASE WHEN k > 2 THEN ' ' || word(2) END, 1, 80);
            END IF;
        END LOOP;
        v_name := CASE WHEN v_n >= 3 AND INSTR(c_surnames, ' ' || LOWER(word(1)) || ' ') > 0
                       THEN SUBSTR(v_full, INSTR(v_full, ' ') + 1) ELSE word(1) END;
        RETURN SUBSTR(v_name, 1, 80);
    END first_name;

    -- =================================================================
    -- What an email looks like. Mail programs know little CSS, so this is made of
    -- tables with the style on every cell. A line must stay shorter than 998 characters.
    -- =================================================================
    FUNCTION esc (p IN VARCHAR2) RETURN VARCHAR2 IS
    BEGIN
        RETURN apex_escape.html(p);
    END esc;

    PROCEDURE h (p IN VARCHAR2) IS
    BEGIN
        g_html := g_html || p || c_nl;
    END h;

    PROCEDURE t (p IN VARCHAR2 DEFAULT NULL) IS
    BEGIN
        g_text := g_text || p || c_nl;
    END t;

    FUNCTION long_date (p IN DATE) RETURN VARCHAR2 IS   -- 31 March 2027
    BEGIN
        RETURN TO_CHAR(p, 'FMDD Month YYYY', 'NLS_DATE_LANGUAGE=ENGLISH');
    END long_date;

    FUNCTION day_date (p IN DATE) RETURN VARCHAR2 IS    -- Wednesday, 31 March 2027
    BEGIN
        RETURN TO_CHAR(p, 'FMDay, DD Month YYYY', 'NLS_DATE_LANGUAGE=ENGLISH');
    END day_date;

    FUNCTION rm (p IN NUMBER) RETURN VARCHAR2 IS        -- NULL when no rate covers the loan
    BEGIN
        IF p IS NULL THEN
            RETURN NULL;
        END IF;
        RETURN 'RM' || TO_CHAR(p, CASE WHEN p = TRUNC(p) THEN 'FM99990' ELSE 'FM99990D00' END, 'NLS_NUMERIC_CHARACTERS=''.,''');
    END rm;

    PROCEDURE headline (p IN VARCHAR2) IS
    BEGIN
        h('<h1 class="h1 ink" style="margin:0 0 14px;font-size:32px;line-height:38px;font-weight:800;letter-spacing:-0.01em;color:#000000;">' || esc(p) || '</h1>');
        t(p);
        t;
    END headline;

    PROCEDURE para (p IN VARCHAR2) IS
    BEGIN
        h('<p class="ink" style="margin:0 0 16px;font-size:17px;line-height:26px;color:#000000;">' || esc(p) || '</p>');
        t(p);
        t;
    END para;

    PROCEDURE small (p IN VARCHAR2) IS
    BEGIN
        h('<p class="soft" style="margin:0 0 16px;font-size:16px;line-height:24px;color:#53534d;">' || esc(p) || '</p>');
        t(p);
        t;
    END small;

    -- What the teacher wrote
    PROCEDURE quote (p IN VARCHAR2) IS
    BEGIN
        h('<p class="ink" style="margin:0 0 16px;padding:2px 0 2px 16px;border-left:4px solid #ffc629;font-size:17px;line-height:26px;color:#000000;">' || esc(p) || '</p>');
        t('"' || p || '"');
        t;
    END quote;

    PROCEDURE notice (p_bold IN VARCHAR2, p IN VARCHAR2) IS
    BEGIN
        h('<p style="margin:0 0 18px;padding:14px 18px;background-color:#ffefbf;border-radius:14px;font-size:17px;line-height:25px;color:#000000;"><b>'
          || esc(p_bold) || '</b> ' || esc(p) || '</p>');
        t(p_bold || ' ' || p);
        t;
    END notice;

    PROCEDURE rows_start IS
    BEGIN
        h(c_table || ' width="100%" style="margin:6px 0 24px;border-bottom:1px solid #dcdcd6;">');
    END rows_start;

    PROCEDURE fact (p_name IN VARCHAR2, p_value IN VARCHAR2) IS
    BEGIN
        h('<tr><td class="soft line" width="34%" valign="top" style="border-top:1px solid #dcdcd6;padding:11px 12px 11px 0;' || c_font
          || 'font-size:16px;line-height:24px;color:#53534d;">' || esc(p_name)
          || '</td><td class="ink line" valign="top" style="border-top:1px solid #dcdcd6;padding:11px 0;' || c_font
          || 'font-size:17px;line-height:24px;font-weight:700;color:#000000;">' || esc(p_value) || '</td></tr>');
        t(p_name || ': ' || p_value);
    END fact;

    PROCEDURE steps_start IS
    BEGIN
        h(c_table || ' width="100%" style="margin:0 0 10px;">');
    END steps_start;

    PROCEDURE step (p_no IN PLS_INTEGER, p_bold IN VARCHAR2, p IN VARCHAR2) IS
    BEGIN
        h('<tr><td width="32" valign="top" style="width:32px;padding:0 14px 16px 0;"><div class="seat" style="width:32px;height:32px;border-radius:16px;background-color:#000000;color:#ffffff;'
          || c_font || 'font-size:16px;line-height:32px;font-weight:800;text-align:center;">' || p_no || '</div></td>');
        h('<td class="ink" valign="top" style="padding:3px 0 16px;' || c_font || 'font-size:17px;line-height:25px;color:#000000;"><b>' || esc(p_bold)
          || '</b><br><span class="soft" style="color:#53534d;">' || esc(p) || '</span></td></tr>');
        t(p_no || '. ' || p_bold || '. ' || p);
    END step;

    PROCEDURE rows_end IS   -- of facts and of steps
    BEGIN
        h('</table>');
        t;
    END rows_end;

    PROCEDURE button (p IN VARCHAR2, p_page IN VARCHAR2) IS
    BEGIN
        h(c_table || ' style="margin:8px 0 22px;"><tr><td bgcolor="#ffc629" style="background-color:#ffc629;border-radius:14px;">');
        h('<a href="' || c_site || p_page || '" style="display:inline-block;padding:16px 28px;' || c_font
          || 'font-size:18px;line-height:24px;font-weight:800;color:#000000;text-decoration:none;border-radius:14px;">' || esc(p) || '</a></td></tr></table>');
        t(p || ': ' || c_site || p_page);
        t;
    END button;

    -- The case label of an instrument: its name and its number, as big as on the case.
    -- Behind a single one are the seats of the orchestra, seen from above.
    PROCEDURE case_label (p_kind IN VARCHAR2, p_code1 IN VARCHAR2, p_code2 IN VARCHAR2) IS
        v_paper VARCHAR2(7)  := CASE WHEN p_kind = 'late' THEN '#ad1218' WHEN p_kind IN ('declined', 'lapsed') THEN '#ecece7' WHEN p_kind = 'returned' THEN '#1a1202' ELSE '#ffc629' END;
        v_ink   VARCHAR2(7)  := CASE p_kind WHEN 'late' THEN '#ffffff' WHEN 'returned' THEN '#ffc629' ELSE '#000000' END;
        v_seats VARCHAR2(20) := CASE WHEN p_kind IN ('late', 'declined', 'lapsed') THEN 'seats' WHEN p_kind = 'returned' THEN 'dark' ELSE 'gold' END;

        PROCEDURE cell (p_code IN VARCHAR2, p_second IN BOOLEAN) IS
            v_no   VARCHAR2(20) := REGEXP_SUBSTR(p_code, '[0-9]+$');
            v_name VARCHAR2(60) := REGEXP_REPLACE(REGEXP_REPLACE(p_code, '-?[0-9]+$'), '([a-z])([A-Z])', '\1 \2');
            v_size VARCHAR2(60) := CASE WHEN p_code2 IS NULL THEN 'font-size:136px;line-height:118px;' ELSE 'font-size:104px;line-height:92px;' END;
        BEGIN
            h('<td class="side" valign="bottom" width="' || CASE WHEN p_code2 IS NULL THEN '100' ELSE '50' END || '%" style="padding:26px 32px 24px;'
              || CASE WHEN p_second THEN 'border-left:4px solid #ffffff;' END || c_font || 'color:' || v_ink || ';">');
            h('<div style="font-size:22px;line-height:28px;font-weight:800;color:' || v_ink || ';">' || esc(v_name) || '</div>');
            h('<div class="' || CASE WHEN p_code2 IS NULL THEN 'no' ELSE 'no2' END || '" style="' || v_size || 'font-weight:900;letter-spacing:-0.04em;color:'
              || v_ink || ';">' || v_no || '</div></td>');
        END cell;
    BEGIN
        h('<tr><td bgcolor="' || v_paper || '" style="background-color:' || v_paper || ';'
          || CASE WHEN p_code2 IS NULL THEN 'background-image:url(' || c_site || 'assets/mail/' || v_seats
                                            || '.png);background-repeat:no-repeat;background-position:right bottom;background-size:auto 100%;' END || '">');
        h(c_table || ' width="100%"><tr>');
        cell(p_code1, FALSE);
        IF p_code2 IS NOT NULL THEN
            cell(p_code2, TRUE);
        END IF;
        h('</tr></table></td></tr>');
    END case_label;

    -- The dots of a password that is being typed
    PROCEDURE password_dots IS
    BEGIN
        h('<tr><td class="side" bgcolor="#ffc629" style="background-color:#ffc629;padding:44px 32px 42px;">');
        h(c_table || ' aria-hidden="true"><tr>');
        FOR i IN 1 .. 8 LOOP
            h('<td style="padding-right:10px;"><div style="width:22px;height:22px;border-radius:11px;background-color:#000000;font-size:1px;line-height:1px;">&nbsp;</div></td>');
        END LOOP;
        h('</tr></table></td></tr>');
    END password_dots;

    -- p_peek: what a phone shows behind the subject before the email is opened
    PROCEDURE start_mail (p_subject IN VARCHAR2, p_peek IN VARCHAR2) IS
    BEGIN
        g_html := NULL;
        g_text := NULL;
        h('<!DOCTYPE html>');
        h('<html lang="en">');
        h('<head>');
        h('<meta charset="utf-8">');
        h('<meta name="viewport" content="width=device-width, initial-scale=1">');
        h('<meta name="color-scheme" content="light dark">');
        h('<meta name="supported-color-schemes" content="light dark">');
        h('<meta name="format-detection" content="date=no,address=no">');
        h('<title>' || esc(p_subject) || '</title>');
        h('<style>');
        h('@media (max-width:480px) {');
        h('.side { padding-left:20px !important; padding-right:20px !important; }');
        h('.no { font-size:104px !important; line-height:92px !important; }');
        h('.no2 { font-size:80px !important; line-height:72px !important; }');
        h('.h1 { font-size:27px !important; line-height:32px !important; }');
        h('}');
        h('@media (prefers-color-scheme:dark) {');
        h('.page { background-color:#000000 !important; }');
        h('.ink { color:#ffffff !important; }');
        h('.soft { color:#bcbcb2 !important; }');
        h('.line { border-color:#34342f !important; }');
        h('.seat { background-color:#ffc629 !important; color:#000000 !important; }');
        h('}');
        h('</style>');
        h('</head>');
        h('<body class="page" style="margin:0;padding:0;background-color:#ffffff;">');
        h('<div style="display:none;max-height:0;overflow:hidden;opacity:0;">' || esc(p_peek) || '</div>');
        h(c_table || ' class="page" width="100%" bgcolor="#ffffff" style="background-color:#ffffff;"><tr><td align="center">');
        h('<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->');
        h(c_table || ' width="100%" style="max-width:600px;text-align:left;' || c_font || '">');
        h('<tr><td class="side" bgcolor="#000000" style="background-color:#000000;padding:14px 32px;">');
        h(c_table || '><tr>');
        h('<td width="44" style="width:44px;"><img src="' || c_site || 'assets/mail/crest.png" width="44" height="44" alt="" style="display:block;border:0;"></td>');
        h('<td style="padding-left:12px;' || c_font || 'font-size:16px;line-height:21px;color:#ffffff;"><b style="font-size:20px;font-weight:900;">STSO</b><br>Sam Tet Symphony Orchestra</td>');
        h('</tr></table></td></tr>');
    END start_mail;

    PROCEDURE start_body IS
    BEGIN
        h('<tr><td class="side" style="padding:28px 32px 14px;' || c_font || '">');
    END start_body;

    PROCEDURE end_mail (p_login IN BOOLEAN) IS
        v_reply mail_setting.reply_to%TYPE;
        v_why   VARCHAR2(200) := CASE WHEN p_login THEN 'You get this email because you have a login for the STSO website.'
                                      ELSE 'You get this email because you borrow instruments from STSO.' END
                              || ' STSO never asks for your password in an email.';
        v_ask   VARCHAR2(200) := 'Questions? Ask an orchestra teacher, or call the school office on ' || c_office || '.';
        v_dead  VARCHAR2(100);
    BEGIN
        SELECT MAX(reply_to) INTO v_reply FROM mail_setting WHERE setting_id = 1;
        IF v_reply IS NULL THEN
            v_dead := ' Please do not answer this email: nobody reads that mailbox.';
        END IF;
        h('</td></tr>');
        h('<tr><td class="side line" style="border-top:1px solid #dcdcd6;padding:18px 32px 40px;' || c_font || '">');
        h('<p class="soft" style="margin:0 0 8px;font-size:14px;line-height:21px;color:#53534d;">' || esc(v_why) || '</p>');
        h('<p class="soft" style="margin:0 0 8px;font-size:14px;line-height:21px;color:#53534d;">' || esc(v_ask || v_dead) || '</p>');
        h('<p class="soft" style="margin:0;font-size:14px;line-height:21px;color:#53534d;">Sam Tet Symphony Orchestra, SMJK Sam Tet, Ipoh<br><a class="soft" href="'
          || c_site || '#/privacy" style="color:#53534d;">What we keep about you</a></p>');
        h('</td></tr></table>');
        h('<!--[if mso]></td></tr></table><![endif]-->');
        h('</td></tr></table>');
        h('</body>');
        h('</html>');
        t('-- ');
        t(v_why);
        t(v_ask || v_dead);
        t('Sam Tet Symphony Orchestra, SMJK Sam Tet, Ipoh');
        t('What we keep about you: ' || c_site || '#/privacy');
    END end_mail;

    -- =================================================================
    -- What an email says
    -- =================================================================
    PROCEDURE write_mail (p IN t_mail, o_subject OUT VARCHAR2, o_text OUT VARCHAR2, o_html OUT VARCHAR2) IS
        v_two   BOOLEAN       := p.code2 IS NOT NULL;
        v_what  VARCHAR2(60)  := p.code1 || CASE WHEN p.code2 IS NOT NULL THEN ' and ' || p.code2 END;
        v_hi    VARCHAR2(100) := 'Hi' || CASE WHEN p.name IS NOT NULL THEN ' ' || p.name END || ', ';
        v_is    VARCHAR2(5)   := CASE WHEN v_two THEN ' are ' ELSE ' is ' END;
        v_it    VARCHAR2(5)   := CASE WHEN v_two THEN 'them' ELSE 'it' END;
        v_last  DATE          := school_day(p.due);
        v_days  PLS_INTEGER;
        v_when  VARCHAR2(40);

        PROCEDURE begin_with (p_subject IN VARCHAR2, p_peek IN VARCHAR2) IS
        BEGIN
            o_subject := SUBSTR('STSO: ' || REGEXP_REPLACE(p_subject, '[[:cntrl:]]+', ' '), 1, 200);
            start_mail(o_subject, p_peek);
            IF p.kind IN ('welcome', 'password') THEN
                password_dots;
            ELSE
                case_label(p.kind, p.code1, p.code2);
            END IF;
            start_body;
        END begin_with;

        PROCEDURE parent_notice (p_before IN VARCHAR2) IS
        BEGIN
            IF p.needs_parent THEN
                notice('One signature is missing.', 'A parent or guardian still has to sign' || p_before
                       || '. Open My Request together, or let them sign on the printed slip.');
            END IF;
        END parent_notice;
    BEGIN
        CASE p.kind
        WHEN 'welcome' THEN
            begin_with('your login is ready', 'From now on we write to you here about your instruments.');
            headline('Your login is ready.');
            para(v_hi || 'you chose your own password on ' || long_date(p.at_time) || ' at ' || TO_CHAR(p.at_time, 'HH24:MI')
                 || '. From now on you sign in with this email address and that password.');
            para('We write to you here when we get a request from you, when a teacher has decided, and before an instrument has to go back.');
            button('Open the STSO website', NULL);
            small('That was not you? Tell an orchestra teacher today.');

        WHEN 'password' THEN
            begin_with('your password was changed', 'Was that you? Then there is nothing to do.');
            headline('Your password was changed.');
            para(v_hi || 'this happened on ' || long_date(p.at_time) || ' at ' || TO_CHAR(p.at_time, 'HH24:MI')
                 || '. Your other phones and computers were signed out.');
            para('Was that you? Then there is nothing to do.');
            notice('It was not you?', 'Tell an orchestra teacher today. They give you a new password, and then nobody else can get in.');
            small('There is no button in this email on purpose. Open the website yourself, the way you always do.');

        WHEN 'received' THEN
            begin_with('we have your request for ' || v_what, 'A teacher looks at it next. You get another email with the answer.');
            headline('We have your request.');
            para(v_hi || 'a teacher looks at it next, and we email you the answer. Please wait for it before you go to the instrument store.');
            parent_notice(NULL);
            rows_start;
            fact(CASE WHEN v_two THEN 'Instruments' ELSE 'Instrument' END, v_what);
            fact('Return ' || v_it || ' by', long_date(p.due));
            IF p.fee IS NOT NULL THEN
                fact('Fee', rm(p.fee) || ', once, after a teacher approves it');
            END IF;
            fact('Request', p.loan_id || ', sent on ' || long_date(p.asked_on));
            rows_end;
            button('Open My Request', '#/my-request');
            small('Changed your mind? Withdraw the request under My Request, so that somebody else can have ' || v_it || '.');

        WHEN 'approved' THEN
            begin_with(v_what || v_is || 'approved until ' || long_date(p.due),
                       'Collect ' || v_it || ' from the instrument store' || CASE WHEN p.paid_on IS NULL THEN ' and pay ' || NVL(rm(p.fee), 'the fee') || ' once' END || '.');
            headline('Approved! Go and collect ' || v_it || '.');
            para(v_hi || 'a teacher approved your request ' || p.loan_id || '. ' || v_what || v_is || 'kept for you.');
            parent_notice(' before you collect ' || v_it);
            steps_start;
            step(1, 'Collect ' || v_it || ' from the instrument store', 'Look at ' || v_it || ' together with the teacher before you take ' || v_it || ' home.');
            IF p.paid_on IS NULL THEN
                step(2, 'Pay ' || NVL(rm(p.fee), 'the fee') || ' once', 'With DuitNow under My Request, or to a teacher.');
            END IF;
            step(CASE WHEN p.paid_on IS NULL THEN 3 ELSE 2 END, 'Bring ' || v_it || ' back by ' || long_date(p.due), 'We remind you a week before.');
            rows_end;
            button('Open My Request', '#/my-request');
            small('You do not need ' || v_it || ' any more? Tell an orchestra teacher, so that somebody else can have ' || v_it || '.');

        WHEN 'declined' THEN
            begin_with('your request for ' || v_what || ' was not approved', 'You can ask for another instrument at any time.');
            headline('Not approved this time.');
            para(v_hi || 'a teacher looked at your request for ' || v_what || ' and could not approve it.'
                 || CASE WHEN p.reason IS NULL THEN ' Ask a teacher if you would like to know why.' ELSE ' The teacher wrote:' END);
            IF p.reason IS NOT NULL THEN
                quote(p.reason);
            END IF;
            para('You can ask for another instrument at any time.');
            button('See what is free', '#/instruments');

        WHEN 'lapsed' THEN
            begin_with(v_what || v_is || 'no longer reserved for you', 'Your request is closed, because ' || CASE WHEN v_two THEN 'they were' ELSE 'it was' END || ' not collected.');
            headline(v_what || v_is || 'no longer reserved for you.');
            para(v_hi || 'a teacher approved your request ' || p.loan_id || ', but ' || v_what || CASE WHEN v_two THEN ' were' ELSE ' was' END
                 || ' not collected. Your request is closed now.' || CASE WHEN p.paid_on IS NULL THEN ' There is nothing to pay.' END);
            IF p.paid_on IS NOT NULL THEN
                notice('You have paid already.', 'Talk to an orchestra teacher about ' || CASE WHEN p.fee IS NULL THEN 'the fee' ELSE 'the ' || rm(p.fee) END || '.');
            END IF;
            para('Do you still want ' || v_it || '? Send a new request while ' || CASE WHEN v_two THEN 'they are' ELSE 'it is' END || ' free.');
            button('See what is free', '#/instruments');

        WHEN 'receipt' THEN
            begin_with('please send your receipt again (request ' || p.loan_id || ')', 'A teacher could not accept the picture. Please do not pay twice.');
            headline('Please send your receipt again.');
            para(v_hi || 'a teacher looked at your DuitNow receipt for request ' || p.loan_id || ' and could not accept it.'
                 || CASE WHEN p.reason IS NOT NULL THEN ' The teacher wrote:' END);
            IF p.reason IS NOT NULL THEN
                quote(p.reason);
            END IF;
            notice('Already paid?', 'Send the corrected receipt under My Request. Check with a teacher before you pay again.');
            button('Open My Request', '#/my-request');

        WHEN 'due' THEN
            v_days := v_last - p.today;
            v_when := CASE WHEN v_days > 1 THEN 'in ' || v_days || ' days' WHEN v_days = 1 THEN 'tomorrow' ELSE 'today' END;
            begin_with(v_what || CASE WHEN v_two THEN ' go' ELSE ' goes' END || ' back ' || v_when, 'By ' || day_date(v_last) || ', to the instrument store.');
            headline(v_what || CASE WHEN v_two THEN ' go' ELSE ' goes' END || ' back ' || v_when || '.');
            para(v_hi || 'please bring ' || v_it || ' to the instrument store by ' || day_date(v_last)
                 || CASE WHEN v_two THEN ', with their cases and everything that belongs to them.' ELSE ', with its case and everything that belongs to it.' END
                 || CASE WHEN v_last <> p.due THEN ' Your loan ends on ' || long_date(p.due) || ', but that is a '
                                                   || TO_CHAR(p.due, 'FMDay', 'NLS_DATE_LANGUAGE=ENGLISH') || '.' END);
            para('Is the school closed then, or is something broken or missing? Tell a teacher. Would you like to keep ' || v_it || ' longer? Ask a teacher before that day.');
            button('Open My Request', '#/my-request');

        WHEN 'late' THEN
            v_days := p.today - p.due;
            v_when := v_is || v_days || CASE WHEN v_days = 1 THEN ' day late' ELSE ' days late' END;
            begin_with(v_what || v_when, 'Please bring ' || v_it || ' to the instrument store on the next school day.');
            headline(v_what || v_when || '.');
            para(v_hi || CASE WHEN v_two THEN 'they were' ELSE 'it was' END || ' due on ' || long_date(p.due) || '. Please bring ' || v_it
                 || ' to the instrument store on the next school day. Another player may be waiting for ' || v_it || '.');
            para('Did something happen to ' || v_it || '? Tell a teacher. That is better than waiting.');
            button('Open My Request', '#/my-request');

        WHEN 'returned' THEN
            begin_with(v_what || v_is || 'back, thank you', 'Your loan is closed. Keep this email as proof.');
            headline(v_what || v_is || 'back. Thank you!');
            para(v_hi || 'a teacher signed ' || v_it || ' in on ' || long_date(p.back_on) || ', and your loan is closed. Keep this email as proof that you brought '
                 || v_it || ' back.');
            IF p.paid_on IS NULL THEN
                notice('The fee is still open.', 'Please pay ' || NVL(rm(p.fee), 'it') || ' with DuitNow under My Request, or to a teacher.');
            END IF;
            rows_start;
            fact(CASE WHEN v_two THEN 'Instruments' ELSE 'Instrument' END, v_what);
            fact('On loan', long_date(p.taken_on) || ' to ' || long_date(p.back_on));
            fact('Fee', CASE WHEN p.fee IS NOT NULL THEN rm(p.fee) || ', ' END || CASE WHEN p.paid_on IS NULL THEN 'not paid yet' ELSE 'paid on ' || long_date(p.paid_on) END);
            rows_end;
            IF p.paid_on IS NULL THEN
                button('Open My Request', '#/my-request');
            ELSE
                button('See what is free', '#/instruments');
            END IF;
        END CASE;
        end_mail(p.kind IN ('welcome', 'password'));
        o_text := g_text;
        o_html := g_html;
    END write_mail;

    PROCEDURE sample (p_kind IN VARCHAR2, o_subject OUT VARCHAR2, o_text OUT VARCHAR2, o_html OUT VARCHAR2) IS
        v t_mail;
    BEGIN
        v.kind     := p_kind;
        v.name     := first_name('Lim Mei Ling');
        v.loan_id  := 57;
        v.code1    := 'Violin-7';
        v.at_time  := TO_DATE('2026-12-25 14:32', 'YYYY-MM-DD HH24:MI');
        v.asked_on := DATE '2026-12-25';
        v.due      := DATE '2027-03-31';
        v.fee      := 20;
        CASE p_kind
            WHEN 'received' THEN v.needs_parent := TRUE;
            WHEN 'approved' THEN v.code1 := 'Cello-2'; v.code2 := 'Violin-7';
            WHEN 'declined' THEN v.reason := 'This violin is needed for the concert in March. Please choose another one.';
            WHEN 'lapsed'   THEN NULL;
            WHEN 'receipt'  THEN v.reason := 'The picture is too dark to read the amount.';
            WHEN 'due'      THEN v.today := v.due - 7;
            WHEN 'late'     THEN v.today := v.due + 3;
            WHEN 'returned' THEN v.taken_on := DATE '2026-12-28'; v.back_on := DATE '2027-03-30'; v.paid_on := DATE '2026-12-28';
            WHEN 'welcome'  THEN NULL;
            WHEN 'password' THEN NULL;
            ELSE RAISE_APPLICATION_ERROR(-20851, 'There is no email with that name.');
        END CASE;
        write_mail(v, o_subject, o_text, o_html);
    END sample;

    -- =================================================================
    -- The outbox
    -- =================================================================
    PROCEDURE add_line (p_kind IN VARCHAR2, p_member_id IN NUMBER, p_loan_id IN NUMBER, p_for_date IN DATE, p_once IN VARCHAR2) IS
        v_now DATE := now_myt;
    BEGIN
        -- Only to somebody who has signed in with that address, and never twice
        INSERT INTO mail_out (kind, member_id, loan_id, for_date, once_key, made_on, next_try)
        SELECT p_kind, p_member_id, p_loan_id, p_for_date, p_once, v_now, v_now
          FROM dual
         WHERE EXISTS (SELECT 1 FROM member_account WHERE member_id = p_member_id AND disabled_at IS NULL AND last_login IS NOT NULL)
           AND NOT EXISTS (SELECT 1 FROM mail_out WHERE once_key = p_once)
           AND (SELECT COUNT(*) FROM mail_out
                 WHERE member_id = p_member_id AND made_on >= TRUNC(v_now)
                   AND CASE WHEN kind   IN ('welcome', 'password') THEN 1 ELSE 0 END
                     = CASE WHEN p_kind IN ('welcome', 'password') THEN 1 ELSE 0 END) < c_a_student;
    EXCEPTION
        WHEN DUP_VAL_ON_INDEX THEN
            NULL;   -- another session was a moment earlier
    END add_line;

    PROCEDURE loan_changed (p_loan_id IN NUMBER, p_member_id IN NUMBER, p_old IN VARCHAR2, p_new IN VARCHAR2) IS
        v_kind mail_out.kind%TYPE := CASE WHEN p_old IS NULL AND p_new = 'Pending'       THEN 'received'
                                          WHEN p_old = 'Pending' AND p_new = 'Approved'  THEN 'approved'
~');
    add(q'~                                          WHEN p_old = 'Pending' AND p_new = 'Rejected'  THEN 'declined'
                                          WHEN p_old = 'Approved' AND p_new = 'Closed'   THEN 'returned' END;
        v_n    PLS_INTEGER;
    BEGIN
        IF v_kind IS NOT NULL AND is_on = 'Y' THEN
            IF v_kind = 'returned' THEN
                SELECT COUNT(borrow_date) INTO v_n FROM loan_item WHERE loan_id = p_loan_id;
                IF v_n = 0 THEN   -- closed without anybody coming for it
                    v_kind := 'lapsed';
                END IF;
            END IF;
            add_line(v_kind, p_member_id, p_loan_id, NULL, v_kind || ':' || p_loan_id);
        END IF;
    EXCEPTION
        WHEN OTHERS THEN
            stso_todo.note_error('email about a loan', SQLCODE, SQLERRM);
    END loan_changed;

    PROCEDURE receipt_refused (p_loan_id IN NUMBER, p_member_id IN NUMBER, p_revision IN NUMBER) IS
    BEGIN
        IF is_on = 'Y' THEN
            add_line('receipt', p_member_id, p_loan_id, NULL, 'receipt:' || p_loan_id || ':' || p_revision);
        END IF;
    EXCEPTION
        WHEN OTHERS THEN
            stso_todo.note_error('email about a receipt', SQLCODE, SQLERRM);
    END receipt_refused;

    PROCEDURE password_changed (p_member_id IN NUMBER, p_first IN VARCHAR2) IS
        v_kind mail_out.kind%TYPE := CASE WHEN p_first = 'Y' THEN 'welcome' ELSE 'password' END;
    BEGIN
        IF is_on = 'Y' THEN
            add_line(v_kind, p_member_id, NULL, NULL, v_kind || ':' || p_member_id || ':' || TO_CHAR(now_myt, 'YYYYMMDDHH24MISS'));
        END IF;
    EXCEPTION
        WHEN OTHERS THEN
            stso_todo.note_error('email about a password', SQLCODE, SQLERRM);
    END password_changed;

    PROCEDURE queue_reminders (p_today IN DATE) IS
        v_last DATE;
        v_late PLS_INTEGER;
        v_key  VARCHAR2(10);
    BEGIN
        FOR r IN (SELECT DISTINCT l.member_id, l.due_date
                    FROM loan l
                    JOIN loan_item li ON li.loan_id = l.loan_id
                   WHERE l.status = 'Approved'
                     AND li.borrow_date IS NOT NULL
                     AND li.return_date IS NULL
                     AND l.due_date BETWEEN p_today - 28 AND p_today + 9
                   ORDER BY l.due_date, l.member_id) LOOP
            v_last := school_day(r.due_date);
            v_late := p_today - r.due_date;
            v_key  := CASE WHEN v_late > 0 THEN 'late' || (7 * TRUNC((v_late - 1) / 7) + 1)   -- days 1, 8, 15 and 22, then never again
                           WHEN p_today BETWEEN v_last - 1 AND v_last THEN 'due1'
                           WHEN p_today BETWEEN v_last - 7 AND v_last - 2 THEN 'due7' END;
            IF v_key IS NOT NULL THEN
                add_line(CASE WHEN v_late > 0 THEN 'late' ELSE 'due' END, r.member_id, NULL, r.due_date,
                         v_key || ':' || r.member_id || ':' || TO_CHAR(r.due_date, 'YYYY-MM-DD'));
            END IF;
        END LOOP;
    END queue_reminders;

    -- What an email of the outbox has to say, read now. FALSE when that is no longer true,
    -- for example a reminder about an instrument that came back this morning.
    FUNCTION facts (p_out IN mail_out%ROWTYPE, o_mail OUT t_mail) RETURN BOOLEAN IS
        v_loan    loan%ROWTYPE;
        v_n       PLS_INTEGER;
        v_parents PLS_INTEGER;
        v_full    member.full_name%TYPE;

        FUNCTION has (p_table IN VARCHAR2) RETURN BOOLEAN IS
            v_found PLS_INTEGER;
        BEGIN
            SELECT COUNT(*) INTO v_found FROM user_tables WHERE table_name = p_table;
            RETURN v_found > 0;
        END has;
    BEGIN
        SELECT full_name INTO v_full FROM member WHERE member_id = p_out.member_id;
        o_mail.kind    := p_out.kind;
        o_mail.name    := first_name(v_full);
        o_mail.loan_id := p_out.loan_id;
        o_mail.today   := TRUNC(now_myt);
        o_mail.at_time := p_out.made_on;
        IF p_out.kind IN ('welcome', 'password') THEN
            RETURN TRUE;
        END IF;

        IF p_out.kind IN ('due', 'late') THEN
            SELECT MIN(li.instrument_code), CASE WHEN COUNT(*) > 1 THEN MAX(li.instrument_code) END, COUNT(*)
              INTO o_mail.code1, o_mail.code2, v_n
              FROM loan l
              JOIN loan_item li ON li.loan_id = l.loan_id
             WHERE l.member_id = p_out.member_id
               AND l.due_date  = p_out.for_date
               AND l.status    = 'Approved'
               AND li.borrow_date IS NOT NULL
               AND li.return_date IS NULL;
            o_mail.due := p_out.for_date;
            RETURN v_n > 0 AND CASE p_out.kind WHEN 'due' THEN o_mail.today <= school_day(o_mail.due) ELSE o_mail.today > o_mail.due END;
        END IF;

        SELECT * INTO v_loan FROM loan WHERE loan_id = p_out.loan_id;
        SELECT MIN(instrument_code), CASE WHEN COUNT(*) > 1 THEN MAX(instrument_code) END, MIN(borrow_date), MAX(return_date),
               COUNT(CASE WHEN borrow_date IS NULL THEN 1 END),
               MAX(REGEXP_SUBSTR(remark, '^Rejected: (.*?)( \| |$)', 1, 1, 'n', 1))
          INTO o_mail.code1, o_mail.code2, o_mail.taken_on, o_mail.back_on, v_n, o_mail.reason
          FROM loan_item
         WHERE loan_id = p_out.loan_id;
        o_mail.asked_on := v_loan.request_date;
        o_mail.due      := v_loan.due_date;
        SELECT MAX(p.paid_date), MAX(r.fee_rm) INTO o_mail.paid_on, o_mail.fee
          FROM payment p JOIN rental_rate r ON r.rate_code = p.rate_code
         WHERE p.loan_id = p_out.loan_id;
        IF o_mail.fee IS NULL THEN
            SELECT MAX(fee_rm) INTO o_mail.fee
              FROM rental_rate
             WHERE FLOOR(MONTHS_BETWEEN(v_loan.due_date, NVL(v_loan.decision_date, v_loan.request_date))) BETWEEN min_months AND max_months;
        END IF;

        IF p_out.kind = 'receipt' THEN
            EXECUTE IMMEDIATE 'SELECT COUNT(*), MAX(reject_reason) FROM payment_proof WHERE loan_id = :l AND status = ''Rejected'''
                INTO v_n, o_mail.reason USING p_out.loan_id;
            RETURN v_n > 0 AND o_mail.code1 IS NOT NULL;
        END IF;
        IF p_out.kind IN ('received', 'approved') AND has('LOAN_AGREEMENT_PARENT') THEN
            EXECUTE IMMEDIATE 'SELECT COUNT(*) FROM loan_agreement a WHERE a.loan_id = :l AND a.adult = ''N'''
                || ' AND NOT EXISTS (SELECT 1 FROM loan_agreement_parent g WHERE g.loan_id = a.loan_id)'
                INTO v_parents USING p_out.loan_id;
            o_mail.needs_parent := v_parents > 0;
        END IF;
        RETURN o_mail.code1 IS NOT NULL
           AND CASE p_out.kind WHEN 'received' THEN v_loan.status = 'Pending'
                               WHEN 'approved' THEN v_loan.status = 'Approved' AND v_n > 0
                               WHEN 'declined' THEN v_loan.status = 'Rejected'
                               WHEN 'lapsed'   THEN v_loan.status = 'Closed' AND o_mail.taken_on IS NULL
                               WHEN 'returned' THEN v_loan.status = 'Closed' AND o_mail.back_on IS NOT NULL END;
    END facts;

    PROCEDURE compose (p_mail_id IN NUMBER, o_to OUT VARCHAR2, o_subject OUT VARCHAR2, o_text OUT VARCHAR2, o_html OUT VARCHAR2) IS
        v_out  mail_out%ROWTYPE;
        v_mail t_mail;
    BEGIN
        SELECT * INTO v_out FROM mail_out WHERE mail_id = p_mail_id;
        IF v_out.member_id IS NOT NULL AND v_out.made_on >= now_myt - c_too_old AND facts(v_out, v_mail) THEN
            SELECT MAX(email) INTO o_to FROM member_account WHERE member_id = v_out.member_id AND disabled_at IS NULL AND last_login IS NOT NULL;
        END IF;
        IF o_to IS NOT NULL THEN
            write_mail(v_mail, o_subject, o_text, o_html);
        END IF;
    END compose;

    -- =================================================================
    -- Sending. APEX keeps a list of its own and sends it every few minutes. Another way
    -- to send means another hand_over and ask_server; the rest stays as it is.
    -- =================================================================
    -- The website's routes and the hourly job are outside the APEX app: tell APEX whose emails these are.
    PROCEDURE say_which_app IS
        v_ws NUMBER;
    BEGIN
        IF SYS_CONTEXT('APEX$SESSION', 'APP_SESSION') IS NULL THEN
            SELECT MAX(workspace_id) INTO v_ws FROM apex_applications WHERE application_id = 166554;
            IF v_ws IS NOT NULL THEN
                apex_util.set_security_group_id(p_security_group_id => v_ws);
            END IF;
        END IF;
    END say_which_app;

    FUNCTION hand_over (p_to IN VARCHAR2, p_subject IN VARCHAR2, p_text IN VARCHAR2, p_html IN VARCHAR2) RETURN NUMBER IS
        v_set mail_setting%ROWTYPE;
    BEGIN
        SELECT * INTO v_set FROM mail_setting WHERE setting_id = 1;
        say_which_app;
        RETURN apex_mail.send(p_to        => p_to,
                              p_from      => CASE WHEN v_set.from_name IS NULL THEN v_set.from_address
                                                  ELSE '"' || v_set.from_name || '" <' || v_set.from_address || '>' END,
                              p_body      => p_text,
                              p_body_html => p_html,
                              p_subj      => p_subject,
                              p_replyto   => v_set.reply_to);
    END hand_over;

    -- What went wrong, in one line and without anybody's address
    FUNCTION no_address (p IN VARCHAR2) RETURN VARCHAR2 IS
    BEGIN
        RETURN SUBSTRB(REGEXP_REPLACE(REGEXP_REPLACE(SUBSTR(p, 1, 2000), '[[:cntrl:][:space:]]+', ' '), '[^ <>"'',;:()]+@[^ <>"'',;:()]+', '(address)'), 1, 400);
    END no_address;

    -- What became of the emails that APEX has: sent, given up, or still trying
    PROCEDURE ask_server (p_now IN DATE, p_max IN PLS_INTEGER) IS
        v_n      PLS_INTEGER;
        v_good   PLS_INTEGER;
        v_queued PLS_INTEGER;
        v_error  VARCHAR2(4000);
        v_now    VARCHAR2(4000);
        v_state  mail_out.state%TYPE;
        v_asked  BOOLEAN := FALSE;
    BEGIN
        FOR r IN (SELECT mail_id, apex_id, given_on
                    FROM (SELECT mail_id, apex_id, given_on FROM mail_out WHERE state = 'given' AND next_try <= p_now ORDER BY next_try, mail_id)
                   WHERE ROWNUM <= p_max) LOOP
            IF NOT v_asked THEN
                say_which_app;
                v_asked := TRUE;
            END IF;
            EXECUTE IMMEDIATE 'SELECT COUNT(*), COUNT(CASE WHEN mail_send_error IS NULL THEN 1 END), MAX(mail_send_error) FROM apex_mail_log WHERE mail_id = :i'
                INTO v_n, v_good, v_error USING r.apex_id;
            EXECUTE IMMEDIATE 'SELECT COUNT(*), MAX(mail_send_error) FROM apex_mail_queue WHERE id = :i' INTO v_queued, v_now USING r.apex_id;
            v_state := CASE WHEN v_good > 0 THEN 'sent'
                            WHEN v_queued > 0 THEN 'given'                 -- APEX tries again by itself
                            WHEN v_n > 0 THEN 'failed'
                            WHEN r.given_on < p_now - 2 THEN 'sent'        -- on neither list: no bad news
                            ELSE 'given' END;
            v_error := REGEXP_REPLACE(no_address(NVL(v_now, v_error)), 'ORA-[0-9]+: *');
            UPDATE mail_out
               SET state = v_state, next_try = p_now + 5/1440,
                   problem = CASE WHEN v_state <> 'sent' AND v_error IS NOT NULL THEN SUBSTRB('The mail server said: ' || v_error, 1, 400) END
             WHERE mail_id = r.mail_id;
        END LOOP;
        COMMIT;
    EXCEPTION
        WHEN OTHERS THEN   -- APEX does not show its lists here. The emails go out all the same.
            ROLLBACK;
            UPDATE mail_out SET next_try = p_now + 1 WHERE state = 'given' AND next_try <= p_now;
            COMMIT;
    END ask_server;

    PROCEDURE send_one (p_mail_id IN NUMBER, p_now IN DATE) IS
        v_id      NUMBER;
        v_to      VARCHAR2(200);
        v_subject VARCHAR2(400);
        v_text    VARCHAR2(32767);
        v_html    VARCHAR2(32767);
        v_code    NUMBER;
    BEGIN
        BEGIN
            SELECT mail_id INTO v_id FROM mail_out WHERE mail_id = p_mail_id AND state = 'waiting' FOR UPDATE SKIP LOCKED;
        EXCEPTION
            WHEN NO_DATA_FOUND THEN
                RETURN;   -- another session has it
        END;
        compose(p_mail_id, v_to, v_subject, v_text, v_html);
        IF v_to IS NULL THEN
            UPDATE mail_out SET state = 'dropped' WHERE mail_id = p_mail_id;
        ELSE
            v_id := hand_over(v_to, v_subject, v_text, v_html);
            UPDATE mail_out
               SET state = 'given', given_on = p_now, next_try = p_now + 5/1440, tries = tries + 1, apex_id = v_id, problem = NULL
             WHERE mail_id = p_mail_id;
        END IF;
        COMMIT;
    EXCEPTION
        WHEN OTHERS THEN
            v_code := SQLCODE;
            stso_todo.note_error('sending an email', SQLCODE, no_address(SQLERRM));
            ROLLBACK;
            UPDATE mail_out
               SET tries    = tries + 1,
                   state    = CASE WHEN tries + 1 >= c_tries THEN 'failed' ELSE 'waiting' END,
                   next_try = p_now + CASE tries WHEN 0 THEN 10/1440 WHEN 1 THEN 1/24 WHEN 2 THEN 4/24 ELSE 12/24 END,
                   problem  = 'The hosting did not take it (error ' || ABS(v_code) || ').'
             WHERE mail_id = p_mail_id;
            COMMIT;
    END send_one;

    PROCEDURE work (p_max IN PLS_INTEGER DEFAULT 5) IS
        PRAGMA AUTONOMOUS_TRANSACTION;
        v_now   DATE := now_myt;
        v_today DATE := TRUNC(v_now);
        v_left  PLS_INTEGER;
    BEGIN
        IF is_on = 'Y' THEN
            IF v_now >= v_today + 8/24 THEN
                UPDATE mail_setting SET last_daily = v_today WHERE setting_id = 1 AND (last_daily IS NULL OR last_daily < v_today);
                IF SQL%ROWCOUNT = 1 THEN   -- one session a day gets here
                    queue_reminders(v_today);
                    DELETE FROM mail_out WHERE made_on < v_now - c_keep_days;
                END IF;
                COMMIT;
            END IF;
            SELECT c_a_day - COUNT(*) INTO v_left FROM mail_out WHERE given_on >= v_today;
            FOR r IN (SELECT mail_id FROM (SELECT mail_id FROM mail_out WHERE state = 'waiting' AND next_try <= v_now ORDER BY mail_id)
                       WHERE ROWNUM <= LEAST(p_max, v_left)) LOOP
                send_one(r.mail_id, v_now);
            END LOOP;
        END IF;
        COMMIT;
        ask_server(v_now, p_max);   -- also while emails are off: somebody may wait for a test
    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK;
            stso_todo.note_error('sending emails', SQLCODE, SQLERRM);
    END work;

    -- =================================================================
    -- The Emails screen of the teachers' app
    -- =================================================================
    PROCEDURE teacher_ajax IS
        v_user    VARCHAR2(255) := SYS_CONTEXT('APEX$SESSION', 'APP_USER');
        v_job     VARCHAR2(80)  := SUBSTR(apex_application.g_x01, 1, 20);
        v_now     DATE := now_myt;
        v_set     mail_setting%ROWTYPE;
        v_teacher NUMBER;
        v_by      VARCHAR2(80);
        v_mine    VARCHAR2(200);
        v_to      VARCHAR2(200);
        v_find    VARCHAR2(80);
        v_id      NUMBER;
        v_n       PLS_INTEGER;
        v_msg     VARCHAR2(400);
        v_subject VARCHAR2(400);
        v_text    VARCHAR2(32767);
        v_html    VARCHAR2(32767);
        v_cur     SYS_REFCURSOR;

        FUNCTION one_mailbox (p IN VARCHAR2, p_what IN VARCHAR2) RETURN VARCHAR2 IS
            v_a VARCHAR2(400) := LOWER(stso_secure.plain_text(p, 200));
        BEGIN
            IF v_a IS NULL OR LENGTH(v_a) > 100 OR NOT REGEXP_LIKE(v_a, '^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$') THEN
                RAISE_APPLICATION_ERROR(-20852, 'Check the ' || p_what || '. It must be one email address, like name@school.edu.my.');
            END IF;
            RETURN v_a;
        END one_mailbox;

        PROCEDURE done (p IN VARCHAR2) IS
        BEGIN
            COMMIT;
            apex_json.open_object;
            apex_json.write('ok', TRUE);
            apex_json.write('message', p);
            apex_json.close_object;
        END done;
    BEGIN
        -- the same guard as the other teacher_ajax procedures
        IF NVL(apex_application.g_flow_id, 0) <> 166554 OR NVL(apex_application.g_flow_step_id, 0) <> 1
           OR v_user IS NULL OR NOT apex_authentication.is_authenticated THEN
            RAISE_APPLICATION_ERROR(-20859, 'Teachers app sign-in required.');
        END IF;

        -- where a test goes when nobody types another address
        v_teacher := stso_todo.current_teacher;
        SELECT MAX(full_name), MAX(email) INTO v_by, v_mine FROM teacher WHERE teacher_id = v_teacher;
        IF v_mine IS NULL THEN
            v_mine := apex_util.get_email(p_username => v_user);
        END IF;
        SELECT * INTO v_set FROM mail_setting WHERE setting_id = 1;

        IF v_job = 'mail_list' THEN
            work(20);   -- so that the list shows what is true now
            v_find := LOWER(stso_secure.plain_text(apex_application.g_x04, 80));
            -- How many would get a reminder now, for the question before switching it on
            SAVEPOINT before_counting;
            queue_reminders(TRUNC(v_now));
            SELECT COUNT(*) INTO v_n FROM mail_out WHERE made_on >= v_now AND kind IN ('due', 'late');
            ROLLBACK TO before_counting;
            apex_json.open_object;
            apex_json.write('ok', TRUE);
            apex_json.write('on', v_set.is_on = 'Y');
            apex_json.write('from_name', v_set.from_name);
            apex_json.write('from_address', v_set.from_address);
            apex_json.write('reply_to', v_set.reply_to);
            apex_json.write('me', v_mine);
            apex_json.write('reminders', v_n);
            apex_json.write('last_daily', TO_CHAR(v_set.last_daily, 'YYYY-MM-DD'));
            apex_json.write('changed_on', TO_CHAR(v_set.changed_on, 'YYYY-MM-DD HH24:MI'));
            apex_json.write('changed_by', v_set.changed_by);
            SELECT COUNT(*) INTO v_n FROM user_scheduler_jobs WHERE job_name = 'STSO_MAIL_JOB' AND enabled = 'TRUE';
            apex_json.write('every_hour', v_n > 0);
            OPEN v_cur FOR
                SELECT o.mail_id AS "mail_id", o.kind AS "kind", m.full_name AS "name", m.class_name AS "class_name",
                       o.loan_id AS "loan_id", TO_CHAR(o.for_date, 'YYYY-MM-DD') AS "for_date",
                       TO_CHAR(o.made_on, 'YYYY-MM-DD HH24:MI') AS "made_on", o.state AS "state", o.problem AS "problem"
                  FROM mail_out o
                  LEFT JOIN member m ON m.member_id = o.member_id
                 WHERE v_find IS NULL OR INSTR(LOWER(m.full_name), v_find) > 0
                 ORDER BY o.mail_id DESC
                 FETCH FIRST 60 ROWS ONLY;
            apex_json.write('items', v_cur);
            apex_json.close_object;

        ELSIF v_job = 'mail_look' THEN
            sample(SUBSTR(apex_application.g_x03, 1, 10), v_subject, v_text, v_html);
            apex_json.open_object;
            apex_json.write('ok', TRUE);
            apex_json.write('subject', v_subject);
            apex_json.write('text', v_text);
            apex_json.write('html', v_html);
            apex_json.close_object;

        ELSIF v_job IN ('mail_on', 'mail_off') THEN
            UPDATE mail_setting
               SET is_on = CASE v_job WHEN 'mail_on' THEN 'Y' ELSE 'N' END, changed_on = v_now, changed_by = NVL(v_by, SUBSTR(v_user, 1, 80))
             WHERE setting_id = 1;
            IF v_job = 'mail_off' THEN
                UPDATE mail_out SET state = 'dropped' WHERE state = 'waiting';
            END IF;
            done(CASE v_job WHEN 'mail_on' THEN 'Emails are on. Students get them from now on.' ELSE 'Emails are off. Nobody gets one until you switch them on again.' END);

        ELSIF v_job = 'mail_save' THEN
            v_set.from_address := one_mailbox(apex_application.g_x03, 'sender address');
            v_set.from_name    := TRIM(TRANSLATE(stso_secure.plain_text(apex_application.g_x04, 60), 'x"\<>', 'x'));   -- it goes between quotes
            v_set.reply_to     := CASE WHEN TRIM(apex_application.g_x06) IS NOT NULL THEN one_mailbox(apex_application.g_x06, 'address for answers') END;
            UPDATE mail_setting
               SET from_address = v_set.from_address, from_name = v_set.from_name, reply_to = v_set.reply_to,
                   changed_on = v_now, changed_by = NVL(v_by, SUBSTR(v_user, 1, 80))
             WHERE setting_id = 1;
            done('Saved. Send yourself a test to see whether it still arrives.');

        ELSIF v_job = 'mail_test' THEN
            -- To this teacher, or to a school mailbox like the ones of the students. It says "Test."
            -- and is about somebody made up, so nobody can be fooled with it.
            v_to := CASE WHEN TRIM(apex_application.g_x04) IS NULL THEN LOWER(v_mine) ELSE one_mailbox(apex_application.g_x04, 'address for the test') END;
            IF v_to IS NULL THEN
                RAISE_APPLICATION_ERROR(-20853, 'Type the address that the test should go to.');
            ELSIF v_to <> NVL(LOWER(v_mine), '-') AND v_to NOT LIKE '%@moe-dl.edu.my' THEN
                RAISE_APPLICATION_ERROR(-20852, 'A test can go to your own address, or to one that ends in @moe-dl.edu.my.');
            END IF;
            SELECT COUNT(*) INTO v_n FROM mail_out WHERE kind = 'test' AND made_on >= TRUNC(v_now);
            IF v_n >= c_tests THEN
                RAISE_APPLICATION_ERROR(-20854, 'That is enough tests for one day. Try again tomorrow.');
            END IF;
            sample(SUBSTR(apex_application.g_x03, 1, 10), v_subject, v_text, v_html);
            BEGIN
                v_id := hand_over(v_to, 'Test. ' || v_subject, v_text, v_html);
            EXCEPTION
                WHEN OTHERS THEN
                    stso_todo.note_error('sending a test email', SQLCODE, no_address(SQLERRM));
                    RAISE_APPLICATION_ERROR(-20856, 'The hosting did not take the email (error ' || ABS(SQLCODE)
                        || '). Check the sender address, or ask the person who looks after this app.');
            END;
            INSERT INTO mail_out (kind, once_key, made_on, state, given_on, next_try, tries, apex_id)
            VALUES ('test', 'test:' || v_id || ':' || TO_CHAR(v_now, 'YYYYMMDDHH24MISS'), v_now, 'given', v_now, v_now + 5/1440, 1, v_id);
            done('The test is on its way to ' || v_to || '. It can take 10 minutes. Look under Spam, too.');

        ELSIF v_job = 'mail_again' THEN
            UPDATE mail_out
               SET state = 'waiting', tries = 0, next_try = v_now, made_on = v_now, problem = NULL
             WHERE mail_id = TO_NUMBER(apex_application.g_x02 DEFAULT NULL ON CONVERSION ERROR)
               AND state = 'failed'
               AND kind <> 'test';
            IF SQL%ROWCOUNT = 0 THEN
                RAISE_APPLICATION_ERROR(-20855, 'That email does not wait for another try any more. The list has been refreshed.');
            END IF;
            done('We try again now.');

        ELSE
            RAISE_APPLICATION_ERROR(-20859, 'Unknown job.');
        END IF;
    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK;
            v_msg := stso_todo.friendly(SQLCODE, SQLERRM);
            apex_json.open_object;
            apex_json.write('ok', FALSE);
            apex_json.write('message', v_msg);
            apex_json.close_object;
    END teacher_ajax;

END stso_mail;~');
    run(137, 'PACKAGE BODY', 'STSO_MAIL');
    add(q'~CREATE OR REPLACE TRIGGER trg_mail_loan
AFTER INSERT OR UPDATE OF status ON loan
FOR EACH ROW
BEGIN
    EXECUTE IMMEDIATE 'BEGIN stso_mail.loan_changed(:l, :m, :o, :n); END;'
        USING :NEW.loan_id, :NEW.member_id, :OLD.status, :NEW.status;
EXCEPTION
    WHEN OTHERS THEN
        NULL;
END;~');
    run(1127, 'TRIGGER', 'TRG_MAIL_LOAN');
    add(q'^DECLARE
    v_n PLS_INTEGER;
BEGIN
    SELECT COUNT(*) INTO v_n FROM user_tables WHERE table_name = 'PAYMENT_PROOF';
    IF v_n = 0 THEN
        DBMS_OUTPUT.PUT_LINE('NOTE: no emails about DuitNow receipts. Run this again after 12_payment_proofs.sql.');
    ELSE
        EXECUTE IMMEDIATE q'~
CREATE OR REPLACE TRIGGER trg_mail_proof
AFTER UPDATE OF status ON payment_proof
FOR EACH ROW
WHEN (NEW.status = 'Rejected' AND OLD.status <> 'Rejected')
BEGIN
    EXECUTE IMMEDIATE 'BEGIN stso_mail.receipt_refused(:l, :m, :r); END;'
        USING :NEW.loan_id, :NEW.member_id, :NEW.revision;
EXCEPTION
    WHEN OTHERS THEN
        NULL;
END;~';
    END IF;
END;^');
    run(1139);
    add(q'~DECLARE
    v_n PLS_INTEGER;
BEGIN
    SELECT COUNT(*) INTO v_n FROM user_scheduler_jobs WHERE job_name = 'STSO_MAIL_JOB';
    IF v_n = 0 THEN
        DBMS_SCHEDULER.CREATE_JOB(
            job_name        => 'STSO_MAIL_JOB',
            job_type        => 'PLSQL_BLOCK',
            job_action      => 'BEGIN stso_mail.work(50); END;',
            repeat_interval => 'FREQ=HOURLY;BYMINUTE=7',
            enabled         => TRUE,
            comments        => 'STSO: sends the emails that wait, and the reminders of the day');
    END IF;
    DBMS_OUTPUT.PUT_LINE('OK: emails that wait go out every hour, and at once when somebody uses the apps.');
EXCEPTION
    WHEN OTHERS THEN
        DBMS_OUTPUT.PUT_LINE('NOTE: no job of its own here (ORA-' || LPAD(ABS(SQLCODE), 5, '0')
            || '). Emails and reminders go out when somebody uses the website or the teachers'' app.');
END;~');
    run(1162);
    add(q'~DECLARE
    v_on mail_setting.is_on%TYPE := stso_mail.is_on;
BEGIN
    DBMS_OUTPUT.PUT_LINE(CASE v_on WHEN 'Y' THEN 'Emails are ON.' ELSE 'Emails are OFF. Switch them on in the teachers'' app: All Records, Emails.' END);
END;~');
    run(1183);

    -- What was built on something that is new now. DBMS_DDL.ALTER_COMPILE takes no views.
    FOR r IN (SELECT object_type, object_name FROM user_objects WHERE status <> 'VALID') LOOP
        BEGIN
            EXECUTE IMMEDIATE 'ALTER ' || REPLACE(r.object_type, ' BODY') || ' ' || r.object_name || ' COMPILE'
                || CASE WHEN r.object_type LIKE '% BODY' THEN ' BODY' END;
        EXCEPTION
            WHEN OTHERS THEN NULL;   -- the list below says it
        END;
    END LOOP;
    FOR r IN (SELECT LOWER(object_type || ' ' || object_name) AS name FROM user_objects WHERE status <> 'VALID' ORDER BY 1) LOOP
        say('LOOK: ' || r.name || ' does not compile');
    END LOOP;
    say('DONE. All 10 parts are in. Go on with the next step in README.md.');
END;
/

-- After an error SQL Workshop shows the lines from above only with the next statement. This is it.
BEGIN
    DBMS_OUTPUT.PUT_LINE('The end of the script.');
END;
/
