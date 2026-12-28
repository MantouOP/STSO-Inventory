-- =====================================================================
-- STSO Inventory & Loan Database
-- 22_teacher_sign_in.sql  (a second sign-in step for teachers, and two logs)
--
-- A password alone no longer opens the teachers' app. The contract, and what
-- each step is for, is in docs/TEACHER_SIGN_IN.md.
--
--   teacher_access  one line for each APEX account that may work here: whose it
--                   is, the key that its phone app shares, and the wrong tries
--   teacher_code    the printed codes. Only a hash is kept, and each works once.
--   teacher_start   start codes. One ties an account to a teacher.
--   teacher_device  computers that are remembered for 30 days (hash of a key)
--   teacher_pass    the APEX sessions that did the second step
--   activity_log    who did what, and when. Nobody can change a line.
--   error_log       errors that nobody expected, for whoever looks after the app
--   stso_log        writes both logs
--   stso_guard      the second step, and the jobs guard_* of TODO_ACTION
--   trg_log_*       notes what is changed on the record pages of the APEX app
--   trg_in_*        refuses changes from the teachers' app before the second step
--
-- FROM THE MOMENT THIS HAS RUN nobody gets into the teachers' app without a start
-- code. Make them right away, in SQL Workshop > SQL Commands, and give every
-- teacher their own, by hand:
--     BEGIN stso_guard.print_start_codes; END;
-- Reading the other pages of the app (All Records) is only closed when the
-- authorization scheme of docs/TEACHER_SIGN_IN.md is set in App Builder. Do both.
--
-- To take the second step away again: DROP PACKAGE stso_guard. The logs and
-- everybody's set-up stay, and running this file again puts the step back.
--
-- These tables are outside the 8-table design. No ORDS calls. Run after
-- 09_rest_api.sql, 10_teacher_todo.sql and 13_student_login.sql, and again whenever
-- the tables of 01 were made again. Safe to re-run: nothing that was set up or
-- logged is lost. Tests: 23_teacher_sign_in_tests.sql.
--
-- Errors: -20800 unknown job, -20801 sign in first, -20802 ... -20809 the jobs,
--         -20820 the activity log cannot be changed.
-- Dates are Malaysia time: CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24.
-- =====================================================================

DECLARE
    v_n PLS_INTEGER;

    -- The columns of the activity log. No foreign keys: a line stays true when the loan,
    -- the member or the teacher is gone. It names no student, only their number.
    c_log CONSTANT VARCHAR2(1000) := q'~
CREATE TABLE activity_log (
    log_id     NUMBER(12)     NOT NULL,
    at_time    DATE           NOT NULL,
    kind       VARCHAR2(6)    NOT NULL,
    what       VARCHAR2(30)   NOT NULL,
    who        VARCHAR2(80),
    app_user   VARCHAR2(255),
    loan_id    NUMBER(8),
    member_id  NUMBER(6),
    codes      VARCHAR2(400),
    detail     VARCHAR2(400),
    CONSTRAINT pk_activity_log PRIMARY KEY (log_id)
)~';

    FUNCTION missing (p_name IN VARCHAR2) RETURN BOOLEAN IS
        v_found PLS_INTEGER;
    BEGIN
        SELECT COUNT(*) INTO v_found FROM user_objects WHERE object_name = p_name;
        RETURN v_found = 0;
    END missing;
BEGIN
    IF missing('TEACHER_ACCESS') THEN
        EXECUTE IMMEDIATE q'~
CREATE TABLE teacher_access (
    app_user      VARCHAR2(255)  NOT NULL,
    teacher_id    NUMBER(4),
    app_key       VARCHAR2(40),
    new_key       VARCHAR2(40),
    last_step     NUMBER(12)     DEFAULT 0 NOT NULL,
    code_salt     VARCHAR2(32),
    failed_count  NUMBER(2)      DEFAULT 0 NOT NULL,
    wrong_row     NUMBER(4)      DEFAULT 0 NOT NULL,
    locked_until  DATE,
    lock_day      DATE,
    lock_count    NUMBER(3)      DEFAULT 0 NOT NULL,
    ready_at      DATE,
    last_in       DATE,
    last_from     VARCHAR2(60),
    created_at    DATE           NOT NULL,
    CONSTRAINT pk_teacher_access  PRIMARY KEY (app_user),
    CONSTRAINT ck_teacher_access  CHECK (app_user = UPPER(app_user)),
    CONSTRAINT fk_teacher_access  FOREIGN KEY (teacher_id) REFERENCES teacher (teacher_id) ON DELETE CASCADE
)~';
    END IF;

    IF missing('TEACHER_CODE') THEN
        EXECUTE IMMEDIATE q'~
CREATE TABLE teacher_code (
    app_user   VARCHAR2(255)  NOT NULL,
    code_hash  VARCHAR2(64)   NOT NULL,
    used_at    DATE,
    CONSTRAINT pk_teacher_code PRIMARY KEY (app_user, code_hash),
    CONSTRAINT fk_teacher_code FOREIGN KEY (app_user) REFERENCES teacher_access (app_user) ON DELETE CASCADE
)~';
    END IF;

    IF missing('TEACHER_START') THEN
        EXECUTE IMMEDIATE q'~
CREATE TABLE teacher_start (
    code_hash   VARCHAR2(64)   NOT NULL,
    teacher_id  NUMBER(4)      NOT NULL,
    made_by     VARCHAR2(255)  NOT NULL,
    made_at     DATE           NOT NULL,
    expires_at  DATE           NOT NULL,
    CONSTRAINT pk_teacher_start         PRIMARY KEY (code_hash),
    CONSTRAINT uq_teacher_start_teacher UNIQUE (teacher_id),
    CONSTRAINT fk_teacher_start         FOREIGN KEY (teacher_id) REFERENCES teacher (teacher_id) ON DELETE CASCADE
)~';
    END IF;

    IF missing('TEACHER_DEVICE') THEN
        EXECUTE IMMEDIATE q'~
CREATE TABLE teacher_device (
    token_hash  VARCHAR2(64)   NOT NULL,
    old_hash    VARCHAR2(64),
    app_user    VARCHAR2(255)  NOT NULL,
    label       VARCHAR2(60),
    added_at    DATE           NOT NULL,
    used_at     DATE           NOT NULL,
    expires_at  DATE           NOT NULL,
    CONSTRAINT pk_teacher_device PRIMARY KEY (token_hash),
    CONSTRAINT fk_teacher_device FOREIGN KEY (app_user) REFERENCES teacher_access (app_user) ON DELETE CASCADE
)~';
    END IF;

    IF missing('TEACHER_PASS') THEN
        EXECUTE IMMEDIATE q'~
CREATE TABLE teacher_pass (
    app_session  VARCHAR2(40)   NOT NULL,
    app_user     VARCHAR2(255)  NOT NULL,
    stage        VARCHAR2(5)    NOT NULL,
    passed_at    DATE           NOT NULL,
    expires_at   DATE           NOT NULL,
    CONSTRAINT pk_teacher_pass PRIMARY KEY (app_session, app_user),
    CONSTRAINT ck_teacher_pass CHECK (stage IN ('SETUP', 'IN')),
    CONSTRAINT fk_teacher_pass FOREIGN KEY (app_user) REFERENCES teacher_access (app_user) ON DELETE CASCADE
)~';
    END IF;

    IF missing('ERROR_LOG') THEN
        EXECUTE IMMEDIATE q'~
CREATE TABLE error_log (
    error_id   NUMBER(10)      GENERATED BY DEFAULT ON NULL AS IDENTITY,
    at_time    DATE            NOT NULL,
    place      VARCHAR2(60),
    code       NUMBER,
    words      VARCHAR2(1000),
    trace      VARCHAR2(1000),
    app_user   VARCHAR2(255),
    CONSTRAINT pk_error_log PRIMARY KEY (error_id)
)~';
    END IF;

    IF missing('ACTIVITY_LOG_SEQ') THEN
        EXECUTE IMMEDIATE 'CREATE SEQUENCE activity_log_seq';
    END IF;

    -- An immutable table: Oracle itself refuses to change a line, and to delete one that
    -- is less than a year old. Where that kind of table is not allowed, an ordinary one
    -- with a trigger that refuses the same.
    IF missing('ACTIVITY_LOG') THEN
        BEGIN
            EXECUTE IMMEDIATE REPLACE(c_log, 'CREATE TABLE', 'CREATE IMMUTABLE TABLE')
                || ' NO DROP UNTIL 0 DAYS IDLE NO DELETE UNTIL 365 DAYS AFTER INSERT';
        EXCEPTION
            WHEN OTHERS THEN
                DBMS_OUTPUT.PUT_LINE('Activity log: an ordinary table with a trigger, because ' || SQLERRM);
                EXECUTE IMMEDIATE c_log;
        END;
    END IF;

    BEGIN
        EXECUTE IMMEDIATE 'SELECT COUNT(*) FROM user_immutable_tables WHERE table_name = ''ACTIVITY_LOG''' INTO v_n;
    EXCEPTION
        WHEN OTHERS THEN
            v_n := 0;
    END;
    IF v_n = 0 THEN
        EXECUTE IMMEDIATE q'~
