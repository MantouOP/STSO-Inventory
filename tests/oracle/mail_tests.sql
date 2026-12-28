-- =====================================================================
-- Emails to students, from the click to the mailbox: who gets which one, what happens
-- when the hosting refuses, and the Emails screen of the teachers' app. Run by
-- tests/oracle/run.sh after 26_emails.sql, on the database that guard_tests.sql left.
--
-- APEX_MAIL is a stand-in here (stubs.sql): it keeps every email in STUB_MAIL, and
-- nothing leaves this computer. Never run this on oracleapex.com.
--
-- Lines starting with JSON go to tests/oracle/shapes.mjs, and the ones of mail_look to
-- tests/oracle/emails.mjs, which compares every word with tests/fixtures/emails.json.
-- =====================================================================
SET SERVEROUTPUT ON SIZE UNLIMITED FORMAT WRAPPED

CREATE OR REPLACE PACKAGE mt AS
    mei   CONSTANT VARCHAR2(40) := 'TAN.MEILING@STSO.EXAMPLE.COM';
    yee   CONSTANT VARCHAR2(40) := 'zt.yee@moe-dl.edu.my';    -- member 3, Chong Yee Ling
    kai   CONSTANT VARCHAR2(40) := 'zt.kai@moe-dl.edu.my';    -- member 6, Lee Kai Wen
    since NUMBER := 0;
    loan  NUMBER;
    code  VARCHAR2(20);
    PROCEDURE teacher;                        -- Tan Mei Ling at the teachers' page
    PROCEDURE website;                        -- a form of the website: nobody is signed in to APEX
    FUNCTION  came RETURN VARCHAR2;           -- what was sent since the last time this was asked
    FUNCTION  states RETURN VARCHAR2;         -- the last lines of the outbox: "received given"
    PROCEDURE later (p_state IN VARCHAR2);    -- time passes: what is in this state is due now
    FUNCTION  token (p_email IN VARCHAR2, p_password IN VARCHAR2) RETURN VARCHAR2;
    FUNCTION  free_one RETURN VARCHAR2;
    -- A student asks for an instrument on the website: loan and code
    PROCEDURE ask_for_one (p_token IN VARCHAR2);
END mt;
/
CREATE OR REPLACE PACKAGE BODY mt AS
    PROCEDURE teacher IS
    BEGIN
        apex_application.g_flow_id := 166554;
        apex_application.g_flow_step_id := 1;
        stub_session.sign_in(mei, '2001');
    END teacher;

    PROCEDURE website IS
    BEGIN
        stub_session.sign_out;
        apex_util.g_workspace := NULL;
    END website;

    FUNCTION came RETURN VARCHAR2 IS
        v      VARCHAR2(4000);
        v_last NUMBER;
    BEGIN
        SELECT LISTAGG(mail_to || ': ' || subject, '; ') WITHIN GROUP (ORDER BY mail_id), MAX(mail_id)
          INTO v, v_last FROM stub_mail WHERE mail_id > since;
        since := NVL(v_last, since);
        RETURN NVL(v, 'nothing');
    END came;

    FUNCTION states RETURN VARCHAR2 IS
        v VARCHAR2(4000);
    BEGIN
        SELECT LISTAGG(kind || ' ' || state, ', ') WITHIN GROUP (ORDER BY mail_id) INTO v FROM mail_out WHERE loan_id = mt.loan;
        RETURN NVL(v, 'nothing');
    END states;

    PROCEDURE later (p_state IN VARCHAR2) IS
    BEGIN
        UPDATE mail_out SET next_try = made_on WHERE state = p_state;
        COMMIT;
    END later;

    FUNCTION token (p_email IN VARCHAR2, p_password IN VARCHAR2) RETURN VARCHAR2 IS
    BEGIN
        zt.field('email', p_email);
        zt.field('password', p_password);
        zt.post('auth/login', 200);
        RETURN zt.val('$.token');
    END token;

    FUNCTION free_one RETURN VARCHAR2 IS
        v VARCHAR2(20);
    BEGIN
        SELECT MIN(i.instrument_code) INTO v
          FROM instrument i
         WHERE i.condition_grade = 'Good' AND i.remark IS NULL
           AND stso_todo.club_with(i.instrument_code) IS NULL
           AND NVL(stso_todo.stays_at_school(i.instrument_code), 'N') <> 'Y'
           AND NOT EXISTS (SELECT 1 FROM loan_item li JOIN loan l ON l.loan_id = li.loan_id
                            WHERE li.instrument_code = i.instrument_code AND li.return_date IS NULL
                              AND l.status IN ('Pending', 'Approved'));
        RETURN v;
    END free_one;

    PROCEDURE ask_for_one (p_token IN VARCHAR2) IS
    BEGIN
        code := free_one;
        website;
        zt.field('token', p_token);
        zt.field('codes', code);
        zt.field('due_month', TO_CHAR(ADD_MONTHS(stso_auth.now_myt, 2), 'YYYY-MM'));
        zt.field('terms', stso_sign.c_terms);
        zt.field('agree', '1');
        zt.field('signature', zt.ink);
        zt.field('parent', 'later');
        zt.post('me/request', 201);
        loan := zt.val('$.loan_id');
    END ask_for_one;
