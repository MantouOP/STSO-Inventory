-- =====================================================================
-- STSO Inventory & Loan Database
-- 10_teacher_todo.sql  (PL/SQL package behind the teachers' "To do" list)
--
-- The home page of the teachers' app lists every job waiting for a
-- teacher, each with its own button, so nobody has to edit records:
--   requests to decide        -> Approve / Reject (with a reason)
--   instruments to hand over  -> Handed over (the member signed on the website,
--                                or signs the paper slip now), or Not collected
--                                (nobody came: the instrument is free again)
--   fees not paid yet         -> Paid
--   instruments out on loan   -> Returned (the teacher signs it in,
--                                notes its condition; the loan closes
--                                when everything is back)
-- Each job is the same UPDATE or INSERT as 05_daily_operations.sql, so the
-- constraints in 01 and the triggers in 02 still check every business rule.
-- Dates are today in Malaysia (UTC+8), not the server's UTC date (see AGENTS.md).
-- Run after 03_views.sql.
--
-- In the APEX app (166554), page 1:
--   region "To do": Dynamic Content, PL/SQL Function Body returning a CLOB
--       RETURN stso_todo.render;
--     with Static ID and HTML DOM ID todo (the buttons refresh it by that id)
--   Ajax Callback process TODO_ACTION:
--       stso_todo.ajax;
-- A teacher's APEX username must match their email (or username) in
-- TEACHER. Anyone else signed in picks which teacher they act for.
-- With 22_teacher_sign_in.sql installed neither is enough any more: every
-- account belongs to one teacher and types a code before anything here answers
-- (docs/TEACHER_SIGN_IN.md).
-- =====================================================================

CREATE OR REPLACE PACKAGE stso_todo AS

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

END stso_todo;
/


CREATE OR REPLACE PACKAGE BODY stso_todo AS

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
                                                                   THEN ', ' || LOWER(ins.condition_grade) END AS brand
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

END stso_todo;
/