CREATE OR REPLACE TRIGGER trg_activity_log_keep
BEFORE UPDATE OR DELETE ON activity_log
FOR EACH ROW
BEGIN
    IF UPDATING OR :OLD.at_time > CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24 - 365 THEN
        RAISE_APPLICATION_ERROR(-20820, 'The activity log cannot be changed.');
    END IF;
END;~';
    END IF;
END;
/

-- ---------------------------------------------------------------------
-- stso_log: the two logs
-- ---------------------------------------------------------------------
CREATE OR REPLACE PACKAGE stso_log AS

    c_keep_days    CONSTANT PLS_INTEGER := 730;   -- the activity log: two years
    c_error_days   CONSTANT PLS_INTEGER := 90;    -- the error log
    c_errors_a_day CONSTANT PLS_INTEGER := 300;   -- then it stops, so that nobody can fill the disk

    -- One line in the activity log, in the transaction of the caller: it is saved together
    -- with what it is about, or not at all. p_kind: 'sign' signing in, 'job' a button of the
    -- teachers' app, 'record' a change on the record pages.
    PROCEDURE note (p_what      IN VARCHAR2,
                    p_kind      IN VARCHAR2 DEFAULT 'sign',
                    p_loan_id   IN NUMBER   DEFAULT NULL,
                    p_member_id IN NUMBER   DEFAULT NULL,
                    p_codes     IN VARCHAR2 DEFAULT NULL,
                    p_detail    IN VARCHAR2 DEFAULT NULL,
                    p_user      IN VARCHAR2 DEFAULT NULL);

    -- From here to the end of this transaction every change belongs to a job that is in the log.
    PROCEDURE job_started;

    -- What the triggers trg_log_* call for a row that was changed on a record page
    PROCEDURE row_changed (p_table IN VARCHAR2, p_key IN VARCHAR2, p_what IN VARCHAR2, p_columns IN VARCHAR2);

    -- One line in the error log, saved at once. Gives its number, or NULL.
    FUNCTION error (p_place IN VARCHAR2, p_code IN NUMBER, p_words IN VARCHAR2, p_trace IN VARCHAR2) RETURN NUMBER;

    -- Removes what is too old from both logs. Saved at once.
    PROCEDURE tidy;

END stso_log;
/

CREATE OR REPLACE PACKAGE BODY stso_log AS

    g_job_tx  VARCHAR2(60);   -- the transaction of the job that is running now

    FUNCTION now_myt RETURN DATE IS
    BEGIN
        RETURN CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24;
    END now_myt;

    PROCEDURE write_line (p_what IN VARCHAR2, p_kind IN VARCHAR2, p_who IN VARCHAR2, p_user IN VARCHAR2, p_loan_id IN NUMBER,
                          p_member_id IN NUMBER, p_codes IN VARCHAR2, p_detail IN VARCHAR2) IS
        v_now DATE := now_myt;
    BEGIN
        INSERT INTO activity_log (log_id, at_time, kind, what, who, app_user, loan_id, member_id, codes, detail)
        VALUES (activity_log_seq.NEXTVAL, v_now, p_kind, SUBSTR(p_what, 1, 30), p_who, p_user, p_loan_id,
                p_member_id, SUBSTRB(p_codes, 1, 400), SUBSTRB(p_detail, 1, 400));
    END write_line;

    PROCEDURE note (p_what      IN VARCHAR2,
                    p_kind      IN VARCHAR2 DEFAULT 'sign',
                    p_loan_id   IN NUMBER   DEFAULT NULL,
                    p_member_id IN NUMBER   DEFAULT NULL,
                    p_codes     IN VARCHAR2 DEFAULT NULL,
                    p_detail    IN VARCHAR2 DEFAULT NULL,
                    p_user      IN VARCHAR2 DEFAULT NULL) IS
        v_user VARCHAR2(255) := UPPER(NVL(p_user, SYS_CONTEXT('APEX$SESSION', 'APP_USER')));
        v_who  teacher.full_name%TYPE;
    BEGIN
        SELECT MAX(t.full_name) INTO v_who
          FROM teacher_access a
          JOIN teacher t ON t.teacher_id = a.teacher_id
         WHERE a.app_user = v_user;
        write_line(p_what, p_kind, v_who, v_user, p_loan_id, p_member_id, p_codes, p_detail);
    END note;

    PROCEDURE job_started IS
    BEGIN
        g_job_tx := DBMS_TRANSACTION.LOCAL_TRANSACTION_ID(TRUE);
    END job_started;

    PROCEDURE row_changed (p_table IN VARCHAR2, p_key IN VARCHAR2, p_what IN VARCHAR2, p_columns IN VARCHAR2) IS
        v_detail VARCHAR2(400) := SUBSTR(p_table || ' ' || p_key || CASE WHEN p_columns IS NOT NULL THEN ': ' || p_columns END, 1, 400);
        v_id     NUMBER := TO_NUMBER(REGEXP_SUBSTR(p_key, '^[0-9]{1,9}') DEFAULT NULL ON CONVERSION ERROR);   -- whose record it is
    BEGIN
        IF g_job_tx = DBMS_TRANSACTION.LOCAL_TRANSACTION_ID THEN
            RETURN;   -- a button of the To do list: its job is in the log already
        END IF;
        IF p_table = 'teacher' THEN
            -- Oracle does not let this trigger read the table that is being changed.
            write_line(p_what, 'record', NULL, UPPER(SYS_CONTEXT('APEX$SESSION', 'APP_USER')), NULL, NULL, NULL, v_detail);
        ELSE
            note(p_what, 'record',
                 p_loan_id   => CASE WHEN p_table IN ('loan', 'loan_item') THEN v_id END,
                 p_member_id => CASE WHEN p_table = 'member' THEN v_id END,
                 p_detail    => v_detail);
        END IF;
    END row_changed;

    -- The first line of a message without the values in it: Oracle 23ai puts those of the
    -- row into some errors, and they can be an IC number.
    FUNCTION no_values (p_text IN VARCHAR2) RETURN VARCHAR2 IS
    BEGIN
        RETURN SUBSTR(REGEXP_REPLACE(REGEXP_REPLACE(REGEXP_SUBSTR(p_text, '[^' || CHR(10) || ']+'),
                                                    '''[^'']*''', '''...'''), '[0-9]{6,}', '...'), 1, 1000);
    END no_values;

    FUNCTION error (p_place IN VARCHAR2, p_code IN NUMBER, p_words IN VARCHAR2, p_trace IN VARCHAR2) RETURN NUMBER IS
        PRAGMA AUTONOMOUS_TRANSACTION;
        v_now   DATE := now_myt;
        v_user  VARCHAR2(255) := UPPER(SYS_CONTEXT('APEX$SESSION', 'APP_USER'));
        v_words error_log.words%TYPE := no_values(p_words);
        v_n     PLS_INTEGER;
        v_id    NUMBER;
    BEGIN
        SELECT COUNT(*) INTO v_n FROM error_log WHERE at_time > v_now - 1;
        IF v_n < c_errors_a_day THEN
            INSERT INTO error_log (at_time, place, code, words, trace, app_user)
            VALUES (v_now, SUBSTR(p_place, 1, 60), p_code, v_words, SUBSTR(p_trace, 1, 1000), v_user)
            RETURNING error_id INTO v_id;
        END IF;
        COMMIT;
        RETURN v_id;
    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK;
            RETURN NULL;
    END error;

    PROCEDURE tidy IS
        PRAGMA AUTONOMOUS_TRANSACTION;
        v_now    DATE := now_myt;
        v_n      PLS_INTEGER;
        v_kept   PLS_INTEGER;
        v_id     NUMBER;
    BEGIN
        DELETE FROM error_log WHERE at_time < v_now - c_error_days;
        COMMIT;
        SELECT COUNT(*) INTO v_n FROM activity_log WHERE at_time < v_now - c_keep_days AND ROWNUM = 1;
        IF v_n > 0 THEN
            BEGIN
                EXECUTE IMMEDIATE 'SELECT COUNT(*) FROM user_immutable_tables WHERE table_name = ''ACTIVITY_LOG''' INTO v_kept;
            EXCEPTION
                WHEN OTHERS THEN
                    v_kept := 0;
            END;
            IF v_kept > 0 THEN
                -- Not USER: in APEX the session belongs to APEX_PUBLIC_USER.
                EXECUTE IMMEDIATE 'BEGIN DBMS_IMMUTABLE_TABLE.DELETE_EXPIRED_ROWS(SYS_CONTEXT(''USERENV'', ''CURRENT_SCHEMA''), ''ACTIVITY_LOG'', :before, :n); END;'
                    USING IN CAST(v_now - c_keep_days AS TIMESTAMP WITH TIME ZONE), OUT v_n;
            ELSE
                EXECUTE IMMEDIATE 'DELETE FROM activity_log WHERE at_time < :before' USING v_now - c_keep_days;
            END IF;
        END IF;
        COMMIT;
    EXCEPTION
        WHEN OTHERS THEN   -- cleaning up must never stop anybody from signing in, but it says so under Errors
            ROLLBACK;
            v_id := error('stso_log.tidy', SQLCODE, SQLERRM, DBMS_UTILITY.FORMAT_ERROR_BACKTRACE);
    END tidy;