END mt;
/

DECLARE
    v_n    PLS_INTEGER;
    v_me   VARCHAR2(200);
    v_temp VARCHAR2(20);
BEGIN
    zt.part('Nothing goes out before a teacher switches it on');
    mt.teacher;
    SELECT email INTO v_me FROM teacher WHERE teacher_id = 1;
    zt.ajax('mail_list');
    zt.show('mail_list');
    zt.same('off, with the sender of the hosting, a job of its own and an empty outbox',
            zt.val('$.on') || ' ' || zt.val('$.from_address') || ' ' || zt.val('$.every_hour') || ' ' || zt.val('$.items.size()'),
            'false dbtools-apexext-noreply@oracleapex.com true 0');
    zt.same('a test would go to the teacher who asks', zt.val('$.me'), v_me);
    -- From here on the emails go out when this test says so, not at seven past.
    DBMS_SCHEDULER.DISABLE('STSO_MAIL_JOB', force => TRUE);
    zt.ajax('mail_list');
    zt.same('the screen knows when that job does not run', zt.val('$.every_hour'), 'false');

    FOR r IN (SELECT COLUMN_VALUE AS kind
                FROM sys.odcivarchar2list('welcome', 'password', 'received', 'approved', 'declined', 'lapsed', 'receipt', 'due', 'late', 'returned')) LOOP
        zt.ajax('mail_look', NULL, r.kind);
        zt.show('mail_look ' || r.kind);
        zt.yes('a look at "' || zt.val('$.subject') || '"', zt.val('$.ok') = 'true' AND zt.val('$.subject') LIKE 'STSO: %');
    END LOOP;
    zt.ajax('mail_look', NULL, 'newsletter');
    zt.same('there is no other kind', zt.val('$.ok') || ' ' || zt.val('$.message'), 'false There is no email with that name.');

    zt.ajax('login_create', 3, mt.yee);
    v_temp := zt.val('$.slip.temp_password');
    mt.website;
    zt.tok := mt.token(mt.yee, v_temp);
    zt.field('token', zt.tok);
    zt.field('old', v_temp);
    zt.field('new', 'cello strings 9');
    zt.post('auth/change-password', 200);
    zt.tok := zt.val('$.token');
    zt.same('a student who starts now hears nothing', mt.came, 'nothing');
    zt.field('token', zt.tok);
    zt.post('me/data', 200);
    zt.same('and the website does not promise an email', zt.val('$.me.emails'), 'false');
    SELECT COUNT(*) INTO v_n FROM mail_out;
    zt.same('the outbox is empty', v_n, 0);

    zt.part('A test, to the teacher who asks for it');
    mt.teacher;
    zt.ajax('mail_test', NULL, 'approved');
    zt.show('mail_test');
    zt.same('it says where it goes', zt.val('$.message'), 'The test is on its way to ' || v_me || '. It can take 10 minutes. Look under Spam, too.');
    zt.same('and goes there, also while emails are off', mt.came, v_me || ': Test. STSO: Cello-2 and Violin-7 are approved until 31 March 2027');
    zt.ajax('mail_test', NULL, 'due', ' M-1234567@moe-dl.edu.my');
    zt.same('or to a school mailbox like the ones of the students', mt.came, 'm-1234567@moe-dl.edu.my: Test. STSO: Violin-7 goes back in 7 days');
    zt.ajax('mail_test', NULL, 'due', 'somebody.else@example.com');
    zt.same('and to nobody else', zt.val('$.ok') || ' ' || zt.val('$.message') || ' ' || mt.came,
            'false A test can go to your own address, or to one that ends in @moe-dl.edu.my. nothing');
    zt.ajax('mail_list');
    zt.same('it is in the list', zt.val('$.items[0].kind') || ' ' || zt.val('$.items[0].state') || ' ' || zt.val('$.items.size()'), 'test given 2');
    DELETE FROM apex_mail_queue;
    INSERT INTO apex_mail_log (mail_id) SELECT mail_id FROM stub_mail;
    mt.later('given');
    zt.ajax('mail_list');
    zt.show('mail_list');
    zt.same('the mail server took it', zt.val('$.items[0].state') || zt.val('$.items[0].problem'), 'sent');
    apex_mail.g_refuse := 'ORA-20987: APEX - The sender ' || v_me || ' is not allowed.';
    zt.ajax('mail_test', NULL, 'due');
    zt.same('a refusal is said at once', zt.val('$.ok') || ' ' || zt.val('$.message'),
            'false The hosting did not take the email (error 20022). Check the sender address, or ask the person who looks after this app.');
    SELECT COUNT(*) INTO v_n FROM error_log WHERE INSTR(words, '(address)') > 0 AND INSTR(words, '@') = 0;
    zt.yes('and noted without an address', v_n >= 1);
    apex_mail.g_refuse := NULL;
