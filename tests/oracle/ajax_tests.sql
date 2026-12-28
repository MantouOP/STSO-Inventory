-- =====================================================================
-- Presses every button of the teachers' page and sends every form of the
-- website, on the throw-away database of tests/oracle/run.sh. The jobs
-- behind them commit, so sql/14 and sql/17 cannot check them.
--
-- Run by run.sh on the sample data, after zt.sql and every script in sql/ up to 20, and 28.
-- The second sign-in step of the teachers (22) comes later: guard_tests.sql. APEX and
-- ORDS are stand-ins (stubs.sql). Never run this on oracleapex.com.
--
-- Lines starting with JSON show what the database really answers.
-- tests/oracle/shapes.mjs compares them with the pretend database that the
-- browser tests use.
-- =====================================================================
SET SERVEROUTPUT ON SIZE UNLIMITED FORMAT WRAPPED

-- A mistake in one part must not hide the rest: each part is its own block.
BEGIN
    zt.part('Who may press the buttons');
    apex_application.g_flow_id := 166554;
    apex_application.g_flow_step_id := 1;
    FOR r IN (SELECT COLUMN_VALUE AS job
                FROM sys.odcivarchar2list('proof_list', 'login_list', 'sign_list', 'sign_view', 'sign_approve', 'sign_find', 'store_codes', 'store_find', 'store_check',
                                         'club_now', 'club_list', 'club_free', 'club_lend', 'club_back', 'club_until', 'club_slip', 'club_sections',
                                         'asset_list', 'asset_note', 'list_start', 'list_check', 'list_save')) LOOP
        stub_session.sign_out;
        zt.ajax(r.job);
        zt.yes(r.job || ' is refused when signed out', zt.val('$.ok') = 'false' AND INSTR(zt.j, 'items') = 0);
        stub_session.sign_in('TAN.MEILING@STSO.EXAMPLE.COM');
        apex_application.g_flow_id := 4500;
        zt.ajax(r.job);
        zt.yes(r.job || ' is refused in another app', zt.val('$.ok') = 'false' AND INSTR(zt.j, 'items') = 0);
        apex_application.g_flow_id := 166554;
    END LOOP;
    zt.ajax('store_nothing');
    zt.same('a job that does not exist', zt.val('$.message'), 'Unknown job.');
    zt.ajax('sign_nothing');
    zt.same('another job that does not exist', zt.val('$.message'), 'Unknown job.');
    zt.ajax('club_nothing');
    zt.same('a third', zt.val('$.message'), 'Unknown job.');
    zt.ajax('asset_nothing');
    zt.same('a fourth', zt.val('$.message'), 'Unknown job.');
    zt.ajax('list_nothing');
    zt.same('a fifth', zt.val('$.message'), 'Unknown job.');
    zt.ajax('nothing');
    zt.same('and one of the To do list', zt.val('$.message'), 'Unknown job.');