END stso_log;
/

-- ---------------------------------------------------------------------
-- stso_guard: the second step
-- ---------------------------------------------------------------------
CREATE OR REPLACE PACKAGE stso_guard AS

    c_pass_hrs    CONSTANT PLS_INTEGER := 12;   -- then a code again, also when the page stayed open
    c_device_days CONSTANT PLS_INTEGER := 30;   -- "Remember this computer"
    c_start_days  CONSTANT PLS_INTEGER := 7;    -- a start code that nobody used
    c_setup_mins  CONSTANT PLS_INTEGER := 60;   -- between a start code and the end of the set-up
    c_page_codes  CONSTANT PLS_INTEGER := 20;   -- on the printed page of somebody without a phone app
    c_spare_codes CONSTANT PLS_INTEGER := 10;   -- on that of somebody with one
    c_max_row     CONSTANT PLS_INTEGER := 15;   -- wrong codes in a row, then only a start code helps

    TYPE t_codes IS TABLE OF VARCHAR2(9);

    -- For SQL Workshop: a start code for one teacher, or for everybody who has none yet.
    -- Prints them (server output on) and saves them.
    PROCEDURE print_start_codes (p_teacher_id IN NUMBER DEFAULT NULL);

    -- What stso_todo asks, about the account and the APEX session of this call.
    -- state: 'in', or what has to be done first: 'code', 'setup' or 'start'
    FUNCTION  state RETURN VARCHAR2;
    FUNCTION  current_teacher RETURN NUMBER;   -- NULL unless the state is 'in'
    PROCEDURE before_job (p_job IN VARCHAR2, o_state OUT VARCHAR2);
    PROCEDURE teacher_ajax;                    -- the jobs guard_*

    -- For the authorization scheme of the APEX app: RETURN stso_guard.page_allowed(:APP_PAGE_ID);
    FUNCTION  page_allowed (p_page_id IN NUMBER) RETURN BOOLEAN;

    -- The steps, with the account and the session spelled out. None of them commits.
    -- o_error is NULL when it worked, or words that can be shown.
    FUNCTION  state_of (p_user IN VARCHAR2, p_session IN VARCHAR2) RETURN VARCHAR2;
    PROCEDURE make_start (p_teacher_id IN NUMBER, p_by IN VARCHAR2, o_code OUT VARCHAR2, o_expires OUT DATE);
    PROCEDURE use_start  (p_user IN VARCHAR2, p_session IN VARCHAR2, p_code IN VARCHAR2, o_error OUT VARCHAR2);
    FUNCTION  new_key    (p_user IN VARCHAR2) RETURN VARCHAR2;                        -- in base32, for the phone
    PROCEDURE keep_key   (p_user IN VARCHAR2, p_code IN VARCHAR2, o_error OUT VARCHAR2);
    FUNCTION  new_codes  (p_user IN VARCHAR2, p_count IN PLS_INTEGER) RETURN t_codes;  -- the old ones stop working
    PROCEDURE sign_in    (p_user IN VARCHAR2, p_session IN VARCHAR2, p_code IN VARCHAR2, p_remember IN VARCHAR2,
                          p_label IN VARCHAR2, o_token OUT VARCHAR2, o_error OUT VARCHAR2);
    PROCEDURE device_in  (p_user IN VARCHAR2, p_session IN VARCHAR2, p_token IN VARCHAR2, p_label IN VARCHAR2,
                          o_token OUT VARCHAR2, o_error OUT VARCHAR2);
    -- A code again, right before something that would let somebody else in
    PROCEDURE fresh_code (p_user IN VARCHAR2, p_code IN VARCHAR2, o_error OUT VARCHAR2);
    PROCEDURE turn_off   (p_teacher_id IN NUMBER);

    -- The 6 numbers of an authenticator app (RFC 6238: HMAC-SHA1, 30 seconds). p_key in hex.
    FUNCTION  totp (p_key IN VARCHAR2, p_step IN NUMBER) RETURN VARCHAR2;
    FUNCTION  step_now RETURN NUMBER;
    FUNCTION  base32 (p_hex IN VARCHAR2) RETURN VARCHAR2;

END stso_guard;
/

