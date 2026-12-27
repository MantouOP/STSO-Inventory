-- =====================================================================
-- The second sign-in step of the teachers, button by button, and what the activity
-- log says about it. Run by tests/oracle/run.sh after 22_teacher_sign_in.sql, on the
-- database that ajax_tests.sql left. attack_tests.sql, after this one, tries to get
-- past it. Never run this on oracleapex.com.
--
-- Lines starting with JSON go to tests/oracle/shapes.mjs, as in ajax_tests.sql.
-- =====================================================================
SET SERVEROUTPUT ON SIZE UNLIMITED FORMAT WRAPPED

CREATE OR REPLACE PACKAGE gt AS
    mei    CONSTANT VARCHAR2(40) := 'TAN.MEILING@STSO.EXAMPLE.COM';    -- teacher 1
    wong   CONSTANT VARCHAR2(40) := 'WONG.KAHHOE@STSO.EXAMPLE.COM';    -- teacher 2
    codes  sys.odcivarchar2list := sys.odcivarchar2list();             -- the printed page of Tan Mei Ling
    next_  PLS_INTEGER := 1;                                            -- the first one that was not used
    device VARCHAR2(64);
    since  NUMBER;                                                      -- the last line of the log before something
    FUNCTION  code RETURN VARCHAR2;                                     -- the next printed code
    PROCEDURE keep_codes;
    PROCEDURE mark;
    -- What the activity log got since mark: "approve Tan Mei Ling 23, handover ..."
    FUNCTION  logged RETURN VARCHAR2;
END gt;
/
CREATE OR REPLACE PACKAGE BODY gt AS
    FUNCTION code RETURN VARCHAR2 IS
    BEGIN
        next_ := next_ + 1;
        RETURN codes(next_ - 1);
    END code;

    PROCEDURE keep_codes IS
    BEGIN
        codes := sys.odcivarchar2list();
        FOR r IN (SELECT c FROM JSON_TABLE(zt.j, '$.codes[*]' COLUMNS (c VARCHAR2(20) PATH '$'))) LOOP
            codes.EXTEND;
            codes(codes.COUNT) := r.c;
        END LOOP;
        next_ := 1;
    END keep_codes;

    PROCEDURE mark IS
    BEGIN
        SELECT NVL(MAX(log_id), 0) INTO since FROM activity_log;
    END mark;

    FUNCTION logged RETURN VARCHAR2 IS
        v VARCHAR2(4000);
    BEGIN
        SELECT LISTAGG(what || ' ' || NVL(who, app_user) || CASE WHEN loan_id IS NOT NULL THEN ' loan ' || loan_id END
                       || CASE WHEN member_id IS NOT NULL THEN ' member ' || member_id END
                       || CASE WHEN codes IS NOT NULL THEN ' ' || codes END || CASE WHEN detail IS NOT NULL THEN ' (' || detail || ')' END, '; ')
                   WITHIN GROUP (ORDER BY log_id)
          INTO v FROM activity_log WHERE log_id > since;
        RETURN v;
    END logged;
END gt;
/

DECLARE
    v_html  CLOB;
    v_start VARCHAR2(9);
    v_until DATE;
    v_n     PLS_INTEGER := 0;
