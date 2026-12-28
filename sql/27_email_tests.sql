-- =====================================================================
-- STSO Inventory & Loan Database
-- 27_email_tests.sql  (testing 26_emails.sql, optional)
--
-- Not part of run_all.sql. No ORDS calls, and NOTHING IS SENT: these tests queue and
-- write emails, look at them, and take everything back. Run after 26 with server output
-- on. Handing them to APEX is tested by tests/oracle/mail_tests.sql, on the throw-away
-- database that GitHub starts.
--
-- Expected result: all tests PASS.
-- =====================================================================
SET SERVEROUTPUT ON

DECLARE
    g_pass     PLS_INTEGER := 0;
    g_fail     PLS_INTEGER := 0;
    c_email    CONSTANT VARCHAR2(40) := 'zt.emails@moe-dl.edu.my';
    v_today    DATE := TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24);
    v_due      DATE := LAST_DAY(ADD_MONTHS(v_today, 2));
    v_last     DATE := stso_mail.school_day(v_due);
    v_member   NUMBER;
    v_teacher  NUMBER;
    v_loan     NUMBER;
    v_code     VARCHAR2(20);
    v_n        PLS_INTEGER;
    v_to       VARCHAR2(200);
    v_subject  VARCHAR2(400);
    v_text     VARCHAR2(32767);
    v_html     VARCHAR2(32767);

    PROCEDURE yes (p_name IN VARCHAR2, p_true IN BOOLEAN) IS
    BEGIN
        IF p_true THEN g_pass := g_pass + 1; ELSE g_fail := g_fail + 1; END IF;
        DBMS_OUTPUT.PUT_LINE(CASE WHEN p_true THEN 'PASS  ' ELSE 'FAIL  ' END || p_name);
    END yes;

    PROCEDURE same (p_name IN VARCHAR2, p_is IN VARCHAR2, p_want IN VARCHAR2) IS
    BEGIN
        yes(p_name || CASE WHEN p_is = p_want THEN NULL ELSE '  (got "' || p_is || '", wanted "' || p_want || '")' END, p_is = p_want);
    END same;

    -- what waits for the student, for example "approved received"
    FUNCTION waiting RETURN VARCHAR2 IS
        v VARCHAR2(400);
    BEGIN
        SELECT LISTAGG(REGEXP_SUBSTR(once_key, '^[^:]+'), ' ') WITHIN GROUP (ORDER BY once_key) INTO v
          FROM mail_out WHERE member_id = v_member AND state = 'waiting';
        RETURN NVL(v, 'nothing');
    END waiting;

    -- the newest email of a kind, as it would go out now
    PROCEDURE look (p_kind IN VARCHAR2) IS
        v_id NUMBER;
    BEGIN
        SELECT MAX(mail_id) INTO v_id FROM mail_out WHERE member_id = v_member AND kind = p_kind;
        v_to := NULL; v_subject := NULL; v_text := NULL; v_html := NULL;
        IF v_id IS NOT NULL THEN
            stso_mail.compose(v_id, v_to, v_subject, v_text, v_html);
        END IF;
    END look;

    FUNCTION has (p_text IN VARCHAR2, p_words IN VARCHAR2) RETURN BOOLEAN IS
    BEGIN
        RETURN INSTR(p_text, p_words) > 0;
    END has;

    -- Would every mail server take these lines? The limit is 998 characters.
    FUNCTION longest (p_text IN VARCHAR2) RETURN PLS_INTEGER IS
        v_max PLS_INTEGER := 0;
        v_at  PLS_INTEGER := 1;
        v_end PLS_INTEGER;
    BEGIN
        LOOP
            v_end := INSTR(p_text, CHR(13) || CHR(10), v_at);
            EXIT WHEN v_end = 0;
            v_max := GREATEST(v_max, NVL(LENGTHB(SUBSTR(p_text, v_at, v_end - v_at)), 0));
            v_at  := v_end + 2;
        END LOOP;
        RETURN GREATEST(v_max, NVL(LENGTHB(SUBSTR(p_text, v_at)), 0));
    END longest;

    PROCEDURE ask_for (p_code IN VARCHAR2) IS
    BEGIN
        INSERT INTO loan (member_id, due_date) VALUES (v_member, v_due) RETURNING loan_id INTO v_loan;
        INSERT INTO loan_item (loan_id, instrument_code) VALUES (v_loan, p_code);
    END ask_for;

    FUNCTION free_one RETURN VARCHAR2 IS
        v VARCHAR2(20);
    BEGIN
        SELECT MIN(i.instrument_code) INTO v
          FROM instrument i
         WHERE i.condition_grade = 'Good'
           AND stso_todo.club_with(i.instrument_code) IS NULL
           AND NVL(stso_todo.stays_at_school(i.instrument_code), 'N') <> 'Y'
           AND NOT EXISTS (SELECT 1 FROM loan_item li JOIN loan l ON l.loan_id = li.loan_id
                            WHERE li.instrument_code = i.instrument_code AND li.return_date IS NULL
                              AND l.status IN ('Pending', 'Approved'));
        RETURN v;
    END free_one;