CREATE OR REPLACE PACKAGE BODY stso_guard AS

    c_tries       CONSTANT PLS_INTEGER := 5;
    c_lock_mins   CONSTANT PLS_INTEGER := 15;
    c_lock_again  CONSTANT PLS_INTEGER := 60;    -- a second time on the same day
    c_same_time   CONSTANT PLS_INTEGER := 60;    -- seconds: two tabs that open together
    c_rounds      CONSTANT PLS_INTEGER := 2000;  -- PBKDF2: a code is random, so it needs fewer than a password
    c_start_salt  CONSTANT VARCHAR2(32) := '5354534F2D73746172742D636F646573';

    c_wrong    CONSTANT VARCHAR2(200) := 'That code is not right. Check it and try again.';
    c_used     CONSTANT VARCHAR2(200) := 'That code was used already. Take the next one.';
    c_blocked  CONSTANT VARCHAR2(300) := 'Too many wrong codes in a row. Ask another teacher for a new start code. '
                                      || 'If it was not you who tried, change your password: somebody else knows it.';
    c_forgot   CONSTANT VARCHAR2(200) := 'This computer is not remembered any more. Type a code.';

    FUNCTION now_myt RETURN DATE IS
    BEGIN
        RETURN CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24;
    END now_myt;

    FUNCTION this_user RETURN VARCHAR2 IS
    BEGIN
        RETURN UPPER(SYS_CONTEXT('APEX$SESSION', 'APP_USER'));
    END this_user;

    FUNCTION this_session RETURN VARCHAR2 IS
    BEGIN
        RETURN SUBSTR(SYS_CONTEXT('APEX$SESSION', 'APP_SESSION'), 1, 40);
    END this_session;

    FUNCTION sha256 (p_text IN VARCHAR2) RETURN VARCHAR2 IS
        v_hex VARCHAR2(64);
    BEGIN
        SELECT RAWTOHEX(STANDARD_HASH(p_text, 'SHA256')) INTO v_hex FROM dual;
        RETURN v_hex;
    END sha256;

    -- =================================================================
    -- The numbers of an authenticator app
    -- =================================================================
    FUNCTION hmac_sha1 (p_key IN RAW, p_msg IN RAW) RETURN RAW IS   -- p_key: at most 64 bytes
        v_key  RAW(64) := UTL_RAW.CONCAT(p_key, UTL_RAW.COPIES(HEXTORAW('00'), 64 - UTL_RAW.LENGTH(p_key)));
        v_ipad RAW(64) := UTL_RAW.BIT_XOR(v_key, UTL_RAW.COPIES(HEXTORAW('36'), 64));
        v_opad RAW(64) := UTL_RAW.BIT_XOR(v_key, UTL_RAW.COPIES(HEXTORAW('5C'), 64));
        v_mac  RAW(20);
    BEGIN
        SELECT STANDARD_HASH(UTL_RAW.CONCAT(v_opad, STANDARD_HASH(UTL_RAW.CONCAT(v_ipad, p_msg), 'SHA1')), 'SHA1')
          INTO v_mac
          FROM dual;
        RETURN v_mac;
    END hmac_sha1;

    FUNCTION totp (p_key IN VARCHAR2, p_step IN NUMBER) RETURN VARCHAR2 IS
        v_mac VARCHAR2(40) := RAWTOHEX(hmac_sha1(HEXTORAW(p_key), HEXTORAW(LPAD(TO_CHAR(p_step, 'FMXXXXXXXXXXXXXXXX'), 16, '0'))));
        v_at  PLS_INTEGER  := TO_NUMBER(SUBSTR(v_mac, 40, 1), 'X');
    BEGIN
        RETURN LPAD(TO_CHAR(MOD(BITAND(TO_NUMBER(SUBSTR(v_mac, v_at * 2 + 1, 8), 'XXXXXXXX'), 2147483647), 1000000)), 6, '0');
    END totp;

    FUNCTION step_now RETURN NUMBER IS
    BEGIN
        RETURN FLOOR(ROUND((CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) - DATE '1970-01-01') * 86400) / 30);
    END step_now;

    FUNCTION base32 (p_hex IN VARCHAR2) RETURN VARCHAR2 IS   -- a multiple of 5 bytes
        v_out VARCHAR2(200);
        v_n   NUMBER;
    BEGIN
        FOR i IN 0 .. LENGTH(p_hex) / 10 - 1 LOOP
            v_n := TO_NUMBER(SUBSTR(p_hex, i * 10 + 1, 10), 'XXXXXXXXXX');
            FOR k IN REVERSE 0 .. 7 LOOP
                v_out := v_out || SUBSTR('ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', MOD(TRUNC(v_n / POWER(32, k)), 32) + 1, 1);
            END LOOP;
        END LOOP;
        RETURN v_out;
    END base32;

    -- =================================================================
    -- Accounts, codes and wrong tries
    -- =================================================================

    -- A code as somebody types it: small letters, spaces and hyphens do not matter.
    FUNCTION tidy_code (p_code IN VARCHAR2) RETURN VARCHAR2 IS
    BEGIN
        RETURN UPPER(REGEXP_REPLACE(SUBSTR(p_code, 1, 40), '[[:space:]-]', ''));
    END tidy_code;

    FUNCTION with_hyphen (p_code IN VARCHAR2) RETURN VARCHAR2 IS
    BEGIN
        RETURN SUBSTR(p_code, 1, 4) || '-' || SUBSTR(p_code, 5, 4);
    END with_hyphen;

    -- The line of this account, held until the end of the transaction, so that many
    -- tries at the same moment are still counted one by one
    FUNCTION hold (p_user IN VARCHAR2) RETURN teacher_access%ROWTYPE IS
        v_user VARCHAR2(255) := UPPER(p_user);
        v_now  DATE := now_myt;
        v_acc  teacher_access%ROWTYPE;
    BEGIN
        BEGIN
            INSERT INTO teacher_access (app_user, created_at) VALUES (v_user, v_now);
        EXCEPTION
            WHEN DUP_VAL_ON_INDEX THEN NULL;
        END;
        SELECT * INTO v_acc FROM teacher_access WHERE app_user = v_user FOR UPDATE;
        RETURN v_acc;
    END hold;

    FUNCTION wait_words (p_until IN DATE, p_now IN DATE) RETURN VARCHAR2 IS
    BEGIN
        RETURN stso_secure.wait_words(ROUND((p_until - p_now) * 86400));
    END wait_words;

    -- Whose account is this? The teacher it was set up for, or the one with this email or
    -- username on the Teachers list. NULL: nobody's yet.
    FUNCTION owner_of (p_acc IN teacher_access%ROWTYPE) RETURN NUMBER IS
        v_id NUMBER;
    BEGIN
        IF p_acc.ready_at IS NOT NULL THEN
            RETURN p_acc.teacher_id;
        END IF;
        SELECT MIN(teacher_id) INTO v_id
          FROM teacher
         WHERE UPPER(email) = p_acc.app_user OR UPPER(username) = p_acc.app_user;
        RETURN v_id;
    END owner_of;

    -- Counts a wrong code: 5 lock for 15 minutes, again on the same day for 60, and 15 in
    -- a row until there is a new start code. Gives the words for the page.
    FUNCTION count_wrong (p_acc IN teacher_access%ROWTYPE, p_now IN DATE) RETURN VARCHAR2 IS
        v_locks PLS_INTEGER;
        v_until DATE;
        v_row   PLS_INTEGER := LEAST(p_acc.wrong_row + 1, 9999);
    BEGIN
        IF v_row = c_max_row AND p_acc.ready_at IS NOT NULL THEN
            -- Only a start code helps now, so there is nothing to wait for.
            UPDATE teacher_access SET failed_count = 0, wrong_row = v_row, locked_until = NULL WHERE app_user = p_acc.app_user;
            stso_log.note('blocked', p_user => p_acc.app_user);
            RETURN c_blocked;
        ELSIF p_acc.failed_count + 1 >= c_tries THEN
            v_locks := CASE WHEN p_acc.lock_day = TRUNC(p_now) THEN LEAST(p_acc.lock_count + 1, 999) ELSE 1 END;
            v_until := p_now + CASE WHEN v_locks > 1 THEN c_lock_again ELSE c_lock_mins END / 1440;
        END IF;
        UPDATE teacher_access
           SET failed_count = CASE WHEN v_until IS NULL THEN failed_count + 1 ELSE 0 END,
               wrong_row    = v_row,
               locked_until = NVL(v_until, locked_until),
               lock_day     = CASE WHEN v_until IS NULL THEN lock_day ELSE TRUNC(p_now) END,
               lock_count   = NVL(v_locks, lock_count)
         WHERE app_user = p_acc.app_user;
        IF v_until IS NOT NULL THEN
            stso_log.note('locked', p_user => p_acc.app_user);
            RETURN wait_words(v_until, p_now);
        ELSIF p_acc.failed_count + 2 = c_tries THEN
            RETURN c_wrong || ' One more wrong code, and you have to wait '
                || CASE WHEN p_acc.lock_day = TRUNC(p_now) THEN c_lock_again ELSE c_lock_mins END || ' minutes.';
        END IF;
        RETURN c_wrong;
    END count_wrong;

    FUNCTION hash_code (p_code IN VARCHAR2, p_salt IN VARCHAR2) RETURN VARCHAR2 IS
    BEGIN
        RETURN stso_auth.pbkdf2_hex(p_code, p_salt, c_rounds);
    END hash_code;

    -- Uses up a code of this account. NULL when it was right, otherwise the words for the page.
    -- A code that was used before is not counted as a wrong try: only its owner has it.
    FUNCTION check_code (p_acc IN teacher_access%ROWTYPE, p_code IN VARCHAR2, p_now IN DATE) RETURN VARCHAR2 IS
        v_code VARCHAR2(40) := tidy_code(p_code);
        v_hash teacher_code.code_hash%TYPE;
        v_step NUMBER;
        v_n    PLS_INTEGER;
    BEGIN
        IF p_acc.wrong_row >= c_max_row THEN
            RETURN c_blocked;
        ELSIF p_acc.locked_until > p_now THEN
            RETURN wait_words(p_acc.locked_until, p_now);
        ELSIF v_code IS NULL THEN
            RETURN 'Type a code.';
        END IF;

        IF p_acc.app_key IS NOT NULL AND REGEXP_LIKE(v_code, '^[0-9]{6}$') THEN
            v_step := step_now;
            FOR s IN v_step - 1 .. v_step + 1 LOOP   -- a phone can be half a minute early or late
                IF totp(p_acc.app_key, s) = v_code THEN
                    IF s <= p_acc.last_step THEN
                        RETURN 'That code was used already. Wait until your phone shows the next one.';
                    END IF;
                    UPDATE teacher_access SET last_step = s WHERE app_user = p_acc.app_user;
                    RETURN NULL;
                END IF;
            END LOOP;
        ELSIF p_acc.code_salt IS NOT NULL AND REGEXP_LIKE(v_code, '^[A-Z0-9]{8}$') THEN
            v_hash := hash_code(v_code, p_acc.code_salt);
            UPDATE teacher_code
               SET used_at = p_now
             WHERE app_user = p_acc.app_user AND code_hash = v_hash AND used_at IS NULL;
            IF SQL%ROWCOUNT = 1 THEN
                RETURN NULL;
            END IF;
            SELECT COUNT(*) INTO v_n FROM teacher_code WHERE app_user = p_acc.app_user AND code_hash = v_hash;
            IF v_n > 0 THEN
                RETURN c_used;
            END IF;
        END IF;
        RETURN count_wrong(p_acc, p_now);
    END check_code;

    FUNCTION state_of (p_user IN VARCHAR2, p_session IN VARCHAR2) RETURN VARCHAR2 IS
        v_user  VARCHAR2(255) := UPPER(p_user);
        v_now   DATE := now_myt;
        v_acc   teacher_access%ROWTYPE;
        v_stage teacher_pass.stage%TYPE;
    BEGIN
        SELECT * INTO v_acc FROM teacher_access WHERE app_user = v_user;
        IF v_acc.teacher_id IS NULL THEN
            RETURN 'start';
        END IF;
        SELECT MAX(stage) INTO v_stage
          FROM teacher_pass
         WHERE app_user = v_user AND app_session = p_session AND expires_at > v_now;
        RETURN CASE
                   WHEN v_stage = 'IN' AND v_acc.ready_at IS NOT NULL THEN 'in'
                   WHEN v_stage = 'SETUP'                             THEN 'setup'
                   WHEN v_acc.ready_at IS NULL OR v_acc.wrong_row >= c_max_row THEN 'start'
                   ELSE 'code'
               END;
    EXCEPTION
        WHEN NO_DATA_FOUND THEN
            RETURN 'start';
    END state_of;

    PROCEDURE open_pass (p_user IN VARCHAR2, p_session IN VARCHAR2, p_stage IN VARCHAR2, p_now IN DATE) IS
    BEGIN
        IF p_session IS NULL THEN
            RAISE_APPLICATION_ERROR(-20801, 'Sign in to the teachers'' app first.');
        END IF;
        DELETE FROM teacher_pass
         WHERE expires_at <= p_now
            OR (app_user = p_user AND app_session = p_session);
        INSERT INTO teacher_pass (app_session, app_user, stage, passed_at, expires_at)
        VALUES (p_session, p_user, p_stage, p_now,
                p_now + CASE WHEN p_stage = 'IN' THEN c_pass_hrs / 24 ELSE c_setup_mins / 1440 END);
    END open_pass;

    -- The account is in. p_how: what the activity log says.
    PROCEDURE let_in (p_acc IN teacher_access%ROWTYPE, p_session IN VARCHAR2, p_how IN VARCHAR2, p_label IN VARCHAR2, p_now IN DATE) IS
        v_label VARCHAR2(60) := SUBSTRB(REGEXP_REPLACE(p_label, '[^A-Za-z0-9 ._()-]', ''), 1, 60);
    BEGIN
        open_pass(p_acc.app_user, p_session, 'IN', p_now);
        UPDATE teacher_access
           SET ready_at     = NVL(ready_at, p_now),
               last_in      = p_now,
               last_from    = v_label,
               -- A remembered computer does not open an account again that somebody is guessing at.
               failed_count = CASE WHEN p_how = 'in_device' AND wrong_row >= c_max_row THEN failed_count ELSE 0 END,
               locked_until = CASE WHEN p_how = 'in_device' AND wrong_row >= c_max_row THEN locked_until END,
               wrong_row    = CASE WHEN p_how = 'in_device' AND wrong_row >= c_max_row THEN wrong_row ELSE 0 END
         WHERE app_user = p_acc.app_user;
        stso_log.note(p_how, p_detail => v_label, p_user => p_acc.app_user);
    END let_in;

    -- =================================================================
    -- Start codes and the set-up
    -- =================================================================
    PROCEDURE make_start (p_teacher_id IN NUMBER, p_by IN VARCHAR2, o_code OUT VARCHAR2, o_expires OUT DATE) IS
        v_now  DATE := now_myt;
        v_name teacher.full_name%TYPE;
        v_code VARCHAR2(8);
        v_hash teacher_start.code_hash%TYPE;
    BEGIN
        SELECT MAX(full_name) INTO v_name FROM teacher WHERE teacher_id = p_teacher_id;
        IF v_name IS NULL THEN
            RAISE_APPLICATION_ERROR(-20802, 'That teacher is not on the Teachers list. Refresh the list.');
        END IF;
        v_code    := stso_secure.new_code;
        v_hash    := hash_code(v_code, c_start_salt);
        o_expires := v_now + c_start_days;
        DELETE FROM teacher_start WHERE teacher_id = p_teacher_id OR expires_at <= v_now;   -- only the newest works
        INSERT INTO teacher_start (code_hash, teacher_id, made_by, made_at, expires_at)
        VALUES (v_hash, p_teacher_id, SUBSTR(NVL(p_by, 'SQL Workshop'), 1, 255), v_now, o_expires);
        stso_log.note('give_start', p_detail => v_name, p_user => p_by);
        o_code := with_hyphen(v_code);
    END make_start;

    PROCEDURE print_start_codes (p_teacher_id IN NUMBER DEFAULT NULL) IS
        v_code  VARCHAR2(9);
        v_until DATE;
        v_n     PLS_INTEGER := 0;
    BEGIN
        FOR t IN (SELECT t.teacher_id, t.full_name
                    FROM teacher t
                   WHERE t.teacher_id = p_teacher_id
                      OR (p_teacher_id IS NULL
                          AND NOT EXISTS (SELECT 1 FROM teacher_access a WHERE a.teacher_id = t.teacher_id AND a.ready_at IS NOT NULL))
                   ORDER BY t.full_name) LOOP
            make_start(t.teacher_id, NULL, v_code, v_until);
            v_n := v_n + 1;
            DBMS_OUTPUT.PUT_LINE(v_code || '   ' || t.full_name);
        END LOOP;
        COMMIT;
        DBMS_OUTPUT.PUT_LINE(CASE WHEN v_n = 0 THEN 'Everybody is set up already. For a new code: BEGIN stso_guard.print_start_codes(1); END; with the number of the teacher.'
                                  ELSE 'Each works once, until ' || TO_CHAR(v_until, 'DD Mon YYYY, HH24:MI', 'NLS_DATE_LANGUAGE=ENGLISH') || '. Give every teacher their own, not in a group chat.' END);
    END print_start_codes;

    -- The start code stays good until the set-up is finished, in case the page is closed half way.
    -- An account that belongs to one teacher does not take the code of another: nobody can make
    -- a start code for a colleague and then work under that name.
    PROCEDURE use_start (p_user IN VARCHAR2, p_session IN VARCHAR2, p_code IN VARCHAR2, o_error OUT VARCHAR2) IS
        v_now     DATE := now_myt;
        v_acc     teacher_access%ROWTYPE := hold(p_user);
        v_code    VARCHAR2(40) := tidy_code(p_code);
        v_hash    teacher_start.code_hash%TYPE;
        v_teacher NUMBER;
        v_owner   NUMBER := owner_of(v_acc);
        v_name    teacher.full_name%TYPE;
    BEGIN
        IF v_acc.locked_until > v_now THEN
            o_error := wait_words(v_acc.locked_until, v_now);
            RETURN;
        ELSIF v_code IS NULL THEN
            o_error := 'Type your start code.';
            RETURN;
        END IF;
        v_hash := hash_code(v_code, c_start_salt);
        SELECT MAX(teacher_id) INTO v_teacher FROM teacher_start WHERE code_hash = v_hash AND expires_at > v_now;
        IF v_teacher IS NULL THEN
            o_error := count_wrong(v_acc, v_now);
            RETURN;
        ELSIF v_owner <> v_teacher THEN
            SELECT full_name INTO v_name FROM teacher WHERE teacher_id = v_owner;
            o_error := 'This account belongs to ' || v_name || '. Sign out, and sign in with your own account to use that code.';
            RETURN;
        END IF;

        -- Whatever was set up before stops here, also on another account of this teacher.
        DELETE FROM teacher_code   WHERE app_user = v_acc.app_user;
        DELETE FROM teacher_device WHERE app_user = v_acc.app_user;
        DELETE FROM teacher_pass   WHERE app_user = v_acc.app_user;
        DELETE FROM teacher_access WHERE teacher_id = v_teacher AND app_user <> v_acc.app_user;
        UPDATE teacher_access
           SET teacher_id = v_teacher, app_key = NULL, new_key = NULL, code_salt = NULL, last_step = 0, ready_at = NULL,
               failed_count = 0, wrong_row = 0, locked_until = NULL, lock_day = NULL, lock_count = 0
         WHERE app_user = v_acc.app_user;
        open_pass(v_acc.app_user, p_session, 'SETUP', v_now);
        stso_log.note('in_start', p_user => v_acc.app_user);
    END use_start;

    FUNCTION new_key (p_user IN VARCHAR2) RETURN VARCHAR2 IS
        v_key  VARCHAR2(40) := stso_secure.random_hex(20);
        v_user VARCHAR2(255) := UPPER(p_user);
    BEGIN
        UPDATE teacher_access SET new_key = v_key WHERE app_user = v_user;
        RETURN base32(v_key);
    END new_key;

    PROCEDURE keep_key (p_user IN VARCHAR2, p_code IN VARCHAR2, o_error OUT VARCHAR2) IS
        v_acc  teacher_access%ROWTYPE := hold(p_user);
        v_code VARCHAR2(40) := tidy_code(p_code);
        v_step NUMBER := step_now;
    BEGIN
        IF v_acc.new_key IS NULL THEN
            o_error := 'Start again: scan the square with your phone first.';
            RETURN;
        END IF;
        FOR s IN v_step - 1 .. v_step + 1 LOOP
            IF totp(v_acc.new_key, s) = v_code THEN
                UPDATE teacher_access SET app_key = new_key, new_key = NULL, last_step = s WHERE app_user = v_acc.app_user;
                stso_log.note('app_set', p_user => v_acc.app_user);
                RETURN;
            END IF;
        END LOOP;
        o_error := 'Those 6 numbers do not match. Type the ones your phone shows now. If it goes on, check that the phone sets its clock by itself.';
    END keep_key;

    FUNCTION new_codes (p_user IN VARCHAR2, p_count IN PLS_INTEGER) RETURN t_codes IS
        v_user  VARCHAR2(255) := UPPER(p_user);
        v_salt  teacher_access.code_salt%TYPE := stso_secure.random_hex(16);
        v_codes t_codes := t_codes();
        v_code  VARCHAR2(8);
        v_hash  teacher_code.code_hash%TYPE;
    BEGIN
        DELETE FROM teacher_code WHERE app_user = v_user;
        UPDATE teacher_access SET code_salt = v_salt WHERE app_user = v_user;
        WHILE v_codes.COUNT < p_count LOOP
            v_code := stso_secure.new_code;
            -- 8 numbers and no letter would look like something from the phone
            CONTINUE WHEN NOT REGEXP_LIKE(v_code, '[A-Z]') OR with_hyphen(v_code) MEMBER OF v_codes;
            v_hash := hash_code(v_code, v_salt);
            INSERT INTO teacher_code (app_user, code_hash) VALUES (v_user, v_hash);
            v_codes.EXTEND;
            v_codes(v_codes.COUNT) := with_hyphen(v_code);
        END LOOP;
        stso_log.note('codes_new', p_user => v_user);
        RETURN v_codes;
    END new_codes;

    -- =================================================================
    -- Signing in
    -- =================================================================
    PROCEDURE remember (p_user IN VARCHAR2, p_label IN VARCHAR2, p_now IN DATE, o_token OUT VARCHAR2) IS
        v_hash  teacher_device.token_hash%TYPE;
        v_label VARCHAR2(60) := SUBSTRB(REGEXP_REPLACE(p_label, '[^A-Za-z0-9 ._()-]', ''), 1, 60);
    BEGIN
        o_token := stso_secure.random_hex(32);
        v_hash  := sha256(o_token);
        DELETE FROM teacher_device WHERE expires_at <= p_now;
        -- ten at most: the one that was not used for the longest goes
        DELETE FROM teacher_device
         WHERE token_hash IN (SELECT token_hash FROM teacher_device WHERE app_user = p_user ORDER BY used_at DESC OFFSET 9 ROWS);
        INSERT INTO teacher_device (token_hash, app_user, label, added_at, used_at, expires_at)
        VALUES (v_hash, p_user, v_label, p_now, p_now, p_now + c_device_days);
    END remember;

    PROCEDURE sign_in (p_user IN VARCHAR2, p_session IN VARCHAR2, p_code IN VARCHAR2, p_remember IN VARCHAR2,
                       p_label IN VARCHAR2, o_token OUT VARCHAR2, o_error OUT VARCHAR2) IS
        v_now DATE := now_myt;
        v_acc teacher_access%ROWTYPE := hold(p_user);
    BEGIN
        IF v_acc.teacher_id IS NULL OR (v_acc.ready_at IS NULL AND state_of(p_user, p_session) <> 'setup') THEN
            o_error := 'Type your start code first.';
            RETURN;
        END IF;
        o_error := check_code(v_acc, p_code, v_now);
        IF o_error IS NOT NULL THEN
            RETURN;
        END IF;
        IF v_acc.ready_at IS NULL THEN   -- a code from the new page: the set-up is finished
            DELETE FROM teacher_start WHERE teacher_id = v_acc.teacher_id;
        END IF;
        let_in(v_acc, p_session, 'in_code', p_label, v_now);
        IF p_remember = '1' THEN
            remember(v_acc.app_user, p_label, v_now, o_token);
        END IF;
    END sign_in;

    -- The key of a remembered computer works once: every sign-in gives it the next one. An
    -- older key means that there is a copy of it somewhere, so that computer is forgotten.
    -- Within a minute it is only a second tab that opened at the same time.
    PROCEDURE device_in (p_user IN VARCHAR2, p_session IN VARCHAR2, p_token IN VARCHAR2, p_label IN VARCHAR2,
                         o_token OUT VARCHAR2, o_error OUT VARCHAR2) IS
        v_now  DATE := now_myt;
        v_acc  teacher_access%ROWTYPE;
        v_hash teacher_device.token_hash%TYPE;
        v_next teacher_device.token_hash%TYPE;
        v_dev  teacher_device%ROWTYPE;
        v_n    PLS_INTEGER;
        v_just PLS_INTEGER;
    BEGIN
        o_error := c_forgot;
        IF p_token IS NULL OR LENGTH(p_token) <> 64 OR NOT REGEXP_LIKE(p_token, '^[0-9A-Fa-f]{64}$') THEN
            RETURN;
        END IF;
        v_acc  := hold(p_user);
        v_hash := sha256(UPPER(p_token));
        IF state_of(p_user, p_session) = 'in' THEN   -- another tab of the same sign-in was a moment earlier
            o_error := NULL;
            RETURN;
        ELSIF v_acc.ready_at IS NULL THEN
            RETURN;
        END IF;
        BEGIN
            SELECT * INTO v_dev
              FROM teacher_device
             WHERE app_user = v_acc.app_user AND token_hash = v_hash AND expires_at > v_now
               FOR UPDATE;
        EXCEPTION
            WHEN NO_DATA_FOUND THEN
                SELECT COUNT(*), COUNT(CASE WHEN used_at > v_now - c_same_time / 86400 THEN 1 END)
                  INTO v_n, v_just
                  FROM teacher_device
                 WHERE app_user = v_acc.app_user AND old_hash = v_hash AND expires_at > v_now;
                IF v_just > 0 THEN
                    let_in(v_acc, p_session, 'in_device', p_label, v_now);
                    o_error := NULL;
                ELSIF v_n > 0 THEN
                    DELETE FROM teacher_device WHERE app_user = v_acc.app_user AND old_hash = v_hash;
                    stso_log.note('device_old', p_user => v_acc.app_user);
                END IF;
                RETURN;
        END;
        o_token := stso_secure.random_hex(32);
        v_next  := sha256(o_token);
        UPDATE teacher_device SET token_hash = v_next, old_hash = v_hash, used_at = v_now WHERE token_hash = v_hash;
        let_in(v_acc, p_session, 'in_device', p_label, v_now);
        o_error := NULL;
    END device_in;

    PROCEDURE fresh_code (p_user IN VARCHAR2, p_code IN VARCHAR2, o_error OUT VARCHAR2) IS
        v_now DATE := now_myt;
        v_acc teacher_access%ROWTYPE := hold(p_user);
    BEGIN
        o_error := check_code(v_acc, p_code, v_now);
        IF o_error IS NULL THEN
            UPDATE teacher_access SET failed_count = 0, wrong_row = 0 WHERE app_user = v_acc.app_user;
        END IF;
    END fresh_code;

    PROCEDURE turn_off (p_teacher_id IN NUMBER) IS
        v_name teacher.full_name%TYPE;
    BEGIN
        SELECT MAX(full_name) INTO v_name FROM teacher WHERE teacher_id = p_teacher_id;
        DELETE FROM teacher_start  WHERE teacher_id = p_teacher_id;
        DELETE FROM teacher_access WHERE teacher_id = p_teacher_id;   -- its codes, computers and sessions go with it
        stso_log.note('turn_off', p_detail => v_name);
    END turn_off;

    -- =================================================================
    -- What the rest of the app asks
    -- =================================================================
    FUNCTION state RETURN VARCHAR2 IS
    BEGIN
        RETURN state_of(this_user, this_session);
    END state;

    FUNCTION current_teacher RETURN NUMBER IS
        v_user VARCHAR2(255) := this_user;
        v_id   NUMBER;
    BEGIN
        IF state <> 'in' THEN
            RETURN NULL;
        END IF;
        SELECT teacher_id INTO v_id FROM teacher_access WHERE app_user = v_user;
        RETURN v_id;
    END current_teacher;

    -- The jobs that only read. Everything else is written in the activity log, so a job
    -- that somebody adds later and forgets here is logged, not lost.
    FUNCTION only_reads (p_job IN VARCHAR2) RETURN BOOLEAN IS
    BEGIN
        RETURN REGEXP_LIKE(p_job, '^(todo_summary|proof_(list|image)|login_list|sign_(list|view|find)'
                                  || '|store_(codes|find|repairs|check|check_view|check_tick)|club_(now|list|free|slip)|asset_list|mail_(list|look)|list_(start|check))$');
    END only_reads;

    PROCEDURE before_job (p_job IN VARCHAR2, o_state OUT VARCHAR2) IS
        v_id    NUMBER := TO_NUMBER(apex_application.g_x02 DEFAULT NULL ON CONVERSION ERROR);
        v_codes VARCHAR2(400);
    BEGIN
        o_state := state;
        IF o_state <> 'in' OR p_job IS NULL OR only_reads(p_job) THEN
            RETURN;
        END IF;
        v_id := CASE WHEN v_id BETWEEN 1 AND 999999 THEN TRUNC(v_id) END;
        IF p_job = 'uncollected' THEN   -- the page sends no codes, and the job may take them off the loan
            SELECT LISTAGG(instrument_code, ',') WITHIN GROUP (ORDER BY instrument_code) INTO v_codes
              FROM loan_item
             WHERE loan_id = v_id AND borrow_date IS NULL;
        ELSIF p_job IN ('handover', 'return', 'store_damage', 'store_fixed', 'club_lend', 'asset_note') THEN
            v_codes := REGEXP_REPLACE(SUBSTR(apex_application.g_x03, 1, 400), '[^A-Za-z0-9 ,._/-]', '');
        END IF;
        -- In the same transaction as the job: when a rule stops the job, this line goes too.
        stso_log.note(p_job, 'job',
            p_loan_id   => CASE WHEN p_job IN ('approve', 'reject', 'handover', 'uncollected', 'paid', 'return', 'sign_approve', 'proof_verify', 'proof_reject') THEN v_id END,
            p_member_id => CASE WHEN p_job LIKE 'login\_%' ESCAPE '\' THEN v_id END,
            p_codes     => v_codes,
            p_detail    => CASE
                               WHEN p_job LIKE 'club\_%' ESCAPE '\' AND v_id IS NOT NULL THEN 'club loan ' || v_id
                               -- the job adds exactly as many as the teacher saw, or none
                               WHEN p_job = 'list_save' THEN REGEXP_SUBSTR(apex_application.g_x04, '^[0-9]{1,4}$') || ' ' || REGEXP_SUBSTR(apex_application.g_x02, '^(students|instruments)$')
                           END);
        stso_log.job_started;
    END before_job;

    FUNCTION page_allowed (p_page_id IN NUMBER) RETURN BOOLEAN IS
    BEGIN
        RETURN NVL(p_page_id, 0) = 1 OR state = 'in';   -- page 1 is where the second step happens
    END page_allowed;

    -- ------------------------------------------------------------------
    -- teacher_ajax: the jobs guard_*. x02 a teacher or a line of the log, x03 a fresh code
    -- before something that lets somebody else in, x04 the code or key, x06 '1' to remember
    -- this computer, x07 its name ("Firefox on Windows").
    -- ------------------------------------------------------------------
    PROCEDURE teacher_ajax IS
        v_user    VARCHAR2(255) := this_user;
        v_session VARCHAR2(40)  := this_session;
        v_job     VARCHAR2(80)  := SUBSTR(apex_application.g_x01, 1, 20);
        v_id      NUMBER;
        v_state   VARCHAR2(10);
        v_before  teacher_access%ROWTYPE;   -- the account before this job: "last time", wrong codes
        v_acc     teacher_access%ROWTYPE;   -- and after it
        v_now     DATE := now_myt;
        v_error   VARCHAR2(400);
        v_msg     VARCHAR2(400);
        v_token   VARCHAR2(64);
        v_key     VARCHAR2(40);
        v_start   VARCHAR2(9);
        v_until   DATE;
        v_name    teacher.full_name%TYPE;
        v_codes   t_codes;
        v_kind    VARCHAR2(6);
        v_left    PLS_INTEGER;
        v_cur     SYS_REFCURSOR;

        PROCEDURE need_in IS
        BEGIN
            IF v_state <> 'in' THEN
                RAISE_APPLICATION_ERROR(-20801, 'Type your sign-in code first.');
            END IF;
        END need_in;

        -- Is it really this teacher at the keyboard? Sets v_error when the code is wrong.
        PROCEDURE need_fresh IS
        BEGIN
            need_in;
            fresh_code(v_user, apex_application.g_x03, v_error);
        END need_fresh;

        FUNCTION moment (p IN DATE) RETURN VARCHAR2 IS
        BEGIN
            RETURN TO_CHAR(p, 'YYYY-MM-DD HH24:MI');
        END moment;
    BEGIN
        -- the same guard as the other teacher_ajax procedures
        IF NVL(apex_application.g_flow_id, 0) <> 166554 OR NVL(apex_application.g_flow_step_id, 0) <> 1
           OR v_user IS NULL OR v_session IS NULL OR NOT apex_authentication.is_authenticated THEN
            RAISE_APPLICATION_ERROR(-20801, 'Teachers app sign-in required.');
        END IF;
        v_id    := TO_NUMBER(apex_application.g_x02 DEFAULT NULL ON CONVERSION ERROR);
        v_state := state_of(v_user, v_session);
        FOR a IN (SELECT * FROM teacher_access WHERE app_user = v_user) LOOP
            v_before := a;
        END LOOP;

        IF v_job = 'guard_state' THEN
            NULL;

        ELSIF v_job = 'guard_start' THEN
            use_start(v_user, v_session, apex_application.g_x04, v_error);

        ELSIF v_job = 'guard_device' THEN
            IF v_state <> 'in' THEN   -- another tab of the same sign-in may have been first
                device_in(v_user, v_session, apex_application.g_x04, apex_application.g_x07, v_token, v_error);
            END IF;

        ELSIF v_job = 'guard_code' THEN
            IF v_state <> 'in' THEN
                sign_in(v_user, v_session, apex_application.g_x04, apex_application.g_x06, apex_application.g_x07, v_token, v_error);
            END IF;

        ELSIF v_job = 'guard_app_new' THEN
            IF v_state <> 'setup' THEN
                need_fresh;
            END IF;
            IF v_error IS NULL THEN
                v_key := new_key(v_user);
            END IF;

        ELSIF v_job = 'guard_app_ok' THEN
            IF v_state NOT IN ('setup', 'in') THEN
                need_in;
            END IF;
            keep_key(v_user, apex_application.g_x04, v_error);
            IF v_error IS NULL AND v_state = 'setup' THEN   -- the phone works: the set-up is finished
                v_codes := new_codes(v_user, c_spare_codes);
                DELETE FROM teacher_start WHERE teacher_id = v_before.teacher_id;
                let_in(v_before, v_session, 'in_code', apex_application.g_x07, v_now);
            ELSIF v_error IS NULL THEN
                v_msg := 'Your phone is connected. Use its codes from now on.';
            END IF;

        ELSIF v_job = 'guard_codes' THEN
            IF v_state <> 'setup' THEN
                need_fresh;
            END IF;
            IF v_error IS NULL THEN
                v_codes := new_codes(v_user, CASE WHEN v_before.app_key IS NULL THEN c_page_codes ELSE c_spare_codes END);
            END IF;

        ELSIF v_job = 'guard_forget' THEN
            need_in;
            DELETE FROM teacher_device WHERE app_user = v_user;
            DELETE FROM teacher_pass   WHERE app_user = v_user AND app_session <> v_session;
            stso_log.note('forget');
            v_msg := 'Done. Every computer asks for a code the next time, this one too.';

        ELSIF v_job = 'guard_give' THEN
            need_fresh;
            IF v_error IS NULL THEN
                make_start(v_id, v_user, v_start, v_until);
                SELECT full_name INTO v_name FROM teacher WHERE teacher_id = v_id;
            END IF;

        ELSIF v_job = 'guard_off' THEN
            need_in;
            IF v_id = v_before.teacher_id THEN
                RAISE_APPLICATION_ERROR(-20803, 'You cannot turn off your own sign-in. Another teacher can.');
            END IF;
            need_fresh;
            IF v_error IS NULL THEN
                SELECT MAX(full_name) INTO v_name FROM teacher WHERE teacher_id = v_id;
                turn_off(v_id);
                v_msg := NVL(v_name, 'That teacher') || ' is signed out and needs a new start code to come back.';
            END IF;

        ELSIF v_job IN ('guard_me', 'guard_people', 'guard_log', 'guard_errors') THEN
            need_in;

        ELSE
            RAISE_APPLICATION_ERROR(-20800, 'Unknown job.');
        END IF;
        COMMIT;   -- always: a wrong code has to be counted

        v_state := state_of(v_user, v_session);
        FOR a IN (SELECT * FROM teacher_access WHERE app_user = v_user) LOOP
            v_acc := a;
        END LOOP;
        apex_json.open_object;
        apex_json.write('ok', v_error IS NULL);
        apex_json.write('message', NVL(v_error, v_msg), p_write_null => TRUE);
        apex_json.write('state', v_state);
        apex_json.write('app', v_acc.app_key IS NOT NULL);
        IF v_state = 'start' AND v_acc.ready_at IS NOT NULL THEN   -- 15 wrong codes in a row
            apex_json.write('blocked', TRUE);
        END IF;
        IF v_acc.locked_until > v_now THEN
            apex_json.write('wait', GREATEST(ROUND((v_acc.locked_until - v_now) * 86400), 1));
        END IF;
        IF v_state <> 'start' THEN
            SELECT MAX(t.full_name) INTO v_name
              FROM teacher_access a JOIN teacher t ON t.teacher_id = a.teacher_id
             WHERE a.app_user = v_user;
            apex_json.write('name', v_name);
        END IF;
        IF v_job IN ('guard_code', 'guard_device', 'guard_app_ok', 'guard_me') AND v_state = 'in' THEN
            SELECT COUNT(*) INTO v_left FROM teacher_code WHERE app_user = v_user AND used_at IS NULL;
            apex_json.write('codes_left', v_left);
            apex_json.write('last_in', moment(v_before.last_in));
            apex_json.write('last_from', v_before.last_from);
            apex_json.write('wrong', v_before.wrong_row);
        END IF;
        IF v_token IS NOT NULL THEN
            apex_json.write('device', v_token);
            apex_json.write('device_days', c_device_days);
        END IF;
        IF v_key IS NOT NULL THEN
            apex_json.write('key', v_key);
        END IF;
        IF v_codes IS NOT NULL THEN
            apex_json.open_array('codes');
            FOR i IN 1 .. v_codes.COUNT LOOP
                apex_json.write(v_codes(i));
            END LOOP;
            apex_json.close_array;
        END IF;
        IF v_start IS NOT NULL THEN
            SELECT full_name INTO v_name FROM teacher WHERE teacher_id = v_id;
            apex_json.write('start_code', v_start);
            apex_json.write('start_for', v_name);
            apex_json.write('expires', moment(v_until));
        END IF;

        IF v_job = 'guard_me' THEN
            apex_json.write('account', v_user);
            OPEN v_cur FOR
                SELECT label AS "label", TO_CHAR(added_at, 'YYYY-MM-DD HH24:MI') AS "added",
                       TO_CHAR(used_at, 'YYYY-MM-DD HH24:MI') AS "used", TO_CHAR(expires_at, 'YYYY-MM-DD') AS "until"
                  FROM teacher_device
                 WHERE app_user = v_user AND expires_at > v_now
                 ORDER BY used_at DESC;
            apex_json.write('devices', v_cur);

        ELSIF v_job = 'guard_people' THEN
            OPEN v_cur FOR
                SELECT t.teacher_id AS "teacher_id", t.full_name AS "name", a.app_user AS "account",
                       CASE
                           WHEN a.ready_at IS NOT NULL AND a.wrong_row >= c_max_row THEN 'blocked'
                           WHEN a.ready_at IS NOT NULL                              THEN 'ready'
                           WHEN s.code_hash IS NOT NULL                             THEN 'given'
                           ELSE 'none'
                       END AS "state",
                       CASE WHEN a.app_key IS NOT NULL THEN 1 END AS "app",
                       TO_CHAR(a.last_in, 'YYYY-MM-DD HH24:MI')    AS "last_in",
                       TO_CHAR(s.expires_at, 'YYYY-MM-DD HH24:MI') AS "start_until",
                       CASE WHEN a.app_user = v_user THEN 1 END    AS "you"
                  FROM teacher t
                  LEFT JOIN teacher_access a ON a.teacher_id = t.teacher_id
                  LEFT JOIN teacher_start s  ON s.teacher_id = t.teacher_id AND s.expires_at > v_now
                 ORDER BY t.full_name;
            apex_json.write('items', v_cur);

        ELSIF v_job = 'guard_log' THEN
            v_kind := CASE WHEN apex_application.g_x04 IN ('sign', 'job', 'record') THEN apex_application.g_x04 END;
            OPEN v_cur FOR
                SELECT l.log_id AS "id", TO_CHAR(l.at_time, 'YYYY-MM-DD HH24:MI') AS "at", l.kind AS "kind", l.what AS "what",
                       NVL(l.who, l.app_user) AS "who", l.loan_id AS "loan_id", NVL(m.full_name, b.full_name) AS "person",
                       l.codes AS "codes", l.detail AS "detail"
                  FROM activity_log l
                  LEFT JOIN member m ON m.member_id = l.member_id
                  LEFT JOIN loan x   ON x.loan_id = l.loan_id
                  LEFT JOIN member b ON b.member_id = x.member_id
                 WHERE (v_id IS NULL OR l.log_id < v_id)
                   AND (v_kind IS NULL OR l.kind = v_kind)
                 ORDER BY l.log_id DESC
                 FETCH FIRST 51 ROWS ONLY;   -- the page shows 50, and says when there are more
            apex_json.write('items', v_cur);

        ELSIF v_job = 'guard_errors' THEN
            OPEN v_cur FOR
                SELECT error_id AS "id", TO_CHAR(at_time, 'YYYY-MM-DD HH24:MI') AS "at", place AS "place", words AS "words"
                  FROM error_log
                 ORDER BY error_id DESC
                 FETCH FIRST 30 ROWS ONLY;
            apex_json.write('items', v_cur);
        END IF;
        apex_json.close_object;

        IF v_job IN ('guard_code', 'guard_device') AND v_state = 'in' THEN
            stso_log.tidy;
        END IF;
    EXCEPTION
        WHEN OTHERS THEN
            v_left := CASE WHEN SQLCODE = -20801 THEN 1 ELSE 0 END;
            ROLLBACK;
            v_msg := stso_todo.friendly(SQLCODE, SQLERRM);
            apex_json.open_object;
            apex_json.write('ok', FALSE);
            IF v_left = 1 AND v_state <> 'in' THEN   -- the page opens the step, as for every other job
                apex_json.write('guard', v_state);
            END IF;
            apex_json.write('message', v_msg);
            apex_json.close_object;
    END teacher_ajax;