BEGIN
    zt.part('A password alone opens nothing');
    apex_application.g_flow_id := 166554;
    apex_application.g_flow_step_id := 1;
    stub_session.sign_in(gt.mei, '2001');
    FOR r IN (SELECT COLUMN_VALUE AS job
                FROM sys.odcivarchar2list('todo_summary', 'approve', 'reject', 'handover', 'uncollected', 'paid', 'return',
                                         'proof_list', 'proof_image', 'proof_verify', 'proof_reject',
                                         'login_list', 'login_create', 'login_reset', 'login_email', 'login_unlock', 'login_off',
                                         'sign_list', 'sign_view', 'sign_approve', 'sign_find',
                                         'store_codes', 'store_find', 'store_repairs', 'store_damage', 'store_fixed', 'store_check', 'store_check_start',
                                         'store_check_tick', 'store_check_finish', 'store_check_cancel', 'store_check_view',
                                         'club_now', 'club_list', 'club_free', 'club_lend', 'club_back', 'club_until', 'club_slip', 'club_sections',
                                         'asset_list', 'asset_note',
                                         'mail_list', 'mail_look', 'mail_on', 'mail_off', 'mail_save', 'mail_test', 'mail_again',
                                         'list_start', 'list_check', 'list_save', 'nothing')) LOOP
        zt.ajax(r.job, '1', 'Violin-1', 'x');
        IF zt.val('$.ok') = 'false' AND zt.val('$.guard') = 'start' AND zt.val('$.message') = 'Type your sign-in code first.'
           AND DBMS_LOB.GETLENGTH(zt.j) < 100 THEN
            v_n := v_n + 1;
        ELSE
            zt.yes(r.job || ' is refused', FALSE);
        END IF;
    END LOOP;
    zt.same('every button is refused', v_n, 53);
    v_html := stso_todo.render;
    zt.yes('the list has nothing in it', DBMS_LOB.GETLENGTH(v_html) < 250 AND INSTR(v_html, 'data-guard="start"') > 0);
    FOR r IN (SELECT COLUMN_VALUE AS job FROM sys.odcivarchar2list('guard_me', 'guard_people', 'guard_log', 'guard_errors', 'guard_codes', 'guard_app_new', 'guard_app_ok',
                                                                  'guard_forget', 'guard_give', 'guard_off', 'guard_nothing')) LOOP
        zt.ajax(r.job, '1', 'ABCD-EFGH', '123456');
        zt.yes(r.job || ' too', zt.val('$.ok') = 'false' AND zt.val('$.message') IN ('Type your sign-in code first.', 'Unknown job.')
                                AND INSTR(zt.j, 'items') + INSTR(zt.j, '"codes"') + INSTR(zt.j, '"key"') = 0);
    END LOOP;

    zt.part('The first time: a start code and a page of codes');
    zt.ajax('guard_state');
    zt.show('guard_state');
    zt.same('the page asks for the start code', zt.val('$.state') || zt.val('$.name'), 'start');
    stso_guard.make_start(1, NULL, v_start, v_until);
    COMMIT;
    zt.ajax('guard_start', NULL, NULL, 'AAAA-AAAA');
    zt.show('guard_start');
    zt.same('a wrong one', zt.val('$.ok') || ' ' || zt.val('$.state') || ' ' || zt.val('$.message'), 'false start That code is not right. Check it and try again.');
    zt.ajax('guard_start', NULL, NULL, LOWER(v_start));
    zt.show('guard_start');
    zt.same('the right one', zt.val('$.ok') || ' ' || zt.val('$.state') || ' ' || zt.val('$.name'), 'true setup Tan Mei Ling');
    zt.ajax('sign_list');
    zt.same('nothing opens before the set-up is finished', zt.val('$.guard'), 'setup');
    zt.ajax('guard_codes');
    zt.show('guard_codes');
    zt.same('a page of codes', zt.val('$.codes.size()') || ' ' || zt.val('$.state'), '20 setup');
    gt.keep_codes;
    zt.ajax('guard_code', NULL, NULL, gt.code, NULL, '1', 'Firefox on Windows');
    zt.show('guard_code');
    zt.same('the first code opens the app', zt.val('$.state') || ' ' || zt.val('$.name') || ' ' || zt.val('$.codes_left') || ' ' || zt.val('$.device_days'), 'in Tan Mei Ling 19 30');
    gt.device := zt.val('$.device');
    v_html := stso_todo.render;
    zt.yes('and the list is there', INSTR(v_html, 'Signed in as <strong>Tan Mei Ling</strong>') > 0 AND REGEXP_COUNT(v_html, '<section') = 3);
    SELECT COUNT(*) INTO v_n FROM instrument WHERE condition_grade <> 'Written Off';
    zt.ajax('todo_summary');
    zt.show('todo_summary');
    zt.same('with the totals above it', zt.val('$.instruments'), v_n);
    zt.yes('all seven', zt.val('$.available') IS NOT NULL AND zt.val('$.on_loan') IS NOT NULL AND zt.val('$.overdue') IS NOT NULL
                        AND zt.val('$.pending_requests') IS NOT NULL AND zt.val('$.asset_value_rm') > 0 AND zt.val('$.fees_collected_rm') > 0);
    zt.ajax('guard_nothing');
    zt.same('a job that does not exist', zt.val('$.message'), 'Unknown job.');