BEGIN
    SAVEPOINT before_tests;

    -- The words, with the made-up student of the preview
    FOR r IN (SELECT COLUMN_VALUE AS kind
                FROM sys.odcivarchar2list('welcome', 'password', 'received', 'approved', 'declined', 'lapsed', 'receipt', 'due', 'late', 'returned')) LOOP
        stso_mail.sample(r.kind, v_subject, v_text, v_html);
        yes('E01 ' || r.kind || ': ' || v_subject,
            v_subject LIKE 'STSO: %' AND LENGTH(v_subject) < 78
            AND v_html LIKE '<!DOCTYPE html>%</html>' || CHR(13) || CHR(10) AND has(v_html, 'Hi Mei Ling, ') AND has(v_text, 'Hi Mei Ling, ')
            AND NOT has(v_text, '<') AND NOT has(v_html, 'RM<') AND NOT has(v_html, '  ')
            AND longest(v_html) < 900 AND longest(v_text) < 900
            AND has(v_html, 'never asks for your password') AND has(v_text, 'never asks for your password'));
    END LOOP;
    v_n := 0;
    BEGIN
        stso_mail.sample('newsletter', v_subject, v_text, v_html);
    EXCEPTION
        WHEN OTHERS THEN
            v_n := SQLCODE;
    END;
    yes('E02 there is no other kind of email', v_n = -20851);
    stso_mail.sample('password', v_subject, v_text, v_html);
    yes('E03 the email about a password has no link to sign in', has(v_html, 'no button in this email on purpose') AND REGEXP_COUNT(v_html, '<a ') = 1);

    same('E04 a Chinese name', stso_mail.first_name('Lim Jia Hui'), 'Jia Hui');
    same('E05 a Malay name', stso_mail.first_name('Muhammad Haziq bin Ahmad Fauzi'), 'Muhammad Haziq');
    same('E06 an Indian name', stso_mail.first_name('Priya a/p Raj Kumar'), 'Priya');
    same('E07 any other name', stso_mail.first_name('  Emily   Chong '), 'Emily');
    yes('E08 the last school day before a weekend, and a school day itself',
        stso_mail.school_day(DATE '2027-01-31') = DATE '2027-01-29' AND stso_mail.school_day(DATE '2027-02-27') = DATE '2027-02-26'
        AND stso_mail.school_day(DATE '2027-03-31') = DATE '2027-03-31' AND stso_mail.school_day(DATE '2027-04-30') = DATE '2027-04-30');

    -- A student with nothing on loan, and a login that was used
    SELECT MIN(m.member_id) INTO v_member
      FROM member m
     WHERE NOT EXISTS (SELECT 1 FROM loan l WHERE l.member_id = m.member_id AND l.status IN ('Pending', 'Approved'));
    SELECT MIN(teacher_id) INTO v_teacher FROM teacher;
    UPDATE member SET full_name = 'Tan Mei <b>"M"</b> Ling' WHERE member_id = v_member;
    DELETE FROM mail_out WHERE member_id = v_member;
    DELETE FROM member_account WHERE member_id = v_member;
    UPDATE mail_setting SET is_on = 'Y', reply_to = NULL WHERE setting_id = 1;

    v_code := free_one;
    ask_for(v_code);
    same('E09 no email without a login', waiting, 'nothing');
    INSERT INTO member_account (member_id, email, pw_salt, pw_hash, pw_rounds) VALUES (v_member, c_email, 'x', 'x', 1);
    ask_for(free_one);
    same('E10 nor before the first sign-in, because the address could be wrong', waiting, 'nothing');
    UPDATE member_account SET last_login = v_today, must_change = 'N' WHERE member_id = v_member;
    DELETE FROM loan WHERE member_id = v_member AND status = 'Pending';
    UPDATE mail_setting SET is_on = 'N' WHERE setting_id = 1;
    ask_for(v_code);
    same('E11 nor while emails are off', waiting, 'nothing');
    DELETE FROM loan WHERE loan_id = v_loan;
    UPDATE mail_setting SET is_on = 'Y' WHERE setting_id = 1;

    -- From the request to the return
    ask_for(v_code);
    same('E12 a request', waiting, 'received');
    look('received');
    same('E13 goes to the address that the student signs in with', v_to, c_email);
    same('E14 and names the instrument', v_subject, 'STSO: we have your request for ' || v_code);
    yes('E15 a name cannot become HTML', has(v_html, 'Hi Mei &lt;b&gt;') AND NOT has(v_html, '<b>"M"') AND has(v_text, 'Hi Mei <b>"M"</b> Ling, '));
    yes('E16 nothing private is in it', NOT REGEXP_LIKE(v_text, '[0-9]{6}-?[0-9]{2}-?[0-9]{4}') AND NOT REGEXP_LIKE(v_text, '01[0-9]-?[0-9]{7}'));

    stso_todo.approve(v_loan, v_teacher);
    same('E17 a teacher approves it', waiting, 'approved received');
    look('received');
    yes('E18 then the first email is out of date and stays here', v_to IS NULL);
    look('approved');
    yes('E19 the second one says what to do', v_subject LIKE 'STSO: ' || v_code || ' is approved until %' AND has(v_text, '1. Collect it') AND has(v_text, '2. Pay RM')
        AND has(v_text, '3. Bring it back by '));
    stso_todo.mark_paid(v_loan);
    look('approved');
    yes('E20 without the fee when that is paid', v_to IS NOT NULL AND NOT has(v_text, 'Pay RM') AND has(v_text, '2. Bring it back by '));
    stso_todo.hand_over(v_loan, v_code);
    look('approved');
    yes('E21 who has it already is not asked to collect it', v_to IS NULL);

    DELETE FROM mail_out WHERE member_id = v_member;
    stso_mail.queue_reminders(v_last - 8);
    same('E22 eight days before: no reminder', waiting, 'nothing');
    stso_mail.queue_reminders(v_last - 7);
    stso_mail.queue_reminders(v_last - 7);
    stso_mail.queue_reminders(v_last - 4);
    same('E23 seven days before: one, and only once', waiting, 'due7');
    look('due');
    yes('E24 it counts the days to the last school day', v_subject = 'STSO: ' || v_code || ' goes back in ' || (v_last - v_today) || ' days'
        AND has(v_text, TO_CHAR(v_last, 'FMDay, DD Month YYYY', 'NLS_DATE_LANGUAGE=ENGLISH')));
    stso_mail.queue_reminders(v_last - 1);
    stso_mail.queue_reminders(v_last);
    same('E25 the day before: one more', waiting, 'due1 due7');
    stso_mail.queue_reminders(v_due + 1);
    stso_mail.queue_reminders(v_due + 5);
    same('E26 late: one', waiting, 'due1 due7 late1');
    stso_mail.queue_reminders(v_due + 10);
    stso_mail.queue_reminders(v_due + 28);
    stso_mail.queue_reminders(v_due + 29);
    same('E27 and one a week, until four weeks', waiting, 'due1 due7 late1 late22 late8');
    look('late');
    yes('E28 but nobody who is not late today is told so', v_to IS NULL);

    DELETE FROM mail_out WHERE member_id = v_member;
    stso_todo.mark_returned(v_loan, v_code, v_teacher, 'Good', NULL);
    same('E29 it is back', waiting, 'returned');
    look('returned');
    yes('E30 the student gets a proof', v_subject = 'STSO: ' || v_code || ' is back, thank you' AND has(v_text, 'Fee: RM') AND has(v_text, ', paid on '));
    stso_mail.queue_reminders(v_last - 7);
    same('E31 and no reminder any more', waiting, 'returned');

    -- Approved, and nobody comes for it
    DELETE FROM mail_out WHERE member_id = v_member;
    ask_for(v_code);
    stso_todo.approve(v_loan, v_teacher);
    stso_todo.not_collected(v_loan, v_to);   -- which instruments are free again
    same('E31a not collected', v_to || ': ' || waiting, v_code || ': approved lapsed received');
    look('approved');
    yes('E31b nobody is asked to collect it any more', v_to IS NULL);
    look('lapsed');
    yes('E31c the student hears it, and pays nothing', v_subject = 'STSO: ' || v_code || ' is no longer reserved for you'
        AND has(v_text, 'There is nothing to pay.') AND NOT has(v_text, 'RM'));
    ask_for(v_code);
    stso_todo.approve(v_loan, v_teacher);
    stso_todo.mark_paid(v_loan);
    stso_todo.not_collected(v_loan, v_to);
    look('lapsed');
    yes('E31d or talks to a teacher about the fee', has(v_text, 'You have paid already. Talk to an orchestra teacher about the RM') AND NOT has(v_text, 'nothing to pay'));

    -- Not approved, with a reason that tries to be HTML and a second header
    ask_for(v_code);
    stso_todo.reject(v_loan, v_teacher, 'Exam year.<script>alert(1)</script>' || CHR(13) || CHR(10) || 'Bcc: somebody');
    look('declined');
    yes('E32 a request that was not approved', has(v_text, 'The teacher wrote:') AND has(v_text, 'Exam year.'));
    yes('E33 the reason cannot become HTML', has(v_html, '&lt;script&gt;') AND NOT has(v_html, '<script'));
    yes('E34 and nothing gets into the subject', INSTR(v_subject, CHR(10)) = 0 AND INSTR(v_subject, CHR(13)) = 0 AND NOT has(v_subject, 'Bcc'));

    DELETE FROM mail_out WHERE member_id = v_member;
    FOR k IN 1 .. 20 LOOP
        stso_mail.receipt_refused(v_loan, v_member, k);
    END LOOP;
    SELECT COUNT(*) INTO v_n FROM mail_out WHERE member_id = v_member;
    same('E35 nobody gets more than 8 in a day', v_n, 8);

    DELETE FROM mail_out WHERE member_id = v_member;
    stso_mail.password_changed(v_member, 'Y');
    stso_mail.password_changed(v_member, 'N');
    same('E36 a first password and a new one', waiting, 'password welcome');
    UPDATE member_account SET disabled_at = v_today WHERE member_id = v_member;
    look('welcome');
    yes('E37 a login that was turned off gets nothing more', v_to IS NULL);
    stso_mail.password_changed(v_member, 'N');
    same('E38 also not into the outbox', waiting, 'password welcome');

    UPDATE member_account SET disabled_at = NULL WHERE member_id = v_member;
    look('welcome');
    same('E39 on again', v_to, c_email);
    stso_auth.change_email(v_member, 'zt.other@moe-dl.edu.my');
    look('welcome');
    yes('E40 a new address gets nothing until the student has signed in with it', v_to IS NULL);

    ROLLBACK TO before_tests;
    DBMS_OUTPUT.PUT_LINE(CHR(10) || 'Result: ' || g_pass || ' passed, ' || g_fail || ' failed');
EXCEPTION
    WHEN OTHERS THEN
        DBMS_OUTPUT.PUT_LINE('FAIL  stopped after E' || g_pass || ': ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE);
        ROLLBACK TO before_tests;
        DBMS_OUTPUT.PUT_LINE(CHR(10) || 'Result: ' || g_pass || ' passed, ' || (g_fail + 1) || ' failed');
END;
/