EXCEPTION
    WHEN OTHERS THEN zt.yes('this part ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE, FALSE);
END;
/

DECLARE
    v_temp    VARCHAR2(20);
    v_proof   VARCHAR2(20);
    v_rev     VARCHAR2(20);
    v_due     DATE;
    v_last    DATE;
    v_mail    stub_mail%ROWTYPE;
    v_day     DATE;
    v_first   VARCHAR2(4000);
    c_receipt CONSTANT VARCHAR2(400) := 'data:image/jpeg;base64,' || TRANSLATE(UTL_RAW.CAST_TO_VARCHAR2(UTL_ENCODE.BASE64_ENCODE(
                                            HEXTORAW('FFD8FF' || RPAD('E0', 180, '01') || 'FFD9'))), 'A' || CHR(10) || CHR(13), 'A');

    PROCEDURE newest IS
    BEGIN
        SELECT * INTO v_mail FROM stub_mail ORDER BY mail_id DESC FETCH FIRST 1 ROW ONLY;
    END newest;
BEGIN
    zt.part('On, and what a student gets from the first password to the return');
    mt.teacher;
    zt.ajax('mail_on');
    zt.show('mail_on');
    zt.same('on', zt.val('$.message'), 'Emails are on. Students get them from now on.');
    zt.ajax('mail_list');
    zt.same('and who did it', zt.val('$.on') || ' ' || zt.val('$.changed_by'), 'true Tan Mei Ling');
    SELECT last_daily INTO v_day FROM mail_setting;
    zt.yes('the reminders of a day go out from 8 in the morning, once',
           CASE WHEN stso_auth.now_myt >= TRUNC(stso_auth.now_myt) + 8/24 + 1/1440 THEN v_day = TRUNC(stso_auth.now_myt) ELSE TRUE END);
    -- At night nothing went out yet today. shapes.mjs compares the answers below with the practice
    -- page, where the round of today is over, so from here on it is over at every hour.
    UPDATE mail_setting SET last_daily = TRUNC(stso_auth.now_myt) WHERE last_daily IS NULL;
    COMMIT;
    stso_mail.work(50);
    v_first := mt.came;   -- at the end of some months the sample loans get a reminder now

    zt.ajax('login_create', 6, mt.kai);
    zt.same('a login for another student', zt.val('$.ok'), 'true');
    v_temp := zt.val('$.slip.temp_password');
    zt.same('a login that nobody has used gets nothing', mt.came, 'nothing');
    mt.website;
    zt.tok := mt.token(mt.kai, v_temp);
    zt.field('token', zt.tok);
    zt.field('old', v_temp);
    zt.field('new', 'cello strings 9');
    zt.post('auth/change-password', 200);
    zt.tok := zt.val('$.token');
    zt.same('the first password', mt.came, mt.kai || ': STSO: your login is ready');
    newest;
    zt.same('sent for the workspace of the app, although nobody is signed in to APEX', v_mail.workspace, 4200);
    zt.same('from the orchestra, by the address of the hosting', v_mail.mail_from || v_mail.reply_to,
            '"Sam Tet Symphony Orchestra" <dbtools-apexext-noreply@oracleapex.com>');
    zt.field('token', zt.tok);
    zt.post('me/data', 200);
    zt.same('now the website says that emails come', zt.val('$.me.emails'), 'true');

    mt.ask_for_one(zt.tok);
    zt.same('a request', mt.came, mt.kai || ': STSO: we have your request for ' || mt.code);
    newest;
    zt.yes('by name, with the signature that is missing, in both parts',
           DBMS_LOB.INSTR(v_mail.html, 'Hi Kai Wen, ') > 0 AND DBMS_LOB.INSTR(v_mail.body, 'Hi Kai Wen, ') > 0
           AND DBMS_LOB.INSTR(v_mail.html, 'One signature is missing.') > 0 AND DBMS_LOB.INSTR(v_mail.body, 'Request: ' || mt.loan || ', sent on ') > 0);
    zt.same('and nothing private', zt.private_in(v_mail.html || v_mail.body), NULL);

    mt.teacher;
    zt.ajax('sign_approve', mt.loan, NULL, zt.ink2);
    SELECT due_date INTO v_due FROM loan WHERE loan_id = mt.loan;
    zt.same('approved', mt.came, mt.kai || ': STSO: ' || mt.code || ' is approved until ' || TO_CHAR(v_due, 'FMDD Month YYYY', 'NLS_DATE_LANGUAGE=ENGLISH'));

    mt.website;
    zt.field('token', zt.tok);
    zt.field('loan_id', mt.loan);
    zt.field('amount_rm', '10');
    zt.field('reference_note', 'Kai Wen');
    zt.field('receipt_data', c_receipt);
    zt.post('me/payment-proof', 200);
    mt.teacher;
    zt.ajax('proof_list');
    SELECT MAX(proof_id), MAX(revision) INTO v_proof, v_rev FROM payment_proof WHERE loan_id = mt.loan;
    zt.ajax('proof_reject', mt.loan, v_proof, v_rev, NULL, 'Too dark <to read>');
    zt.same('the teacher cannot read the receipt', zt.val('$.ok'), 'true');
    zt.same('please send it again', mt.came, mt.kai || ': STSO: please send your receipt again (request ' || mt.loan || ')');
    newest;
    zt.yes('with what the teacher wrote', DBMS_LOB.INSTR(v_mail.html, 'Too dark &lt;to read&gt;') > 0 AND DBMS_LOB.INSTR(v_mail.body, '"Too dark <to read>"') > 0);

    zt.ajax('paid', mt.loan);
    zt.ajax('handover', mt.loan, mt.code);
    zt.same('paying and collecting at school need no email', zt.val('$.ok') || ' ' || mt.came, 'true nothing');

    v_last := stso_mail.school_day(v_due);
    stso_mail.queue_reminders(v_last - 7);
    COMMIT;
    mt.website;
    stso_mail.work;
    stso_mail.queue_reminders(v_last - 6);
    COMMIT;
    stso_mail.work;
    zt.same('one reminder a week before', mt.came,
            mt.kai || ': STSO: ' || mt.code || ' goes back in ' || (v_last - TRUNC(stso_auth.now_myt)) || ' days');

    mt.teacher;
    zt.ajax('return', mt.loan, mt.code, NULL, NULL, 'Good');
    zt.same('it is back', mt.came, mt.kai || ': STSO: ' || mt.code || ' is back, thank you');
    zt.ajax('mail_list', NULL, NULL, ' kai WEN');
    zt.show('mail_list');
    zt.same('found by a part of the name', zt.val('$.items.size()') || ' ' || zt.val('$.items[0].name') || ' ' || zt.val('$.items[0].kind'), '6 Lee Kai Wen returned');
    zt.ajax('mail_list', NULL, NULL, '%');
    zt.same('and only by that', zt.val('$.items.size()'), '0');
    zt.same('every email about this loan', mt.states, 'received given, approved given, receipt given, returned given');

    zt.part('A request that a teacher cannot approve, and a new password');
    mt.ask_for_one(zt.tok);
    mt.teacher;
    zt.ajax('reject', mt.loan, NULL, 'We need it for the concert');
    zt.same('both emails', mt.came, mt.kai || ': STSO: we have your request for ' || mt.code || '; '
                                    || mt.kai || ': STSO: your request for ' || mt.code || ' was not approved');
    mt.ask_for_one(zt.tok);
    zt.same('the 8th email of this day about a loan', mt.came, mt.kai || ': STSO: we have your request for ' || mt.code);
    mt.teacher;
    zt.ajax('reject', mt.loan, NULL, 'One at a time');
    zt.same('then no more', zt.val('$.ok') || ' ' || mt.came, 'true nothing');
    mt.website;
    zt.field('token', zt.tok);
    zt.field('old', 'cello strings 9');
    zt.field('new', 'viola strings 9');
    zt.post('auth/change-password', 200);
    zt.same('except about a password', mt.came, mt.kai || ': STSO: your password was changed');
EXCEPTION
    WHEN OTHERS THEN zt.yes('this part ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE, FALSE);
END;
/

DECLARE
    v_n    PLS_INTEGER;
    v_id   NUMBER;
    v_text CLOB;
BEGIN
    zt.part('When the hosting does not take an email');
    mt.website;
    zt.tok := mt.token(mt.yee, 'cello strings 9');
    apex_mail.g_refuse := 'ORA-29279: SMTP permanent error: 550 no mailbox ' || mt.yee;
    mt.ask_for_one(zt.tok);
    zt.same('the request is there all the same', mt.states || ', ' || mt.came, 'received waiting, nothing');
    stso_mail.work;
    SELECT tries INTO v_n FROM mail_out WHERE loan_id = mt.loan;
    zt.same('it waits before the next try', v_n, 1);
    FOR k IN 2 .. 5 LOOP
        mt.later('waiting');
        stso_mail.work;
    END LOOP;
    zt.same('five tries, then it gives up', mt.states, 'received failed');
    mt.teacher;
    zt.ajax('mail_list');
    zt.show('mail_list');
    zt.same('the teachers see it, with the student and why',
            zt.val('$.items[0].state') || ', ' || zt.val('$.items[0].name') || ', ' || zt.val('$.items[0].problem'),
            'failed, Chong Yee Ling, The hosting did not take it (error 20022).');
    v_id := zt.val('$.items[0].mail_id');
    apex_mail.g_refuse := NULL;
    zt.ajax('mail_again', v_id);
    zt.show('mail_again');
    zt.same('and can try again', zt.val('$.message') || ' ' || mt.came, 'We try again now. ' || mt.yee || ': STSO: we have your request for ' || mt.code);
    zt.ajax('mail_again', v_id);
    zt.same('once', zt.val('$.ok') || ' ' || zt.val('$.message'), 'false That email does not wait for another try any more. The list has been refreshed.');

    UPDATE apex_mail_queue SET mail_send_error = 'ORA-29278: SMTP transient error: 421 try later <' || mt.yee || '>'
     WHERE id = (SELECT apex_id FROM mail_out WHERE mail_id = v_id);
    mt.later('given');
    zt.ajax('mail_list');
    zt.same('APEX has it and tries by itself: still on its way, and nobody''s address in the reason',
            zt.val('$.items[0].state') || ' ' || zt.val('$.items[0].problem'), 'given The mail server said: SMTP transient error: 421 try later <(address)>');
    INSERT INTO apex_mail_log SELECT id, RPAD('ORA-29279: SMTP permanent error: 550 ', 3000, 'no ') FROM apex_mail_queue WHERE id = (SELECT apex_id FROM mail_out WHERE mail_id = v_id);
    DELETE FROM apex_mail_queue;
    mt.later('given');
    zt.ajax('mail_list');
    zt.same('APEX gave up, with a very long reason', zt.val('$.items[0].state') || ' ' || SUBSTR(zt.val('$.items[0].problem'), 1, 53), 'failed The mail server said: SMTP permanent error: 550 no no');

    zt.part('Only what is still true goes out');
    zt.ajax('reject', mt.loan);
    zt.same('without a reason', mt.came, mt.yee || ': STSO: your request for ' || mt.code || ' was not approved');
    apex_mail.g_refuse := 'not now';
    mt.website;
    zt.tok := mt.token(mt.yee, 'cello strings 9');
    mt.ask_for_one(zt.tok);
    mt.teacher;
    zt.ajax('sign_approve', mt.loan, NULL, zt.ink2);
    apex_mail.g_refuse := NULL;
    mt.later('waiting');
    mt.website;
    stso_mail.work;
    zt.same('the answer was there before the first email: only the answer goes out', mt.states, 'received dropped, approved given');
    zt.yes('to the student', mt.came LIKE mt.yee || ': STSO: ' || mt.code || ' is approved until %');

    apex_mail.g_refuse := 'not now';
    mt.teacher;
    zt.ajax('handover', mt.loan, mt.code);
    zt.ajax('return', mt.loan, mt.code, NULL, NULL, 'Good');
    UPDATE mail_out SET made_on = made_on - 4 WHERE loan_id = mt.loan AND kind = 'returned';
    apex_mail.g_refuse := NULL;
    mt.later('waiting');
    stso_mail.work;
    zt.same('four days late is too late', mt.states || ', ' || mt.came, 'received dropped, approved given, returned dropped, nothing');

    zt.part('Withdrawn, and not collected');
    apex_mail.g_refuse := 'not now';
    mt.ask_for_one(zt.tok);
    zt.field('token', zt.tok);
    zt.field('loan_id', mt.loan);
    zt.post('me/withdraw', 200);
    apex_mail.g_refuse := NULL;
    mt.later('waiting');
    stso_mail.work;
    zt.same('a request that was withdrawn takes its email along', mt.states || ', ' || mt.came, 'nothing, nothing');
    mt.ask_for_one(zt.tok);
    mt.teacher;
    zt.ajax('sign_approve', mt.loan, NULL, zt.ink2);
    v_text := mt.came;   -- the two before
    zt.ajax('uncollected', mt.loan);
    zt.same('nobody came for it: the student hears that it is over', zt.val('$.ok') || ', ' || mt.came || ', ' || mt.states,
            'true, ' || mt.yee || ': STSO: ' || mt.code || ' is no longer reserved for you, received given, approved given, lapsed given');

    zt.part('The hourly job itself');
    mt.website;
    INSERT INTO mail_out (kind, member_id, once_key, made_on, next_try) VALUES ('password', 3, 'zt:job', stso_auth.now_myt, stso_auth.now_myt - 1);
    COMMIT;
    DBMS_SCHEDULER.RUN_JOB('STSO_MAIL_JOB', use_current_session => TRUE);
    zt.same('sends what waits', mt.came, mt.yee || ': STSO: your password was changed');
EXCEPTION
    WHEN OTHERS THEN zt.yes('this part ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE, FALSE);
END;
/

DECLARE
    v_n    PLS_INTEGER := 0;
    v_mail stub_mail%ROWTYPE;
    v_text CLOB;
BEGIN
    zt.part('The sender');
    mt.teacher;
    FOR r IN (SELECT COLUMN_VALUE AS address
                FROM sys.odcivarchar2list('stso', 'a@b', '@school.edu.my', 'a@school.edu.my, b@school.edu.my', 'a b@school.edu.my', '<a@school.edu.my>',
                                          'a@school.edu.my' || CHR(13) || CHR(10) || 'Bcc: b@school.edu.my', 'a"@school.edu.my', NULL, RPAD('a', 200, 'a') || '@school.edu.my')) LOOP
        zt.ajax('mail_save', NULL, r.address, 'STSO');
        IF zt.val('$.ok') = 'false' AND zt.val('$.message') = 'Check the sender address. It must be one email address, like name@school.edu.my.' THEN
            v_n := v_n + 1;
        ELSE
            zt.yes('"' || SUBSTR(r.address, 1, 40) || '" is refused', FALSE);
        END IF;
    END LOOP;
    zt.same('ten that are not one address are refused', v_n, 10);
    zt.ajax('mail_save', NULL, 'stso@school.example.com', 'STSO', NULL, 'answers to nobody');
    zt.same('and one for answers', zt.val('$.message'), 'Check the address for answers. It must be one email address, like name@school.edu.my.');
    zt.ajax('mail_save', NULL, ' STSO@School.example.com ', 'STSO "Sam Tet"' || CHR(13) || CHR(10) || 'Bcc: x@example.com', NULL, 'orchestra@school.example.com');
    zt.show('mail_save');
    zt.same('saved', zt.val('$.message'), 'Saved. Send yourself a test to see whether it still arrives.');
    zt.ajax('mail_list', NULL, NULL, 'kai wen');
    zt.show('mail_list');
    zt.ajax('mail_test', NULL, 'late');
    SELECT * INTO v_mail FROM stub_mail ORDER BY mail_id DESC FETCH FIRST 1 ROW ONLY;
    zt.same('one line, one address, no quotes inside', v_mail.mail_from || ' ' || v_mail.reply_to,
            '"STSO Sam Tet Bcc: x@example.com" <stso@school.example.com> orchestra@school.example.com');
    zt.yes('now somebody reads the answers', DBMS_LOB.INSTR(v_mail.html, 'nobody reads that mailbox') = 0);
    zt.ajax('mail_save', NULL, 'dbtools-apexext-noreply@oracleapex.com', NULL, NULL, NULL);
    zt.ajax('mail_test', NULL, 'late');
    SELECT * INTO v_mail FROM stub_mail ORDER BY mail_id DESC FETCH FIRST 1 ROW ONLY;
    zt.same('without a name it is only the address', v_mail.mail_from || v_mail.reply_to, 'dbtools-apexext-noreply@oracleapex.com');
    zt.ajax('mail_save', NULL, 'dbtools-apexext-noreply@oracleapex.com', 'Sam Tet Symphony Orchestra', NULL, NULL);

    FOR k IN 1 .. 25 LOOP
        zt.ajax('mail_test', NULL, 'late');
        EXIT WHEN zt.val('$.ok') = 'false';
    END LOOP;
    SELECT COUNT(*) INTO v_n FROM mail_out WHERE kind = 'test';
    zt.same('20 tests a day', v_n || ' ' || zt.val('$.message'), '20 That is enough tests for one day. Try again tomorrow.');

    -- An account that is not on the Teachers list: APEX knows its address
    stub_session.sign_in('SOMEBODY@EXAMPLE.COM', '2010');
    apex_application.g_x01 := 'mail_list';
    apex_json.initialize_clob_output;
    stso_mail.teacher_ajax;
    zt.j := apex_json.get_clob_output;
    apex_json.free_output;
    zt.same('another account gets its tests itself', zt.val('$.me'), 'somebody@example.com');

    zt.part('Off');
    mt.teacher;
    v_n := mt.since;
    apex_mail.g_refuse := 'not now';
    INSERT INTO mail_out (kind, member_id, once_key, made_on, next_try) VALUES ('password', 3, 'zt:off', stso_auth.now_myt, stso_auth.now_myt - 1);
    COMMIT;
    zt.ajax('mail_off');
    zt.show('mail_off');
    apex_mail.g_refuse := NULL;
    zt.same('says so', zt.val('$.message'), 'Emails are off. Nobody gets one until you switch them on again.');
    mt.website;
    zt.field('token', mt.token(mt.yee, 'cello strings 9'));
    zt.field('old', 'cello strings 9');
    zt.field('new', 'violin strings 9');
    zt.post('auth/change-password', 200);
    stso_mail.work(50);
    SELECT COUNT(*) INTO v_n FROM stub_mail WHERE mail_id > v_n AND subject NOT LIKE 'Test. %';
    zt.same('what waited is dropped, and nothing new goes out', v_n, 0);
    mt.teacher;
    zt.ajax('mail_on');

    zt.part('What stays behind');
    SELECT LISTAGG(what, ' ') WITHIN GROUP (ORDER BY what) INTO v_text FROM (SELECT DISTINCT what FROM activity_log WHERE what LIKE 'mail%');
    zt.same('the activity log has what was changed, not who looked', v_text, 'mail_again mail_off mail_on mail_save mail_test');
    v_text := NULL;
    FOR r IN (SELECT problem AS words FROM mail_out UNION ALL SELECT words || ' ' || trace FROM error_log) LOOP
        v_text := v_text || r.words || CHR(10);
    END LOOP;
    zt.same('no address of a student in the outbox or in the error log', INSTR(v_text, 'moe-dl'), 0);
    SELECT COUNT(*) INTO v_n FROM user_tab_columns WHERE table_name = 'MAIL_OUT' AND (column_name LIKE '%MAIL%' OR column_name LIKE '%SUBJECT%' OR column_name LIKE '%TEXT%')
       AND column_name <> 'MAIL_ID';
    zt.same('the outbox has no column for an address or a text', v_n, 0);
    zt.same('nothing private in all of these answers', zt.private_in(zt.g_seen), NULL);
EXCEPTION
    WHEN OTHERS THEN zt.yes('this part ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE, FALSE);
END;
/

BEGIN
    DBMS_OUTPUT.PUT_LINE(CHR(10) || 'Result: ' || zt.g_pass || ' passed, ' || zt.g_fail || ' failed');
END;
/
DROP PACKAGE mt;