EXCEPTION
    WHEN OTHERS THEN zt.yes('this part ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE, FALSE);
END;
/

DECLARE
    v_start VARCHAR2(9);
    v_key   VARCHAR2(40);
    v_step  NUMBER;
    v_old   VARCHAR2(64);
BEGIN
    zt.part('Another teacher, with a phone app');
    zt.ajax('guard_people');
    zt.show('guard_people');
    zt.same('who has what', zt.val('$.items.size()') || ' ' || zt.val('$.items[*]?(@.teacher_id == 1).state') || ' ' || zt.val('$.items[*]?(@.teacher_id == 1).you')
            || ' ' || zt.val('$.items[*]?(@.teacher_id == 2).state'), '3 ready 1 none');
    zt.ajax('guard_give', '2');
    zt.same('giving a start code needs a code first', zt.val('$.ok') || ' ' || zt.val('$.message'), 'false Type a code.');
    zt.ajax('guard_give', '2', gt.code);
    zt.show('guard_give');
    zt.same('for Wong Kah Hoe', zt.val('$.start_for'), 'Wong Kah Hoe');
    v_start := zt.val('$.start_code');
    zt.ajax('guard_people');
    zt.show('guard_people');
    zt.same('it was given', zt.val('$.items[*]?(@.teacher_id == 2).state'), 'given');
    zt.ajax('guard_give', '99', gt.code);
    zt.same('for somebody who is not there', zt.val('$.message'), 'That teacher is not on the Teachers list. Refresh the list.');
    zt.ajax('guard_start', NULL, NULL, v_start);
    zt.yes('nobody can use the code of somebody else', zt.val('$.message') LIKE 'This account belongs to Tan Mei Ling.%' AND zt.val('$.state') = 'in');

    stub_session.sign_in(gt.wong, '2002');
    zt.ajax('guard_start', NULL, NULL, v_start);
    zt.same('the other teacher types it', zt.val('$.state'), 'setup');
    zt.ajax('guard_app_new');
    zt.show('guard_app_new');
    zt.yes('the key for the phone', REGEXP_LIKE(zt.val('$.key'), '^[A-Z2-7]{32}$'));
    zt.ajax('guard_app_ok', NULL, NULL, '12345');
    zt.show('guard_app_ok');
    zt.yes('the phone has to show the right numbers', zt.val('$.message') LIKE 'Those 6 numbers do not match.%' AND zt.val('$.state') = 'setup');
    SELECT new_key INTO v_key FROM teacher_access WHERE app_user = gt.wong;
    v_step := stso_guard.step_now;
    zt.ajax('guard_app_ok', NULL, NULL, SUBSTR(stso_guard.totp(v_key, v_step), 1, 3) || ' ' || SUBSTR(stso_guard.totp(v_key, v_step), 4), NULL, NULL, 'Chrome on Android');
    zt.show('guard_app_ok');
    zt.same('then the app opens, with ten spare codes', zt.val('$.state') || ' ' || zt.val('$.app') || ' ' || zt.val('$.codes.size()') || ' ' || zt.val('$.codes_left'), 'in true 10 10');
    zt.ajax('store_codes');
    zt.same('and the buttons work', zt.val('$.ok'), 'true');
    zt.ajax('guard_me');
    zt.show('guard_me');
    zt.same('this account', zt.val('$.account') || ' ' || zt.val('$.devices.size()'), gt.wong || ' 0');
    zt.ajax('guard_people');
    zt.show('guard_people');
    zt.same('and everybody sees who has a phone', zt.val('$.items[*]?(@.teacher_id == 2).app'), '1');

    zt.part('A remembered computer');
    stub_session.sign_in(gt.mei, '2003');
    zt.ajax('guard_state');
    zt.show('guard_state');
    zt.same('a new session asks for a code', zt.val('$.state') || ' ' || zt.val('$.name'), 'code Tan Mei Ling');
    v_old := gt.device;
    zt.ajax('guard_device', NULL, NULL, gt.device, NULL, NULL, 'Firefox on Windows');
    zt.show('guard_device');
    zt.yes('but this computer is remembered', zt.val('$.state') = 'in' AND LENGTH(zt.val('$.device')) = 64 AND zt.val('$.device') <> v_old
                                             AND zt.val('$.last_from') = 'Firefox on Windows' AND zt.val('$.last_in') IS NOT NULL);
    gt.device := zt.val('$.device');
    zt.ajax('guard_device', NULL, NULL, v_old);
    zt.same('a second tab a moment later', zt.val('$.state') || zt.val('$.device'), 'in');
    zt.ajax('guard_me');
    zt.show('guard_me');
    zt.same('it is in the list', zt.val('$.devices.size()') || ' ' || zt.val('$.devices[0].label'), '1 Firefox on Windows');
    zt.ajax('guard_forget');
    zt.show('guard_forget');
    zt.same('forgetting them all', zt.val('$.message') || ' ' || zt.val('$.state'), 'Done. Every computer asks for a code the next time, this one too. in');
    stub_session.sign_in(gt.mei, '2001');
    zt.ajax('store_codes');
    zt.same('the other session is out at once', zt.val('$.guard'), 'code');
    zt.ajax('guard_device', NULL, NULL, gt.device);
    zt.show('guard_device');
    zt.same('and the key does not work any more', zt.val('$.ok') || ' ' || zt.val('$.state') || ' ' || zt.val('$.message'), 'false code This computer is not remembered any more. Type a code.');
    zt.ajax('guard_code', NULL, NULL, 'WRONG-111');
    zt.ajax('guard_code', NULL, NULL, gt.code, NULL, NULL, 'Edge on Windows');
    zt.show('guard_code');
    zt.same('a code does, and says that there was a wrong one', zt.val('$.state') || ' ' || zt.val('$.wrong') || zt.val('$.device'), 'in 1');

    zt.part('New codes, a new phone, and turning somebody off');
    zt.ajax('guard_codes');
    zt.same('new codes need a code first', zt.val('$.message') || zt.val('$.codes.size()'), 'Type a code.');
    v_old := gt.code;
    zt.ajax('guard_codes', NULL, gt.code);
    zt.same('then there is a new page', zt.val('$.codes.size()'), '20');
    gt.keep_codes;
    zt.ajax('guard_codes', NULL, v_old);
    zt.yes('and the old page is worth nothing', zt.val('$.message') LIKE 'That code is not right.%');
    zt.ajax('guard_app_new', NULL, gt.code);
    zt.yes('a phone later on', REGEXP_LIKE(zt.val('$.key'), '^[A-Z2-7]{32}$'));
    SELECT new_key INTO v_key FROM teacher_access WHERE app_user = gt.mei;
    zt.ajax('guard_app_ok', NULL, NULL, stso_guard.totp(v_key, stso_guard.step_now));
    zt.show('guard_app_ok');
    zt.same('is connected', zt.val('$.message') || ' ' || zt.val('$.app'), 'Your phone is connected. Use its codes from now on. true');
    zt.ajax('guard_off', '1', gt.code);
    zt.same('nobody turns off their own sign-in', zt.val('$.message'), 'You cannot turn off your own sign-in. Another teacher can.');
    zt.ajax('guard_off', '2', gt.code);
    zt.show('guard_off');
    zt.same('but that of somebody who left', zt.val('$.message'), 'Wong Kah Hoe is signed out and needs a new start code to come back.');
    stub_session.sign_in(gt.wong, '2002');
    zt.ajax('store_codes');
    zt.same('who is out at once', zt.val('$.guard'), 'start');
    stub_session.sign_in(gt.mei, '2001');
EXCEPTION
    WHEN OTHERS THEN
        stub_session.sign_in(gt.mei, '2001');
        zt.yes('this part ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE, FALSE);
END;
/

DECLARE
    v_loan NUMBER;
    v_code VARCHAR2(20);
    v_more VARCHAR2(20);
    v_due  DATE := LAST_DAY(ADD_MONTHS(TRUNC(stso_auth.now_myt), 2));
    v_n    PLS_INTEGER;
    v_msg  VARCHAR2(400);
BEGIN
    zt.part('The buttons, and what the activity log says');
    SELECT MIN(i.instrument_code) INTO v_code
      FROM instrument i
     WHERE i.condition_grade = 'Good' AND i.remark IS NULL AND i.section_id NOT IN (SELECT section_id FROM school_only_section)
       AND NOT EXISTS (SELECT 1 FROM loan_item li JOIN loan l ON l.loan_id = li.loan_id
                        WHERE li.instrument_code = i.instrument_code AND li.return_date IS NULL AND l.status IN ('Pending', 'Approved'));
    INSERT INTO loan (member_id, due_date) VALUES (5, v_due) RETURNING loan_id INTO v_loan;
    INSERT INTO loan_item (loan_id, instrument_code) VALUES (v_loan, v_code);
    COMMIT;

    gt.mark;
    zt.ajax('sign_approve', v_loan, NULL, zt.ink2, '2');   -- x05: "I am Wong Kah Hoe"
    zt.same('approve', zt.val('$.ok') || ': ' || gt.logged, 'true: sign_approve Tan Mei Ling loan ' || v_loan);
    SELECT teacher_id INTO v_n FROM loan WHERE loan_id = v_loan;
    zt.same('the decision has the name of the account, whatever the page says', v_n, 1);
    gt.mark;
    zt.ajax('handover', v_loan, v_code);
    zt.same('hand over', zt.val('$.ok') || ': ' || gt.logged, 'true: handover Tan Mei Ling loan ' || v_loan || ' ' || v_code);
    gt.mark;
    zt.ajax('paid', v_loan);
    zt.same('paid', zt.val('$.ok') || ': ' || gt.logged, 'true: paid Tan Mei Ling loan ' || v_loan);
    gt.mark;
    zt.ajax('paid', v_loan);
    zt.same('something that was refused leaves no line', zt.val('$.ok') || ': ' || gt.logged, 'false: ');
    zt.ajax('store_find', NULL, v_code);
    zt.ajax('sign_view', v_loan);
    zt.ajax('login_list');
    zt.same('looking does not either', zt.val('$.ok') || ': ' || gt.logged, 'true: ');
    zt.ajax('return', v_loan, v_code, 'Bow needs new hair', NULL, 'Damaged');
    zt.same('return', zt.val('$.ok') || ': ' || gt.logged, 'true: return Tan Mei Ling loan ' || v_loan || ' ' || v_code);
    gt.mark;
    zt.ajax('store_fixed', NULL, v_code, 'New hair', NULL, 'Good', '60');
    zt.same('repaired', zt.val('$.ok') || ': ' || gt.logged, 'true: store_fixed Tan Mei Ling ' || v_code);
    gt.mark;
    zt.ajax('login_create', '9', 'zt.yap@moe-dl.edu.my');
    zt.same('a login for a student: their number, not their name or email', zt.val('$.ok') || ': ' || gt.logged, 'true: login_create Tan Mei Ling member 9');
    gt.mark;
    zt.ajax('asset_note', NULL, v_code, 'STSO', NULL, '2020');
    zt.same('who paid', zt.val('$.ok') || ': ' || gt.logged, 'true: asset_note Tan Mei Ling ' || v_code);
    gt.mark;
    zt.ajax('list_check', 'students', '["Test Pertama","1 Test","Violin"],["Test Kedua","1 Test","Violin"]', NULL, NULL, '2');
    zt.same('looking at a list leaves no line', zt.val('$.new') || ': ' || gt.logged, '2: ');
    zt.ajax('list_save', 'students', '["Test Pertama","1 Test","Violin"],["Test Kedua","1 Test","Violin"]', '2', NULL, '2');
    zt.same('adding it leaves one, with the number and no name', zt.val('$.ok') || ': ' || gt.logged, 'true: list_save Tan Mei Ling (2 students)');
    gt.mark;
    zt.ajax('list_save', 'students', '["Test Pertama","1 Test","Violin"],["Test Kedua","1 Test","Violin"]', '2', NULL, '2');
    zt.same('and a list that is refused leaves none', zt.val('$.ok') || ': ' || gt.logged, 'false: ');
    DELETE FROM member WHERE class_name = '1 Test';
    COMMIT;

    SELECT MIN(i.instrument_code) INTO v_more
      FROM instrument i
     WHERE i.condition_grade = 'Good' AND i.instrument_code <> v_code AND i.section_id NOT IN (SELECT section_id FROM school_only_section)
       AND NOT EXISTS (SELECT 1 FROM loan_item li JOIN loan l ON l.loan_id = li.loan_id
                        WHERE li.instrument_code = i.instrument_code AND li.return_date IS NULL AND l.status IN ('Pending', 'Approved'));
    INSERT INTO loan (member_id, due_date) VALUES (5, v_due) RETURNING loan_id INTO v_loan;
    INSERT INTO loan_item (loan_id, instrument_code) VALUES (v_loan, v_code);
    INSERT INTO loan_item (loan_id, instrument_code) VALUES (v_loan, v_more);
    COMMIT;
    zt.ajax('approve', v_loan);
    gt.mark;
    zt.ajax('uncollected', v_loan);
    zt.same('not collected: the page does not send which ones, and the log has them', zt.val('$.ok') || ': ' || gt.logged,
            'true: uncollected Tan Mei Ling loan ' || v_loan || ' ' || LEAST(v_code, v_more) || ',' || GREATEST(v_code, v_more));
    gt.mark;
    zt.ajax('uncollected', v_loan);
    zt.same('the second time leaves no line', zt.val('$.ok') || ': ' || gt.logged, 'false: ');

    INSERT INTO loan (member_id, due_date) VALUES (8, v_due) RETURNING loan_id INTO v_loan;
    INSERT INTO loan_item (loan_id, instrument_code) VALUES (v_loan, v_code);
    COMMIT;
    stub_session.sign_out;
    gt.mark;
    stso_auth.withdraw_request(8, v_loan, v_n, v_msg);
    zt.same('a student withdraws on the website: which student, and no teacher', v_n || ': ' || gt.logged, '200: withdraw  loan ' || v_loan || ' member 8 ' || v_code);
    COMMIT;
    stub_session.sign_in(gt.mei, '2001');

    zt.part('The record pages of the app');
    gt.mark;
    UPDATE member SET class_name = '5 Amanah', phone_no = '012-3999999' WHERE member_id = 9;
    zt.same('a change is noted, without the new values', gt.logged, 'row_change Tan Mei Ling member 9 (member 9: class_name, phone_no)');
    ROLLBACK;
    gt.mark;
    UPDATE member SET class_name = class_name WHERE member_id = 9;
    zt.same('nothing changed: no line', gt.logged, NULL);
    INSERT INTO section (section_id, section_name) VALUES (99, 'Zt');
    DELETE FROM section WHERE section_id = 99;
    UPDATE teacher SET phone_no = '012-7999999' WHERE teacher_id = 3;
    zt.same('a new line, one taken off, and a teacher', gt.logged,
            'row_add Tan Mei Ling (section 99); row_remove Tan Mei Ling (section 99); row_change ' || gt.mei || ' (teacher 3: phone_no)');
    ROLLBACK;
    zt.yes('the first page is always there', stso_guard.page_allowed(1));
    zt.yes('the others after the second step', stso_guard.page_allowed(7));
    stub_session.sign_in(gt.mei, '2009');
    zt.yes('not before it', stso_guard.page_allowed(1) AND NOT stso_guard.page_allowed(7) AND NOT stso_guard.page_allowed(NULL));
    FOR r IN (SELECT COLUMN_VALUE AS sql_ FROM sys.odcivarchar2list(
                 'UPDATE member SET class_name = ''1 A'' WHERE member_id = 9', 'DELETE FROM payment WHERE loan_id = 1', 'UPDATE instrument SET price_rm = 1',
                 'UPDATE loan SET status = ''Closed'' WHERE loan_id = 1', 'INSERT INTO section (section_id, section_name) VALUES (99, ''Zt'')')) LOOP
        BEGIN
            EXECUTE IMMEDIATE r.sql_;
            v_n := 0;
        EXCEPTION
            WHEN OTHERS THEN v_n := SQLCODE;
        END;
        zt.same('the database itself refuses: ' || SUBSTR(r.sql_, 1, 24) || '...', v_n, -20107);
        ROLLBACK;
    END LOOP;
    stub_session.sign_in('DEVELOPER@EXAMPLE.COM', '1', '4500');
    gt.mark;
    UPDATE member SET class_name = '1 A' WHERE member_id = 9;
    zt.same('SQL Workshop can, and it is noted', gt.logged, 'row_change DEVELOPER@EXAMPLE.COM member 9 (member 9: class_name)');
    ROLLBACK;
    stub_session.sign_in(gt.mei, '2001');

    zt.part('Reading the logs');
    zt.ajax('guard_log');
    zt.show('guard_log');
    zt.same('the newest line first, with the student of that number', zt.val('$.items[0].what') || ', ' || zt.val('$.items[*]?(@.what == "login_create").person'), 'withdraw, Yap Jun Hao');
    v_n := zt.val('$.items[4].id');
    zt.ajax('guard_log', v_n);
    zt.yes('older ones', zt.val('$.items[0].id') < v_n);
    zt.ajax('guard_log', NULL, NULL, 'sign');
    zt.show('guard_log');
    SELECT COUNT(*) INTO v_n FROM JSON_TABLE(zt.j, '$.items[*]' COLUMNS (kind VARCHAR2(10) PATH '$.kind')) WHERE kind <> 'sign';
    zt.yes('only signing in', v_n = 0 AND zt.val('$.items.size()') > 5);
    zt.ajax('handover', 'abc', 'x');
    v_n := stso_log.error('zt', -1476, 'ORA-01476: divisor is equal to zero', NULL);
    zt.ajax('guard_errors');
    zt.show('guard_errors');
    zt.same('nothing private in all of these answers', zt.private_in(zt.g_seen), NULL);
    zt.same('and the errors', zt.val('$.items[0].id') || ' ' || zt.val('$.items[0].place') || ' ' || zt.val('$.items[0].words'), v_n || ' zt ORA-01476: divisor is equal to zero');
EXCEPTION
    WHEN OTHERS THEN
        stub_session.sign_in(gt.mei, '2001');
        zt.yes('this part ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE, FALSE);
END;
/

BEGIN
    DBMS_OUTPUT.PUT_LINE(CHR(10) || 'Result: ' || zt.g_pass || ' passed, ' || zt.g_fail || ' failed');
END;
/
DROP PACKAGE gt;