EXCEPTION
    WHEN OTHERS THEN zt.yes('this part ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE, FALSE);
END;
/

BEGIN
    zt.part('A student signs in, asks for an instrument and signs for it');
    zt.student(8, 'zt.priya@moe-dl.edu.my');
    zt.field('token', zt.tok);
    zt.post('me/data', 200);
    zt.same('me/data knows the name', zt.val('$.me.name'), 'Priya a/p Raj Kumar');
    zt.yes('and does not say who holds what', INSTR(zt.j, '"holder"') = 0 AND INSTR(zt.j, '"loans"') = 0 AND INSTR(zt.j, '"club_items"') = 0);
    zt.same('the site knows what stays at school', zt.val('$.school_only[0]') || ', ' || zt.val('$.school_only[1]') || ', ' || zt.val('$.school_only.size()'), 'Double Bass, Percussion, 2');

    SELECT MIN(i.instrument_code) INTO zt.code
      FROM instrument i
     WHERE i.condition_grade = 'Good' AND i.remark IS NULL
       AND NOT EXISTS (SELECT 1 FROM loan_item li JOIN loan l ON l.loan_id = li.loan_id
                        WHERE li.instrument_code = i.instrument_code AND li.return_date IS NULL
                          AND l.status IN ('Pending', 'Approved'));

    -- an old copy of the page, still open in somebody's browser
    zt.field('token', zt.tok);
    zt.field('codes', zt.code);
    zt.field('due_month', TO_CHAR(ADD_MONTHS(stso_auth.now_myt, 2), 'YYYY-MM'));
    zt.post('me/request', 400);
    zt.yes('an old page is told to refresh', zt.val('$.message') LIKE 'This page is out of date. Refresh it%');

    zt.field('token', zt.tok);
    zt.field('codes', 'Percussion-1');
    zt.field('due_month', TO_CHAR(ADD_MONTHS(stso_auth.now_myt, 2), 'YYYY-MM'));
    zt.field('terms', stso_sign.c_terms);
    zt.field('agree', '1');
    zt.field('signature', zt.ink);
    zt.post('me/request', 400);
    zt.same('one that stays at school', zt.val('$.message'), 'Percussion-1 stays at school. Percussion is not lent to students.');

    zt.field('token', zt.tok);
    zt.field('codes', zt.code);
    zt.field('due_month', TO_CHAR(ADD_MONTHS(stso_auth.now_myt, 2), 'YYYY-MM'));
    zt.field('remark', 'for the "big" concert / 2027');
    zt.field('terms', stso_sign.c_terms);
    zt.field('agree', '1');
    zt.field('signature', zt.ink);
    zt.post('me/request', 201);
    zt.show('me/request');
    zt.loan := zt.val('$.loan_id');
    zt.same('the answer says it is signed', zt.val('$.signed'), 'true');

    zt.field('token', zt.tok);
    zt.field('loan_id', zt.loan);
    zt.post('me/signature', 200);
    zt.show('me/signature');
    zt.same('the student sees the signature again', zt.val('$.signature'), zt.ink);
    zt.same('and the instrument on the slip', zt.val('$.items[0].instrument_code'), zt.code);
    zt.same('nobody has decided yet', zt.val('$.status') || zt.val('$.decided_by') || zt.val('$.decision_date'), 'Pending');

    zt.field('token', zt.tok);
    zt.post('me/data', 200);
    zt.show('me/data');
    zt.same('the request is in My request', zt.val('$.requests[0].status'), 'Pending');
    zt.same('and a parent or guardian still has to sign', zt.val('$.requests[0].needs_parent'), '1');

    zt.field('loan_id', zt.loan);
    zt.post('me/signature', 401);
    zt.yes('signed out: no signature', INSTR(zt.j, zt.ink) = 0);

    FOR k IN 1 .. 3 LOOP   -- without the tick, then as it should be, then again
        zt.field('token', zt.tok);
        zt.field('loan_id', zt.loan);
        zt.field('terms', stso_sign.c_terms);
        zt.field('parent_name', 'Raj Kumar a/l Suppiah');
        zt.field('parent_relation', 'Father');
        zt.field('parent_signature', zt.ink);
        IF k > 1 THEN zt.field('parent_agree', '1'); END IF;
        zt.post('me/parent-signature', CASE k WHEN 2 THEN 200 ELSE 400 END);
        IF k = 2 THEN zt.show('me/parent-signature'); END IF;
        zt.same('  with this message', zt.val('$.message'), CASE k WHEN 1 THEN 'The parent or guardian has to tick their box too.'
                                                                   WHEN 3 THEN 'A parent or guardian has already signed this request.' END);
    END LOOP;
    zt.field('token', zt.tok);
    zt.post('me/data', 200);
    zt.same('now nobody has to sign any more', zt.val('$.requests[0].loan_id') || ' ' || zt.val('$.requests[0].needs_parent'), zt.loan || ' ');
    zt.field('token', zt.tok);
    zt.field('loan_id', zt.loan);
    zt.post('me/signature', 200);
    zt.show('me/signature');
    zt.same('and the parent is on the slip', zt.val('$.parent_name') || ', ' || zt.val('$.parent_relation') || ', ' || zt.val('$.parent_signature'),
            'Raj Kumar a/l Suppiah, Father, ' || zt.ink);
EXCEPTION
    WHEN OTHERS THEN zt.yes('this part ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE, FALSE);
END;
/

BEGIN
    zt.part('The teacher sees the signature');
    zt.ajax('sign_list');
    zt.show('sign_list');
    zt.same('one signed request is waiting', zt.val('$.items.size()'), '1');
    zt.same('with its drawing', zt.val('$.items[0].signature'), zt.ink);
    zt.same('and who signed as the parent', zt.val('$.items[0].parent_name') || ', ' || zt.val('$.items[0].parent_relation') || ', ' || zt.val('$.items[0].adult'), 'Raj Kumar a/l Suppiah, Father, 0');
    zt.ajax('sign_view', zt.loan);
    zt.show('sign_view');
    zt.same('the slip has the class', zt.val('$.class_name'), '4 Amanah');
    zt.same('nothing was changed after signing', zt.val('$.changed'), 'false');
    UPDATE loan SET due_date = LAST_DAY(ADD_MONTHS(due_date, 1)) WHERE loan_id = zt.loan;
    zt.ajax('sign_view', zt.loan);
    zt.same('a later return date shows as a change', zt.val('$.changed'), 'true');
    UPDATE loan SET due_date = LAST_DAY(ADD_MONTHS(due_date, -1)) WHERE loan_id = zt.loan;
    COMMIT;
    zt.ajax('sign_view', '11');
    zt.show('sign_view');
    zt.same('a request that was not signed on the website: the slip to sign by hand, with the agreement of now',
            zt.val('$.ok') || ', ' || zt.val('$.signed_at') || zt.val('$.signature') || zt.val('$.terms.version'), 'true, ' || stso_sign.c_terms);
    zt.yes('with its instruments, their prices and the fee', zt.val('$.items[0].price_rm') > 0 AND zt.val('$.fee_rm') > 0 AND zt.val('$.name') IS NOT NULL);
    zt.ajax('sign_view', '999999');
    zt.same('a request that does not exist', zt.val('$.message'), 'That request no longer exists. Refresh the list.');
    zt.ajax('store_find', NULL, LOWER(zt.code));
    zt.show('store_find waiting');
    zt.same('the scanner says somebody asked for it', zt.val('$.item.state') || ', ' || zt.val('$.item.asked[0].name'), 'waiting, Priya a/p Raj Kumar');
EXCEPTION
    WHEN OTHERS THEN zt.yes('this part ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE, FALSE);
END;
/

DECLARE
    v_receipt VARCHAR2(400) := 'data:image/jpeg;base64,' || TRANSLATE(UTL_RAW.CAST_TO_VARCHAR2(UTL_ENCODE.BASE64_ENCODE(
                                   HEXTORAW('FFD8FF' || RPAD('E0', 180, '01') || 'FFD9'))), 'A' || CHR(10) || CHR(13), 'A');
    v_html    CLOB;
    v_n       PLS_INTEGER;
BEGIN
    zt.part('Approve, pay, hand over');
    zt.ajax('sign_approve', zt.loan);
    zt.same('approving needs a signature', zt.val('$.message'), 'Sign in the box first.');
    zt.ajax('sign_approve', zt.loan, NULL, zt.ink2);
    zt.show('sign_approve');
    zt.yes('approved and signed', zt.val('$.ok') = 'true' AND zt.val('$.message') LIKE '%approved and signed%');
    zt.ajax('sign_approve', zt.loan, NULL, zt.ink2);
    zt.same('but only once', zt.val('$.message'), 'Request ' || zt.loan || ' has already been decided. The list has been refreshed.');
    zt.ajax('sign_view', zt.loan);
    zt.show('sign_view');
    zt.same('teachers see the signature of the teacher', zt.val('$.teacher_name') || ', ' || zt.val('$.teacher_how') || ', ' || zt.val('$.teacher_signature'),
            'Tan Mei Ling, Drawn, ' || zt.ink2);
    zt.field('token', zt.tok);
    zt.field('loan_id', zt.loan);
    zt.post('me/signature', 200);
    zt.yes('the student sees who signed and when, not the drawing',
           zt.val('$.teacher_name') = 'Tan Mei Ling' AND zt.val('$.teacher_signed_at') IS NOT NULL AND INSTR(zt.j, zt.ink2) = 0);
    zt.ajax('store_find', NULL, zt.code);
    zt.show('store_find collect');
    zt.same('the scanner says it can be collected', zt.val('$.item.state'), 'collect');
    zt.same('the fee is not paid', zt.val('$.item.loan[0].fee_rm') || ', ' || zt.val('$.item.loan[0].fee_paid'), '10, 0');

    zt.field('token', zt.tok);
    zt.field('loan_id', zt.loan);
    zt.field('amount_rm', '10');
    zt.field('reference_note', 'Priya');
    zt.field('receipt_data', v_receipt);
    zt.post('me/payment-proof', 200);
    zt.ajax('sign_view', zt.loan);
    zt.show('sign_view');
    zt.same('the slip says that a receipt waits, without its picture', zt.val('$.receipt.status') || ', ' || zt.val('$.receipt.image'), 'Submitted, ');
    zt.ajax('paid', zt.loan);
    zt.same('cash waits while a receipt does', zt.val('$.message'), 'Review the submitted DuitNow receipt first.');
    zt.ajax('proof_list');
    zt.show('proof_list');
    zt.same('the receipt is in the list', zt.val('$.items[0].loan_id') || ', ' || zt.val('$.items[0].status'), zt.loan || ', Submitted');
    zt.ajax('proof_image', zt.loan, zt.val('$.items[0].proof_id'), zt.val('$.items[0].revision'));
    zt.same('the picture comes back as it was sent', zt.val('$.image'), v_receipt);
    zt.ajax('proof_list');
    zt.ajax('proof_verify', zt.loan, zt.val('$.items[0].proof_id'), zt.val('$.items[0].revision'));
    zt.same('the teacher verifies it', zt.val('$.ok'), 'true');
    zt.ajax('proof_list');
    zt.show('proof_list');
    zt.ajax('sign_view', zt.loan);
    zt.show('sign_view');
    zt.same('the slip says who approved it, and that the fee is paid', zt.val('$.decided_by') || ', RM' || zt.val('$.fee_rm') || ', ' || zt.val('$.paid_date'),
            'Tan Mei Ling, RM10, ' || TO_CHAR(stso_auth.now_myt, 'YYYY-MM-DD'));
    zt.same('with the receipt and who checked it', zt.val('$.receipt.status') || ', RM' || zt.val('$.receipt.amount_rm') || ', ' || zt.val('$.receipt.reference')
            || ', ' || zt.val('$.receipt.checked_by') || ', ' || zt.val('$.receipt.image'), 'Verified, RM10, Priya, Tan Mei Ling, ' || v_receipt);
    zt.field('token', zt.tok);
    zt.field('loan_id', zt.loan);
    zt.post('me/signature', 200);
    zt.show('me/signature');
    zt.same('also for the student', zt.val('$.receipt.image'), v_receipt);
    -- The longest picture that 12 takes: more than one VARCHAR2 can hold together with the rest
    UPDATE payment_proof SET receipt_data = TO_CLOB('data:image/jpeg;base64,/9j/') || RPAD(TO_CLOB('A'), 27972, 'A') WHERE loan_id = zt.loan;
    zt.ajax('sign_view', zt.loan);
    v_n := DBMS_LOB.INSTR(zt.j, ';base64,');   -- from here to the end of the picture. JSON writes every slash with a backslash
    zt.same('a picture of 28,000 characters arrives whole', DBMS_LOB.INSTR(zt.j, '"', v_n) - v_n, 27972 + LENGTH(';base64,\/9j\/'));
    UPDATE payment_proof SET receipt_data = v_receipt WHERE loan_id = zt.loan;
    COMMIT;
    SELECT COUNT(*) INTO v_n FROM payment WHERE loan_id = zt.loan;
    zt.same('the fee is paid', v_n, 1);
    zt.ajax('paid', zt.loan);
    zt.same('and cannot be paid twice', zt.val('$.message'), 'The fee for request ' || zt.loan || ' is already paid.');

    v_html := stso_todo.render;
    zt.yes('the To do list is complete HTML',
           REGEXP_COUNT(v_html, '<article') = REGEXP_COUNT(v_html, '</article>') AND REGEXP_COUNT(v_html, '<section') = 3
           AND REGEXP_COUNT(v_html, '</section>') = 3 AND REGEXP_COUNT(v_html, '<div') = REGEXP_COUNT(v_html, '</div>')
           AND INSTR(v_html, 'Priya a&#x2F;p Raj Kumar') > 0);
    zt.g_seen := zt.g_seen || v_html;

    zt.ajax('handover', zt.loan, zt.code);
    zt.same('handed over', zt.val('$.message'), zt.code || ' handed over.');
    zt.ajax('store_find', NULL, zt.code);
    zt.show('store_find out');
    zt.same('the scanner says it is out', zt.val('$.item.state') || ', ' || zt.val('$.item.loan[0].name'), 'out, Priya a/p Raj Kumar');
    zt.ajax('handover', zt.loan, zt.code);
    zt.same('a second tap changes nothing', zt.val('$.ok'), 'false');
    zt.ajax('store_damage', NULL, zt.code, 'dent');
    zt.yes('damage on an instrument that is out: take it back first', zt.val('$.message') LIKE '%is out on loan. Take it back first%');

    SELECT LEAST(COUNT(*), 51) INTO v_n FROM loan;
    zt.ajax('sign_find');
    zt.show('sign_find');
    zt.same('every slip can be found again', zt.val('$.items.size()'), v_n);
    zt.same('the newest first, with who has what', zt.val('$.items[0].loan_id') || ', ' || zt.val('$.items[0].name') || ', ' || zt.val('$.items[0].codes')
            || ', ' || zt.val('$.items[0].status') || ', ' || zt.val('$.items[0].out_now'), zt.loan || ', Priya a/p Raj Kumar, ' || zt.code || ', Approved, 1');
    zt.ajax('sign_find', NULL, NULL, ' amanah  PRIYA, ' || LOWER(zt.code));
    zt.same('by class, name and instrument in any order', zt.val('$.items.size()') || ' ' || zt.val('$.items[0].loan_id'), '1 ' || zt.loan);
    zt.ajax('sign_find', NULL, NULL, 'stso' || zt.loan);
    zt.same('or by the number on the slip', zt.val('$.items[0].loan_id'), zt.loan);
    zt.ajax('sign_find', NULL, NULL, 'priya kazoo');
    zt.same('every word has to be there', zt.val('$.items.size()'), '0');
EXCEPTION
    WHEN OTHERS THEN zt.yes('this part ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE, FALSE);
END;
/

DECLARE
    v_loan VARCHAR2(20);
BEGIN
    zt.part('Another student');
    zt.student(4, 'zt.haziq@moe-dl.edu.my');
    zt.field('token', zt.tok);
    zt.field('loan_id', zt.loan);
    zt.post('me/signature', 404);
    zt.yes('gets nothing of the slip', INSTR(zt.j, 'Priya') = 0 AND INSTR(zt.j, zt.ink) = 0);

    -- He asks for one himself, with his mother next to him, and is turned down.
    zt.field('token', zt.tok);
    zt.field('codes', 'Trumpet-3');
    zt.field('due_month', TO_CHAR(ADD_MONTHS(stso_auth.now_myt, 2), 'YYYY-MM'));
    zt.field('terms', stso_sign.c_terms);
    zt.field('agree', '1');
    zt.field('typed_name', 'Muhammad Haziq bin Rahman');
    zt.field('parent', 'now');
    zt.field('parent_name', 'Aminah binti Yusof');
    zt.field('parent_relation', 'Mother');
    zt.field('parent_signature', zt.ink);
    zt.field('parent_agree', '1');
    zt.post('me/request', 201);
    v_loan := zt.val('$.loan_id');
    zt.ajax('sign_view', v_loan);
    zt.show('sign_view');
    zt.same('both signatures are on the slip', zt.val('$.how') || ', ' || zt.val('$.parent_how') || ', ' || zt.val('$.parent_name'), 'Typed, Drawn, Aminah binti Yusof');
    zt.ajax('reject', v_loan, NULL, 'Return the first one first');
    zt.same('the teacher turns it down', zt.val('$.ok'), 'true');
    zt.field('token', zt.tok);
    zt.field('loan_id', v_loan);
    zt.post('me/signature', 200);
    zt.same('the slip says so', zt.val('$.status') || ', ' || zt.val('$.decided_by'), 'Rejected, Tan Mei Ling');

    zt.field('token', zt.tok);
    zt.post('auth/logout', 200);
    zt.field('token', zt.tok);
    zt.post('me/data', 401);
EXCEPTION
    WHEN OTHERS THEN zt.yes('this part ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE, FALSE);
END;
/

DECLARE
    v_n PLS_INTEGER;
BEGIN
    zt.part('A stock check while things move');
    zt.ajax('store_codes');
    zt.show('store_codes');
    SELECT COUNT(*) INTO v_n FROM instrument;
    zt.same('the scanner knows every code', zt.val('$.items.size()'), v_n);
    zt.ajax('store_check');
    zt.same('no check is open yet', zt.val('$.check.check_id') || zt.val('$.past.size()'), '0');
    zt.ajax('store_check_start');
    zt.show('store_check_start');
    zt.chk := zt.val('$.check.check_id');
    zt.same('started by the teacher who is signed in', zt.val('$.check.started_by'), 'Tan Mei Ling');
    SELECT COUNT(*) INTO v_n FROM instrument WHERE condition_grade <> 'Written Off';
    zt.same('it lists every instrument', zt.val('$.check.items.size()'), v_n);
    zt.yes('and who has the ones that are out', INSTR(zt.j, '"holder":"Priya a\/p Raj Kumar"') > 0);

    SELECT MIN(instrument_code) INTO zt.code2 FROM instrument
     WHERE condition_grade = 'Good' AND remark IS NULL
       AND instrument_code NOT IN (SELECT instrument_code FROM v_open_items) AND instrument_code <> zt.code;
    zt.ajax('store_check_tick', zt.chk, LOWER(zt.code2) || ',Trumpet-3', '1');
    zt.show('store_check_tick');
    zt.same('two ticks', zt.val('$.seen.size()'), '2');
    zt.ajax('store_check_tick', zt.chk, 'Trumpet-3', '0');
    zt.same('one taken off', zt.val('$.seen.size()') || ' ' || zt.val('$.seen[0].code'), '1 ' || zt.code2);

    -- the student brings it back, broken, during the count
    zt.ajax('return', zt.loan, zt.code, 'One string missing', NULL, 'Damaged');
    zt.yes('returned, and the loan is closed', zt.val('$.message') LIKE zt.code || ' returned. Everything on request%');
    zt.ajax('store_check');
    zt.show('store_check');
    zt.yes('the count knows it is back', REGEXP_LIKE(zt.j, '"code":"' || zt.code || '"[^}]*"condition":"Damaged","expected":"Store","seen_at"'));
    zt.ajax('store_check_finish', zt.chk);
    zt.show('store_check_finish');
    zt.same('finished', zt.val('$.message') || ' ' || zt.val('$.check.finished_by'), 'Stock check saved. Tan Mei Ling');
    zt.yes('the report does not say who has what', INSTR(zt.j, '"holder"') = 0);
    zt.ajax('store_check_tick', zt.chk, 'Trumpet-3', '1');
    zt.same('no ticks after that', zt.val('$.message'), 'This stock check is already finished.');
    zt.ajax('store_check_view', zt.chk);
    zt.show('store_check_view');
    zt.same('the report can be opened again', zt.val('$.check.check_id'), zt.chk);
    zt.ajax('store_check');
    zt.show('store_check past');
    zt.same('it is in the list of past checks', zt.val('$.past[0].check_id'), zt.chk);
    zt.yes('with what was not found', TO_NUMBER(zt.val('$.past[0].missing')) = TO_NUMBER(zt.val('$.past[0].in_store')) - 2);
    zt.ajax('store_check_start');
    zt.ajax('store_check_cancel', zt.val('$.check.check_id'));
    zt.same('a new one can be cancelled', zt.val('$.message'), 'Stock check cancelled. Nothing was saved.');
    zt.ajax('store_check_view', '999999');
    zt.same('one that is not there', zt.val('$.message'), 'That stock check is not there any more.');
EXCEPTION
    WHEN OTHERS THEN zt.yes('this part ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE, FALSE);
END;
/

DECLARE
    v_loan  NUMBER;
    v_due   DATE := LAST_DAY(ADD_MONTHS(TRUNC(stso_auth.now_myt), 2));
BEGIN
    zt.part('Damage and repairs');
    zt.ajax('store_find', NULL, zt.code);
    zt.show('store_find damaged');
    zt.same('what is wrong, who noted it, who had it',
            zt.val('$.item.state') || '; ' || zt.val('$.item.damage[0].what') || '; ' || zt.val('$.item.damage[0].reported_by') || '; '
            || zt.val('$.item.damage[0].last_with'), 'damaged; One string missing; Tan Mei Ling; Priya a/p Raj Kumar');
    zt.ajax('store_repairs');
    zt.show('store_repairs');
    zt.yes('it is on the repair list', INSTR(zt.j, '"code":"' || zt.code || '"') > 0);
    zt.ajax('store_fixed', NULL, zt.code, 'New A string', NULL, 'Good', 'about 40');
    zt.same('a cost has to be a number', zt.val('$.message'), 'Type the cost as a number, for example 45 or 45.50.');
    zt.ajax('store_fixed', NULL, zt.code, 'New A string', NULL, NULL, '45.50');
    zt.same('and the condition is needed', zt.val('$.message'), 'Choose Good or Fair for the condition now.');
    zt.ajax('store_fixed', NULL, zt.code, 'New A string', NULL, 'Good', '45.50');
    zt.show('store_fixed');
    zt.same('repaired', zt.val('$.message') || ' ' || zt.val('$.item.damage[0].cost_rm') || ' ' || zt.val('$.item.state'),
            zt.code || ' is repaired and can be lent again. 45.5 free');
    zt.yes('the note about the damage is gone from its remark', zt.val('$.item.remark') IS NULL);
    zt.ajax('store_repairs');
    zt.show('store_repairs after');
    zt.same('the year adds up', zt.val('$.years[0].repairs') || ', RM' || zt.val('$.years[0].cost_rm'), '1, RM45.5');

    -- an account that is not on the Teachers list has to say who it is
    stub_session.sign_in('SOMEBODY@EXAMPLE.COM');
    zt.ajax('store_damage', NULL, zt.code2, 'Crack near the bridge');
    zt.same('a name is needed', zt.val('$.message'), 'Choose which teacher you are first.');
    zt.ajax('store_damage', NULL, zt.code2, 'Crack near the bridge', '2');
    zt.show('store_damage');
    zt.same('reported in that name', zt.val('$.item.damage[0].reported_by'), 'Wong Kah Hoe');
    zt.ajax('store_damage', NULL, zt.code2, 'Again', '2');
    zt.same('not twice', zt.val('$.message'), zt.code2 || ' is already marked as damaged.');
    -- two requests that were not sent on the website
    INSERT INTO loan (member_id, due_date) VALUES (4, v_due) RETURNING loan_id INTO v_loan;
    INSERT INTO loan_item (loan_id, instrument_code) VALUES (v_loan, 'Trumpet-3');
    COMMIT;
    zt.ajax('sign_approve', v_loan, NULL, zt.ink2);
    zt.same('signing for STSO needs a name too', zt.val('$.message'), 'Choose which teacher you are, at the top of the list, first.');
    zt.ajax('sign_approve', v_loan, NULL, NULL, '2', NULL, 'Wong Kah Ho');
    zt.same('a typed name has to be right', zt.val('$.message'), 'Type your full name exactly like this: Wong Kah Hoe');
    zt.ajax('sign_approve', v_loan, NULL, NULL, '2', NULL, 'wong kah hoe');
    zt.same('approved with a typed name', zt.val('$.ok'), 'true');
    zt.ajax('sign_view', v_loan);
    zt.show('sign_view');
    zt.same('and that is on the slip', zt.val('$.teacher_name') || ', ' || zt.val('$.teacher_how') || ', ' || zt.val('$.signed_at'), 'Wong Kah Hoe, Typed, ');
    INSERT INTO loan (member_id, due_date) VALUES (8, v_due) RETURNING loan_id INTO v_loan;
    INSERT INTO loan_item (loan_id, instrument_code) VALUES (v_loan, 'Trumpet-2');
    COMMIT;
    zt.ajax('approve', v_loan, NULL, NULL, '2');
    zt.yes('approving without a signature still works, for an older page', zt.val('$.ok') = 'true' AND zt.val('$.message') LIKE '%approved%');
    zt.ajax('sign_view', v_loan);
    zt.same('then the teacher signs the printed slip', zt.val('$.decided_by') || ', ' || zt.val('$.teacher_name'), 'Wong Kah Hoe, ');

    zt.ajax('store_find', NULL, 'Kazoo-9');
    zt.same('a label that is not in the list', zt.val('$.message'), 'Kazoo-9 is not in the instrument list.');
    stub_session.sign_in('TAN.MEILING@STSO.EXAMPLE.COM');
EXCEPTION
    WHEN OTHERS THEN zt.yes('this part ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE, FALSE);
END;
/

DECLARE
    v_today  DATE := TRUNC(stso_auth.now_myt);
    v_until  DATE := TRUNC(stso_auth.now_myt) + 14;
    v_form   VARCHAR2(4000);
    v_club   NUMBER;
    v_choir  NUMBER;
    v_ids    VARCHAR2(200);
    v_n      PLS_INTEGER;

    FUNCTION day (p_day IN DATE) RETURN VARCHAR2 IS
    BEGIN
        RETURN TO_CHAR(p_day, 'FMDD Mon YYYY', 'NLS_DATE_LANGUAGE=ENGLISH');
    END day;
BEGIN
    zt.part('Loans to other clubs');
    zt.ajax('club_list');
    zt.show('club_list empty');
    zt.same('nothing is out yet', zt.val('$.open.size()') || ' ' || zt.val('$.past.size()') || ' ' || zt.val('$.clubs.size()'), '0 0 0');
    zt.same('percussion stays at school, violins do not', zt.val('$.sections[*]?(@.section == "Percussion").school_only')
            || zt.val('$.sections[*]?(@.section == "Violin").school_only'), '10');
    zt.ajax('club_free');
    zt.show('club_free');
    zt.yes('the timpani can be lent, the snare drum of a student cannot',
           INSTR(zt.j, '"code":"Percussion-1"') > 0 AND INSTR(zt.j, 'Timpani 29 inch') > 0 AND INSTR(zt.j, '"code":"Percussion-2"') = 0);

    v_form := '{"club":"Brass \"Band\"","person":"Chong Wai Ling","purpose":"Annual concert","from":"' || TO_CHAR(v_today, 'YYYY-MM-DD')
           || '","until":"' || TO_CHAR(v_until, 'YYYY-MM-DD') || '"}';
    zt.ajax('club_lend', NULL, 'Percussion-1,DoubleBass-2', zt.ink2);
    zt.same('without the form', zt.val('$.message'), 'This page is out of date. Refresh it and try again.');
    zt.ajax('club_lend', NULL, 'Percussion-1,DoubleBass-2', zt.ink2, NULL, NULL, NULL, 'club=Brass Band');
    zt.same('or with something else', zt.val('$.message'), 'This page is out of date. Refresh it and try again.');
    zt.ajax('club_lend', NULL, 'Percussion-1,DoubleBass-2', NULL, NULL, NULL, NULL, v_form);
    zt.same('without a signature', zt.val('$.message'), 'Sign in the box first.');
    zt.ajax('club_lend', NULL, 'Percussion-1,DoubleBass-2', zt.ink2, NULL, NULL, NULL, v_form, zt.ink);
    zt.show('club_lend');
    zt.same('lent', zt.val('$.message'), 'Lent to Brass "Band" until ' || day(v_until) || '.');
    v_club := zt.val('$.club_loan_id');
    zt.ajax('club_lend', NULL, 'Percussion-1', zt.ink2, NULL, NULL, NULL, v_form);
    zt.same('not twice', zt.val('$.message'), 'Percussion-1 is already with Brass "Band".');

    -- an account that is not on the Teachers list has to say who it is
    stub_session.sign_in('SOMEBODY@EXAMPLE.COM');
    v_form := '{"club":"Choir","person":"Ho Mei Fong","purpose":"Practice","from":"' || TO_CHAR(v_today - 20, 'YYYY-MM-DD')
           || '","until":"' || TO_CHAR(v_today, 'YYYY-MM-DD') || '"}';
    zt.ajax('club_lend', NULL, 'Viola-2', zt.ink2, NULL, NULL, NULL, v_form);
    zt.same('a name is needed', zt.val('$.message'), 'Choose which teacher you are first.');
    zt.ajax('club_lend', NULL, 'viola-2', NULL, '2', NULL, 'wong kah hoe', v_form);
    zt.same('lent with a typed name', zt.val('$.ok'), 'true');
    v_choir := zt.val('$.club_loan_id');
    stub_session.sign_in('TAN.MEILING@STSO.EXAMPLE.COM');
    zt.ajax('club_now');
    zt.show('club_now');
    zt.same('the one that is due first comes first', zt.val('$.open[0].club') || ', ' || zt.val('$.open[1].club') || ', ' || zt.val('$.open[1].out_now'), 'Choir, Brass "Band", 2');

    zt.ajax('club_slip', v_club);
    zt.show('club_slip');
    zt.same('the slip has both signatures', zt.val('$.signature') || ' ' || zt.val('$.person_signature') || ' ' || zt.val('$.lent_by') || ' ' || zt.val('$.how'),
            zt.ink2 || ' ' || zt.ink || ' Tan Mei Ling Drawn');
    zt.yes('and the conditions in both languages', zt.val('$.terms.version') = stso_clubs.c_terms AND LENGTH(zt.val('$.terms.en')) > 1000 AND LENGTH(zt.val('$.terms.ms')) > 1000);
    zt.ajax('club_slip', v_choir);
    zt.show('club_slip typed');
    zt.same('or a typed name, and a place to sign on paper', zt.val('$.lent_by') || ' ' || zt.val('$.how') || ' ' || zt.val('$.signature') || zt.val('$.person_signature') || zt.val('$.person_signed'), 'Wong Kah Hoe Typed false');
    zt.ajax('club_slip', '999999');
    zt.same('a slip that is not there', zt.val('$.message'), 'That club loan is not there. Refresh the list.');

    -- the rest of the teachers' page knows it too
    zt.ajax('store_find', NULL, 'percussion-1');
    zt.show('store_find club');
    zt.same('the scanner says which club', zt.val('$.item.state') || ', ' || zt.val('$.item.club[0].club') || ', ' || zt.val('$.item.club[0].person') || ', '
            || zt.val('$.item.club[0].club_loan_id') || ', ' || zt.val('$.item.school_only') || ', ' || zt.val('$.item.loan.size()'),
            'club, Brass "Band", Chong Wai Ling, ' || v_club || ', true, 0');
    INSERT INTO loan (member_id, due_date) VALUES (9, LAST_DAY(ADD_MONTHS(v_today, 2))) RETURNING loan_id INTO v_n;
    INSERT INTO loan_item (loan_id, instrument_code) VALUES (v_n, 'Viola-2');
    COMMIT;
    zt.j := stso_todo.render;
    zt.yes('the To do list says why a request cannot be approved', INSTR(zt.j, 'Viola-2 is with Choir.') > 0);
    zt.ajax('approve', v_n);
    zt.same('and the database refuses it', zt.val('$.message'), 'Viola-2 is with Choir until ' || day(v_today) || '.');
    zt.ajax('reject', v_n, NULL, 'The choir has it');
    zt.same('rejected', zt.val('$.ok'), 'true');

    zt.ajax('club_until', v_club, NULL, NULL, NULL, TO_CHAR(v_until + 7, 'YYYY-MM-DD'));
    zt.show('club_until');
    zt.same('a later date', zt.val('$.message'), 'Brass "Band" may keep them until ' || day(v_until + 7) || '.');
    zt.ajax('club_until', v_club, NULL, NULL, NULL, 'soon');
    zt.same('has to be a date', zt.val('$.message'), 'Choose a return date between today and a year from now.');

    zt.ajax('club_back', v_club, NULL, NULL, NULL, NULL, NULL, '[]');
    zt.same('nothing ticked', zt.val('$.message'), 'Tick the instruments that are back.');
    zt.ajax('club_back', v_club, NULL, NULL, NULL, NULL, NULL, '[{"code":"DoubleBass-2","condition":"Good","note":""},{"code":"Percussion-1","condition":"Damaged","note":""}]');
    zt.same('damage needs a note', zt.val('$.message'), 'Write what is wrong with Percussion-1.');
    zt.ajax('club_now');
    zt.same('and then nothing was saved', zt.val('$.open[1].out_now'), '2');
    zt.ajax('club_back', v_club, NULL, NULL, NULL, NULL, NULL, '[{"code":"DoubleBass-2","condition":"Good","note":"One string is new"}]');
    zt.show('club_back');
    zt.same('one is back', zt.val('$.message'), 'DoubleBass-2 is back from Brass "Band". Still out: 1.');
    zt.ajax('club_now');
    zt.show('club_now one back');
    zt.same('it stays on the slip, and the later date too', zt.val('$.open[1].items[*]?(@.code == "DoubleBass-2").returned_to') || ', ' || zt.val('$.open[1].moved_by') || ', ' || zt.val('$.open[1].out_now'),
            'Tan Mei Ling, Tan Mei Ling, 1');
    zt.ajax('club_back', v_club, NULL, NULL, NULL, NULL, NULL, '[{"code":"Percussion-1","condition":"Damaged","note":"Cracked \"rim\""}]');
    zt.same('and the other', zt.val('$.message'), 'Percussion-1 is back from Brass "Band". That was everything.');
    zt.ajax('club_slip', v_club);
    zt.show('club_slip over');
    zt.ajax('store_find', NULL, 'Percussion-1');
    zt.show('store_find after a club');
    zt.same('the damage names the club, and no student', zt.val('$.item.state') || '; ' || zt.val('$.item.damage[0].what') || '; ' || zt.val('$.item.damage[0].last_with')
            || '; ' || zt.val('$.item.history[0].name') || '; ' || zt.val('$.item.history[0].class_name'),
            'damaged; Cracked "rim" (came back from Brass "Band"); ; Brass "Band"; Chong Wai Ling');

    SELECT LISTAGG(section_id, ',') WITHIN GROUP (ORDER BY section_id) INTO v_ids FROM section WHERE section_name IN ('Percussion', 'Cello');
    zt.ajax('club_sections', NULL, v_ids);
    zt.show('club_sections');
    zt.same('another list of closed sections', zt.val('$.message'), 'Saved. These stay at school: Cello, Percussion.');
    zt.ajax('club_sections');
    zt.same('never by mistake', zt.val('$.message'), 'This page is out of date. Refresh it and try again.');
    zt.ajax('club_list');
    zt.show('club_list');
    zt.same('one club still has something, one brought everything back', zt.val('$.open[0].club') || ', ' || zt.val('$.open.size()') || ', ' || zt.val('$.past[0].club') || ', '
            || zt.val('$.past[0].items[0].returned_to') || ', ' || zt.val('$.past.size()') || ', ' || zt.val('$.clubs[0].person'),
            'Choir, 1, Brass "Band", Tan Mei Ling, 1, Ho Mei Fong');
EXCEPTION
    WHEN OTHERS THEN zt.yes('this part ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE, FALSE);
END;
/

DECLARE
    v_n      NUMBER;
    v_worth  NUMBER;
    v_sum    NUMBER;
    v_year   VARCHAR2(4) := TO_CHAR(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24, 'YYYY');
BEGIN
    zt.part('The instrument record');
    SELECT COUNT(*), SUM(CASE WHEN condition_grade <> 'Written Off' THEN price_rm END) INTO v_n, v_worth FROM instrument;
    zt.ajax('asset_list');
    zt.same('every instrument is on it, also what is written off', zt.val('$.items.size()'), v_n);
    SELECT SUM(price_rm) INTO v_sum
      FROM JSON_TABLE(zt.j, '$.items[*]' COLUMNS (price_rm NUMBER PATH '$.price_rm', state VARCHAR2(12) PATH '$.condition'))
     WHERE state <> 'Written Off';
    zt.same('its prices add up to what STSO owns', v_sum, v_worth);
    zt.yes('nobody has written down who paid', INSTR(zt.j, '"paid_by"') = 0 AND INSTR(zt.j, '"came_in"') = 0);

    zt.ajax('asset_note', NULL, 'Cello-1,Cello-2', 'PIBG', NULL, '2019');
    zt.show('asset_note');
    zt.same('two cellos from the PIBG', zt.val('$.message'), 'Saved for 2 instruments.');
    zt.ajax('asset_note', NULL, 'Violin-1', 'Gift');
    zt.same('a violin that was a gift', zt.val('$.message'), 'Saved for Violin-1.');
    zt.ajax('asset_list');
    zt.show('asset_list');
    zt.same('the list says so', zt.val('$.items[*]?(@.code == "Cello-2").paid_by') || ' ' || zt.val('$.items[*]?(@.code == "Cello-2").came_in') || ', '
            || zt.val('$.items[*]?(@.code == "Violin-1").paid_by') || ' ' || zt.val('$.items[*]?(@.code == "Violin-1").came_in'), 'PIBG 2019, Gift ');
    zt.ajax('asset_note', NULL, 'Violin-1', 'None');
    zt.same('it was not a gift', zt.val('$.message'), 'Saved for Violin-1.');
    zt.ajax('asset_note', NULL, 'Cello-3,Cello-9', 'STSO');
    zt.same('one that does not exist', zt.val('$.message'), 'Cello-9 is not in the instrument list. Nothing was saved.');
    zt.ajax('asset_note', NULL, 'Cello-3', 'STSO', NULL, '19');
    zt.same('a year in two digits', zt.val('$.message'), 'Type the year with four digits, from 1950 to ' || v_year || '.');
    zt.ajax('asset_note', NULL, 'Cello-3', 'Father Christmas');
    zt.same('somebody who is not on the list', zt.val('$.message'), 'Choose who paid from the list.');
    zt.ajax('asset_note', NULL, NULL, 'STSO');
    zt.same('nothing ticked', zt.val('$.message'), 'Tick the instruments first.');
    stub_session.sign_in('OFFICE@STSO.EXAMPLE.COM');
    zt.ajax('asset_note', NULL, 'Cello-3', 'STSO');
    zt.same('an account that is no teacher says who it is', zt.val('$.message'), 'Choose which teacher you are first.');
    stub_session.sign_in('TAN.MEILING@STSO.EXAMPLE.COM');
    SELECT COUNT(*) INTO v_n FROM instrument_origin;
    zt.same('and only the two cellos are written down', v_n, 2);
EXCEPTION
    WHEN OTHERS THEN
        stub_session.sign_in('TAN.MEILING@STSO.EXAMPLE.COM');
        zt.yes('this part ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE, FALSE);
END;
/

DECLARE
    v_members  NUMBER;
    v_things   NUMBER;
    v_n        NUMBER;
    v_list     CONSTANT VARCHAR2(400) := '["Test Pertama","1 Test","Violin"],["Lim Jia Hui","5 Bestari","Violin"],["Lim Jia Hui","6 Test","Violin"],["Test Kedua","1 Test","Kazoo"],["Test Ketiga","1 Test","Cello"]';

    -- "16 30": how many students and instruments there are now
    FUNCTION now_there RETURN VARCHAR2 IS
        v_a NUMBER;
        v_b NUMBER;
    BEGIN
        SELECT COUNT(*) INTO v_a FROM member;
        SELECT COUNT(*) INTO v_b FROM instrument;
        RETURN (v_a - v_members) || ' ' || (v_b - v_things);
    END now_there;
BEGIN
    zt.part('A list copied from Excel');
    SELECT COUNT(*) INTO v_members FROM member;
    SELECT COUNT(*) INTO v_things FROM instrument;
    SELECT COUNT(*) INTO v_n FROM section;
    zt.ajax('list_start');
    zt.show('list_start');
    zt.same('what there is now', zt.val('$.students') || ' ' || zt.val('$.instruments') || ' ' || zt.val('$.sections.size()'), v_members || ' ' || v_things || ' ' || v_n);

    zt.ajax('list_check', 'students', v_list, NULL, NULL, '5');
    zt.show('list_check');
    zt.same('two are new', zt.val('$.new') || ' ' || zt.val('$.rows.size()'), '2 3');
    zt.same('what becomes of the others, by their place on the list',
            zt.val('$.rows[0].n') || zt.val('$.rows[0].state') || ' ' || zt.val('$.rows[1].n') || zt.val('$.rows[1].state') || ' ' || zt.val('$.rows[2].n') || zt.val('$.rows[2].state'), '2there 3look 4bad');
    zt.same('with the reason', zt.val('$.rows[2].why'), 'There is no section Kazoo.');
    zt.same('looking adds nobody', now_there, '0 0');

    zt.ajax('list_save', 'students', v_list, '3', NULL, '5');
    zt.same('somebody who saw three new ones', zt.val('$.message'), 'Something changed in the meantime, so nothing was added. Look at the list again.');
    zt.ajax('list_save', 'students', v_list, NULL, NULL, '5');
    zt.same('somebody who does not say how many', zt.val('$.ok'), 'false');
    zt.same('add nobody', now_there, '0 0');

    -- everything or nothing: the second of the two cannot be saved
    EXECUTE IMMEDIATE 'CREATE TRIGGER zt_fails BEFORE INSERT ON member FOR EACH ROW WHEN (NEW.full_name = ''Test Ketiga'') BEGIN RAISE_APPLICATION_ERROR(-20001, ''No.''); END;';
    zt.ajax('list_save', 'students', v_list, '2', NULL, '5');
    zt.same('one that cannot be saved', zt.val('$.ok') || ': ' || now_there, 'false: 0 0');
    EXECUTE IMMEDIATE 'DROP TRIGGER zt_fails';

    zt.ajax('list_save', 'students', v_list, '2', NULL, '5');
    zt.show('list_save');
    zt.same('both are added', zt.val('$.message') || ' ' || now_there, '2 students added. 2 0');
    zt.ajax('list_save', 'students', v_list, '2', NULL, '5');
    zt.same('pressing twice adds nobody twice', zt.val('$.ok') || ': ' || now_there, 'false: 2 0');
    zt.ajax('list_check', 'students', v_list, NULL, NULL, '5');
    zt.same('and the list says so', zt.val('$.new') || ' ' || zt.val('$.rows.size()'), '0 5');

    zt.ajax('list_check', 'instruments', '["Test-1","Violin","Yamaha","","700"],["Violin-1","Violin","Suzuki","","700"]', NULL, NULL, '5',
            '["Test-2","Violin","","","700"]', '["Test-3","Violin","","",""]', '["Test-4","Violin","","","700"]');
    zt.show('list_check');
    zt.same('a long list comes in four pieces', zt.val('$.new') || ': ' || zt.val('$.rows[0].n') || ' ' || zt.val('$.rows[0].why') || ' ' || zt.val('$.rows[1].n') || ' ' || zt.val('$.rows[1].why'),
            '3: 2 Is here as Yamaha, YV5-10231. 4 There is no price.');
    zt.ajax('list_save', 'instruments', '["Test-1","Violin","Yamaha","","700"],["Violin-1","Violin","Suzuki","","700"]', '3', NULL, '5',
            '["Test-2","Violin","","","700"]', '["Test-3","Violin","","",""]');
    zt.same('when one of them is lost, nothing is saved', zt.val('$.message') || ' ' || now_there, 'The list did not arrive in one piece. Paste it again. 2 0');
    zt.ajax('list_save', 'instruments', '["Test-1","Violin","Yamaha","","700"]', '1', NULL, '1');
    zt.same('one instrument', zt.val('$.message') || ' ' || now_there, '1 instrument added. 2 1');
    zt.ajax('list_check', 'teachers', '["Test-1","Violin"]', NULL, NULL, '1');
    zt.same('a list of something else', zt.val('$.message'), 'Choose students or instruments first.');
    zt.ajax('list_check', 'students', '["Test Keempat","1 Test","Violin"],["Test', NULL, NULL, '2');
    zt.same('a list that was cut', zt.val('$.message'), 'The list did not arrive in one piece. Paste it again.');

    DELETE FROM member WHERE class_name = '1 Test';
    DELETE FROM instrument WHERE instrument_code = 'Test-1';
    COMMIT;
    zt.same('as before', now_there, '0 0');
EXCEPTION
    WHEN OTHERS THEN zt.yes('this part ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE, FALSE);
END;
/

DECLARE
    v_today  DATE := TRUNC(stso_auth.now_myt);
    v_due    DATE := LAST_DAY(ADD_MONTHS(TRUNC(stso_auth.now_myt), 2));
    v_haziq  VARCHAR2(64);
    v_code   VARCHAR2(20);
    v_second VARCHAR2(20);
    v_class  VARCHAR2(20);
    v_text   VARCHAR2(4000);
    v_loan   NUMBER;
    v_other  NUMBER;
    v_n      PLS_INTEGER;
    v_html   CLOB;
    c_receipt CONSTANT VARCHAR2(400) := 'data:image/jpeg;base64,' || TRANSLATE(UTL_RAW.CAST_TO_VARCHAR2(UTL_ENCODE.BASE64_ENCODE(
                                            HEXTORAW('FFD8FF' || RPAD('E0', 180, '01') || 'FFD9'))), 'A' || CHR(10) || CHR(13), 'A');

    FUNCTION day (p_day IN DATE) RETURN VARCHAR2 IS
    BEGIN
        RETURN TO_CHAR(p_day, 'FMDD Mon YYYY', 'NLS_DATE_LANGUAGE=ENGLISH');
    END day;

    FUNCTION token (p_email IN VARCHAR2) RETURN VARCHAR2 IS
    BEGIN
        zt.field('email', p_email);
        zt.field('password', 'cello strings 9');
        zt.post('auth/login', 200);
        RETURN zt.val('$.token');
    END token;

    -- an instrument that nobody has, and that nobody asked for
    FUNCTION free_one (p_but IN VARCHAR2 DEFAULT '-') RETURN VARCHAR2 IS
        v VARCHAR2(20);
    BEGIN
        SELECT MIN(i.instrument_code) INTO v
          FROM instrument i
         WHERE i.condition_grade = 'Good' AND i.remark IS NULL AND i.instrument_code <> p_but
           AND stso_todo.club_with(i.instrument_code) IS NULL
           AND stso_todo.stays_at_school(i.instrument_code) = 'N'
           AND NOT EXISTS (SELECT 1 FROM loan_item li JOIN loan l ON l.loan_id = li.loan_id
                            WHERE li.instrument_code = i.instrument_code AND li.return_date IS NULL
                              AND l.status IN ('Pending', 'Approved'));
        RETURN v;
    END free_one;

    -- Priya asks on the website
    PROCEDURE ask_for (p_codes IN VARCHAR2, p_status IN PLS_INTEGER DEFAULT 201) IS
    BEGIN
        zt.field('token', zt.tok);
        zt.field('codes', p_codes);
        zt.field('due_month', TO_CHAR(v_due, 'YYYY-MM'));
        zt.field('terms', stso_sign.c_terms);
        zt.field('agree', '1');
        zt.field('signature', zt.ink);
        zt.field('parent', 'later');
        zt.post('me/request', p_status);
        IF p_status = 201 THEN
            v_loan := zt.val('$.loan_id');
        END IF;
    END ask_for;

    -- Somebody asked on paper, and the teacher typed it in
    PROCEDURE typed_in (p_member IN NUMBER, p_code IN VARCHAR2, p_second IN VARCHAR2 DEFAULT NULL) IS
    BEGIN
        INSERT INTO loan (member_id, due_date) VALUES (p_member, v_due) RETURNING loan_id INTO v_other;
        INSERT INTO loan_item (loan_id, instrument_code) VALUES (v_other, p_code);
        IF p_second IS NOT NULL THEN
            INSERT INTO loan_item (loan_id, instrument_code) VALUES (v_other, p_second);
        END IF;
        COMMIT;
    END typed_in;

    PROCEDURE withdraw (p_token IN VARCHAR2, p_loan IN VARCHAR2, p_status IN PLS_INTEGER, p_message IN VARCHAR2) IS
    BEGIN
        zt.field('token', p_token);
        zt.field('loan_id', p_loan);
        zt.post('me/withdraw', p_status);
        zt.same('  with this message', zt.val('$.message'), p_message);
    END withdraw;

    FUNCTION asked (p_code IN VARCHAR2) RETURN VARCHAR2 IS
    BEGIN
        RETURN zt.val('$.instruments[*]?(@.code == "' || p_code || '").asked');
    END asked;

    FUNCTION on_slip (p_code IN VARCHAR2) RETURN VARCHAR2 IS
    BEGIN
        RETURN zt.val('$.items[*]?(@.instrument_code == "' || p_code || '").not_collected');
    END on_slip;

    FUNCTION of_loan (p_loan IN NUMBER) RETURN VARCHAR2 IS   -- "Approved: Violin-1 out, Violin-3 waiting"
        v VARCHAR2(400);
    BEGIN
        SELECT l.status || ': ' || LISTAGG(li.instrument_code || CASE WHEN li.return_date IS NOT NULL THEN ' back' WHEN li.borrow_date IS NOT NULL THEN ' out' ELSE ' waiting' END, ', ')
                                   WITHIN GROUP (ORDER BY li.instrument_code)
          INTO v
          FROM loan l JOIN loan_item li ON li.loan_id = l.loan_id
         WHERE l.loan_id = p_loan
         GROUP BY l.status;
        RETURN v;
    END of_loan;
BEGIN
    zt.part('Two students want the same instrument, and one changes her mind');
    v_haziq := token('zt.haziq@moe-dl.edu.my');
    zt.tok  := token('zt.priya@moe-dl.edu.my');
    v_code  := free_one;
    ask_for(v_code);
    typed_in(9, v_code);
    SELECT class_name INTO v_class FROM member WHERE member_id = 9;
    zt.field('token', zt.tok);
    zt.post('me/data', 200);
    zt.show('me/data');
    zt.same('she sees that one other student asked for it, and not who', asked(v_code) || ' ' || INSTR(zt.j, 'Yap Jun Hao'), '1 0');
    zt.field('token', v_haziq);
    zt.post('me/data', 200);
    zt.same('for everybody else it is two', asked(v_code), '2');
    zt.yes('and nothing where nobody waits', asked(free_one) IS NULL);
    v_html := stso_todo.render;
    zt.yes('the teacher sees on each request who else wants it, and who asked first',
           INSTR(v_html, '<ul class="todo-also"><li>Yap Jun Hao, ' || v_class || ', asked for ' || v_code || ' later: request ' || v_other || ', sent ' || day(v_today) || '.</li></ul>') > 0
           AND INSTR(v_html, '<ul class="todo-also"><li>Priya a&#x2F;p Raj Kumar, 4 Amanah, asked for ' || v_code || ' earlier: request ' || v_loan || ', sent ' || day(v_today) || '.</li></ul>') > 0);

    ask_for(free_one, 400);
    zt.same('one request at a time', zt.val('$.message'),
            'Your request ' || v_loan || ' is still waiting for a teacher. To ask for something else, withdraw it under My Request first.');
    withdraw(NULL, v_loan, 401, 'Please sign in again.');
    withdraw(v_haziq, v_loan, 404, 'You have no request with that number.');
    withdraw(zt.tok, 'abc', 404, 'You have no request with that number.');
    withdraw(zt.tok, v_loan, 200, NULL);
    zt.show('me/withdraw');
    SELECT (SELECT COUNT(*) FROM loan WHERE loan_id = v_loan) + (SELECT COUNT(*) FROM loan_item WHERE loan_id = v_loan)
         + (SELECT COUNT(*) FROM loan_agreement WHERE loan_id = v_loan) + (SELECT COUNT(*) FROM loan_agreement_item WHERE loan_id = v_loan) INTO v_n FROM dual;
    zt.same('nothing of it is left, also not the signature', v_n, 0);
    withdraw(zt.tok, v_loan, 404, 'You have no request with that number.');
    v_text := 'Request ' || v_loan || ' is not there any more. The student may have withdrawn it. The list has been refreshed.';
    zt.ajax('sign_approve', v_loan, NULL, zt.ink2);
    zt.same('a teacher who still has it on the screen', zt.val('$.message'), v_text);
    zt.ajax('reject', v_loan, NULL, 'x');
    zt.same('hears why', zt.val('$.message'), v_text);
    zt.yes('and the other request stands alone', INSTR(stso_todo.render, ', asked for ' || v_code) = 0);
    zt.ajax('reject', v_other, NULL, 'x');

    zt.part('Approved, and nobody comes');
    -- Trumpet-2, which another teacher approved for her above, 16 days ago by now
    SELECT MAX(loan_id) INTO v_loan FROM loan WHERE member_id = 8 AND status = 'Approved';
    UPDATE loan SET request_date = v_today - 17, decision_date = v_today - 16 WHERE loan_id = v_loan;
    COMMIT;
    v_html := stso_todo.render;
    zt.yes('the list says how long, and asks before it does anything',
           INSTR(v_html, '<p class="todo-wait">Waiting to be collected for 16 days.</p>') > 0
           AND INSTR(v_html, 'Did nobody come for <b>Trumpet-2</b>, or is it not needed any more? It becomes free for others, and request ' || v_loan || ' ends as not collected.</p>') > 0);
    zt.same('how long only where it is long', REGEXP_COUNT(v_html, 'todo-wait'), 1);
    zt.ajax('uncollected', v_loan);
    zt.show('uncollected');
    zt.same('not collected', zt.val('$.message') || ' ' || of_loan(v_loan), 'Trumpet-2 is no longer reserved. Request ' || v_loan || ' is closed. Closed: Trumpet-2 waiting');
    zt.ajax('uncollected', v_loan);
    zt.same('once', zt.val('$.ok') || ' ' || zt.val('$.message'), 'false Nothing on request ' || v_loan || ' is waiting to be collected. The list has been refreshed.');
    zt.ajax('handover', v_loan, 'Trumpet-2');
    zt.same('it cannot be handed over after that', zt.val('$.message'), 'Trumpet-2 on request ' || v_loan || ' is not waiting to be handed over. The list has been refreshed.');
    zt.ajax('uncollected', '999999');
    zt.same('a request that is not there', zt.val('$.message'), 'That request is not there any more. The list has been refreshed.');
    zt.field('token', zt.tok);
    zt.post('me/data', 200);
    zt.show('me/data');
    v_text := '$.requests[*]?(@.loan_id == ' || v_loan || ').';
    zt.same('the student sees it, with nothing to pay', zt.val(v_text || 'item_state') || ', ' || zt.val(v_text || 'fee_due_rm') || ', ' || zt.val(v_text || 'remark'),
            'Closed, , Not collected by ' || day(v_today));
    zt.same('and everybody can ask for it', zt.val('$.instruments[*]?(@.code == "Trumpet-2").state'), 'Available');
    zt.ajax('sign_view', v_loan);
    zt.show('sign_view');
    zt.same('the slip says it', zt.val('$.status') || ' ' || on_slip('Trumpet-2'), 'Closed 1');
    zt.ajax('sign_find', NULL, NULL, 'stso' || v_loan);
    zt.show('sign_find');
    zt.same('and the list of slips', zt.val('$.items[0].loan_id') || ' ' || zt.val('$.items[0].not_collected'), v_loan || ' 1');

    zt.part('A part of a loan that nobody comes for');
    v_code   := free_one;
    v_second := free_one(v_code);
    ask_for(v_code || ',' || v_second);
    zt.ajax('sign_approve', v_loan, NULL, zt.ink2);
    withdraw(zt.tok, v_loan, 400, 'A teacher has already approved request ' || v_loan || '. If you do not need it any more, tell an orchestra teacher.');
    zt.field('token', zt.tok);
    zt.field('loan_id', v_loan);
    zt.field('amount_rm', '10');
    zt.field('receipt_data', c_receipt);
    zt.post('me/payment-proof', 200);
    zt.ajax('uncollected', v_loan);
    zt.same('a receipt that waits comes first', zt.val('$.message') || ' ' || of_loan(v_loan),
            'Review the submitted DuitNow receipt first. Approved: ' || v_code || ' waiting, ' || v_second || ' waiting');
    FOR p IN (SELECT proof_id, revision FROM payment_proof WHERE loan_id = v_loan) LOOP
        zt.ajax('proof_verify', v_loan, p.proof_id, p.revision);
    END LOOP;
    zt.ajax('handover', v_loan, v_code);
    v_html := stso_todo.render;
    zt.yes('the question about the other one', INSTR(v_html, 'Did nobody come for <b>' || v_second || '</b>, or is it not needed any more? It becomes free for others and comes off request '
           || v_loan || '. The fee is already paid. That stays in the records.</p>') > 0);
    zt.ajax('uncollected', v_loan);
    zt.same('comes off the loan', zt.val('$.message') || ' ' || of_loan(v_loan),
            v_second || ' is no longer reserved. The rest of request ' || v_loan || ' stays on loan. Approved: ' || v_code || ' out');
    SELECT remark INTO v_text FROM loan_item WHERE loan_id = v_loan;
    zt.same('and the record says so', v_text, v_second || ' not collected by ' || day(v_today));
    zt.ajax('sign_view', v_loan);
    zt.show('sign_view');
    zt.same('the signed slip has both, and says which one was not collected',
            zt.val('$.items.size()') || ' ' || on_slip(v_second) || ' ' || on_slip(v_code) || ' ' || zt.val('$.changed') || ' ' || zt.val('$.signature'), '2 1  false ' || zt.ink);
    zt.ajax('return', v_loan, v_code, NULL, NULL, 'Good');
    zt.yes('the loan ends when the rest is back', zt.val('$.message') LIKE '%so the loan is closed.');

    typed_in(12, v_code, v_second);
    zt.ajax('approve', v_other);
    zt.ajax('handover', v_other, v_code);
    zt.ajax('return', v_other, v_code, NULL, NULL, 'Good');
    zt.same('one is back, the other was never collected', of_loan(v_other), 'Approved: ' || v_code || ' back, ' || v_second || ' waiting');
    zt.ajax('uncollected', v_other);
    zt.same('then this ends the loan', zt.val('$.message') || ' ' || of_loan(v_other), v_second || ' is no longer reserved. Request ' || v_other || ' is closed. Closed: ' || v_code || ' back');

    typed_in(12, v_code, v_second);
    zt.ajax('approve', v_other);
    zt.ajax('store_damage', NULL, v_second, 'It fell over');
    zt.same('it breaks before anybody comes', zt.val('$.ok'), 'true');
    zt.ajax('handover', v_other, v_second);
    zt.same('so nobody can have it', zt.val('$.message') || ' ' || of_loan(v_other), v_second || ' is damaged, so it stays here. Have it repaired first, or press Not collected. Approved: '
            || v_code || ' waiting, ' || v_second || ' waiting');
    zt.yes('and the list says why', INSTR(stso_todo.render, ', damaged</span><button type="button" class="t-Button t-Button--hot" data-todo="handover" data-loan="' || v_other || '" data-code="' || v_second || '"') > 0);
    zt.ajax('uncollected', v_other);
    zt.same('and the loan can still be ended', zt.val('$.message') || ' ' || of_loan(v_other), v_code || ' and ' || v_second || ' are no longer reserved. Request ' || v_other
            || ' is closed. Closed: ' || v_code || ' waiting, ' || v_second || ' waiting');
    zt.ajax('store_fixed', NULL, v_second, 'Glued', NULL, 'Good');
    zt.same('repaired', zt.val('$.ok'), 'true');
EXCEPTION
    WHEN OTHERS THEN zt.yes('this part ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE, FALSE);
END;
/

BEGIN
    zt.part('Logins, the committee and the old forms');
    zt.ajax('login_list');
    zt.yes('the list of logins', zt.val('$.items.size()') = '16' AND INSTR(zt.j, '"state":"active"') > 0);
    zt.ajax('login_off', '4');
    zt.same('a login turned off', zt.val('$.ok'), 'true');
    zt.student(1, 'zt.lim@moe-dl.edu.my');
    zt.field('token', zt.tok);
    zt.post('me/data', 200);
    zt.yes('the President sees who holds what', zt.val('$.me.post') = 'President' AND INSTR(zt.j, '"holder"') > 0 AND zt.val('$.loans.size()') > 0);
    zt.show('me/data committee');
    zt.same('and which club has what', zt.val('$.club_items[0].code') || ', ' || zt.val('$.club_items[0].club') || ', ' || zt.val('$.school_only.size()'), 'Viola-2, Choir, 2');

    stso_portal.set_committee_pin(1, '482913');
    COMMIT;
    zt.field('full_name', 'Lim Jia Hui');
    zt.field('pin', '482913');
    zt.post('committee/login', 200);
    zt.tok := zt.val('$.token');
    zt.field('token', zt.tok);
    zt.post('committee/data', 200);
    zt.field('token', zt.tok);
    zt.post('committee/logout', 200);
    zt.field('token', zt.tok);
    zt.post('committee/data', 401);

    zt.field('full_name', 'Muhammad Haziq bin Rahman');
    zt.field('class_name', '4 Dedikasi');
    zt.field('ic4', '0004');
    zt.post('status', 200);
    zt.field('full_name', 'Muhammad Haziq bin Rahman');
    zt.field('class_name', '4 Dedikasi');
    zt.field('ic4', '9999');
    zt.post('status', 404);
    zt.field('full_name', 'Muhammad Haziq bin Rahman');
    zt.field('class_name', '4 Dedikasi');
    zt.field('ic4', '9999');
    zt.field('codes', 'Violin-1');
    zt.post('request', 400);
    zt.field('full_name', 'Muhammad Haziq bin Rahman');
    zt.field('class_name', '4 Dedikasi');
    zt.field('ic4', '9999');
    zt.post('payment-proof', 400);
EXCEPTION
    WHEN OTHERS THEN zt.yes('this part ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE, FALSE);
END;
/

DECLARE
    v_n PLS_INTEGER := 0;
BEGIN
    zt.part('Personal data');
    FOR r IN (SELECT t.uri_template AS route FROM user_ords_handlers h JOIN user_ords_templates t ON t.id = h.template_id
               WHERE h.method = 'GET' ORDER BY 1) LOOP
        zt.j := stub_http.get_rows(r.route);
        zt.g_seen := zt.g_seen || zt.j;
        zt.yes('GET ' || r.route || ' runs', DBMS_LOB.GETLENGTH(zt.j) > CASE r.route WHEN 'loans' THEN 1 ELSE 20 END);
        IF r.route = 'loans' THEN
            zt.same('and gives no loans to the public', DBMS_LOB.SUBSTR(zt.j, 100, 1), '[]');
        END IF;
    END LOOP;
    -- "/" is written as \/ in JSON and as &#x2F; in HTML; no sample address has one.
    FOR r IN (SELECT full_name, ic_no, phone_no, address FROM member
              UNION ALL SELECT full_name, NULL, phone_no, NULL FROM teacher) LOOP
        IF INSTR(zt.g_seen, r.ic_no) > 0 OR INSTR(zt.g_seen, REPLACE(r.ic_no, '-')) > 0
           OR INSTR(zt.g_seen, r.phone_no) > 0 OR INSTR(zt.g_seen, r.address) > 0 THEN
            v_n := v_n + 1;
            zt.yes('the details of ' || r.full_name || ' stay in the database', FALSE);
        END IF;
    END LOOP;
    zt.yes('no IC number, phone number or address in ' || ROUND(DBMS_LOB.GETLENGTH(zt.g_seen) / 1000) || ' thousand letters of answers', v_n = 0);
EXCEPTION
    WHEN OTHERS THEN zt.yes('this part ran to its end: ' || SQLERRM || ' ' || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE, FALSE);
END;
/

BEGIN
    DBMS_OUTPUT.PUT_LINE(CHR(10) || 'Result: ' || zt.g_pass || ' passed, ' || zt.g_fail || ' failed');
END;
/