END stso_guard;
/

-- ---------------------------------------------------------------------
-- trg_log_*: changes on the record pages (All Records) of the APEX app, which do not
-- go through a job. Only which columns changed, never their values. Made from the
-- tables as they are. A log that fails never stops the change itself.
-- trg_in_*: the teachers' app changes nothing in these tables before the second step,
-- also when somebody forgot the authorization scheme, or finds a page without it.
-- ---------------------------------------------------------------------
DECLARE
    v_key  VARCHAR2(400);
    v_cols VARCHAR2(8000);
BEGIN
    FOR t IN (SELECT table_name, LOWER(table_name) AS name
                FROM user_tables
               WHERE table_name IN ('MEMBER', 'TEACHER', 'SECTION', 'INSTRUMENT', 'LOAN', 'LOAN_ITEM', 'PAYMENT', 'RENTAL_RATE')) LOOP
        SELECT LISTAGG('NVL(:NEW.' || LOWER(cc.column_name) || ', :OLD.' || LOWER(cc.column_name) || ')', ' || '' '' || ')
                   WITHIN GROUP (ORDER BY cc.position)
          INTO v_key
          FROM user_constraints c
          JOIN user_cons_columns cc ON cc.constraint_name = c.constraint_name
         WHERE c.table_name = t.table_name
           AND c.constraint_type = 'P';
        v_cols := NULL;
        FOR c IN (SELECT LOWER(column_name) AS name FROM user_tab_columns WHERE table_name = t.table_name ORDER BY column_id) LOOP
            v_cols := v_cols || '        IF :OLD.' || c.name || ' <> :NEW.' || c.name
                   || ' OR (:OLD.' || c.name || ' IS NULL AND :NEW.' || c.name || ' IS NOT NULL)'
                   || ' OR (:OLD.' || c.name || ' IS NOT NULL AND :NEW.' || c.name || ' IS NULL) THEN'
                   || ' v_cols := v_cols || '', ' || c.name || '''; END IF;' || CHR(10);
        END LOOP;
        EXECUTE IMMEDIATE 'CREATE OR REPLACE TRIGGER trg_log_' || t.name || '
AFTER INSERT OR UPDATE OR DELETE ON ' || t.name || '
FOR EACH ROW
WHEN (SYS_CONTEXT(''APEX$SESSION'', ''APP_USER'') IS NOT NULL)
DECLARE
    v_cols VARCHAR2(400);
BEGIN
    IF UPDATING THEN
' || v_cols || '        IF v_cols IS NULL THEN RETURN; END IF;
    END IF;
    EXECUTE IMMEDIATE ''BEGIN stso_log.row_changed(:t, :k, :w, :c); END;''
        USING ''' || t.name || ''', ' || v_key || ',
              CASE WHEN INSERTING THEN ''row_add'' WHEN DELETING THEN ''row_remove'' ELSE ''row_change'' END, SUBSTR(v_cols, 3);
EXCEPTION
    WHEN OTHERS THEN NULL;
END;';
        EXECUTE IMMEDIATE 'CREATE OR REPLACE TRIGGER trg_in_' || t.name || '
BEFORE INSERT OR UPDATE OR DELETE ON ' || t.name || '
BEGIN
    stso_todo.only_when_in;
END;';
    END LOOP;
END;
/

-- What is left to do, for whoever runs this
DECLARE
    v_ready PLS_INTEGER;
    v_all   PLS_INTEGER;
BEGIN
    SELECT COUNT(*) INTO v_all FROM teacher;
    SELECT COUNT(DISTINCT teacher_id) INTO v_ready FROM teacher_access WHERE ready_at IS NOT NULL;
    DBMS_OUTPUT.PUT_LINE('The second sign-in step is on. ' || v_ready || ' of ' || v_all || ' teachers are set up.');
    IF v_ready < v_all THEN
        DBMS_OUTPUT.PUT_LINE('Start codes for the others:  BEGIN stso_guard.print_start_codes; END;');
    END IF;
END;
/
