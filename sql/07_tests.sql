-- =====================================================================
-- STSO Inventory & Loan Database
-- 07_tests.sql  (testing and verification)
--
-- Tries to break every business rule and checks that Oracle refuses,
-- then checks that normal work still goes through. Every test runs
-- inside a savepoint and is rolled back, so the data is not changed.
-- Run after 05_daily_operations.sql, with server output switched on.
--
-- Output: one line per test, PASS or FAIL, with Oracle's message,
-- then a summary line. Expected result: all tests PASS.
--
-- Error numbers:  -1 unique key   -1400 NOT NULL   -2290 CHECK
--                 -2291 parent key not found   -2292 child rows exist
--                 -20001 .. -20011 our triggers (see 02_triggers.sql)
-- =====================================================================
SET SERVEROUTPUT ON

DECLARE
    g_pass PLS_INTEGER := 0;
    g_fail PLS_INTEGER := 0;

    -- The statement must be refused with error p_code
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

    -- The statement (or PL/SQL block) must run without error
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
    DBMS_OUTPUT.PUT_LINE('--- Constraints (01_create_tables.sql) ---');

    expect_error('T01 BR1  two instruments cannot share a code', -1,
        q'[INSERT INTO instrument VALUES ('Violin-1', 1, 'Yamaha', 'NEW-001', 700, 'Good', NULL)]');

    expect_error('T02 BR1  an instrument must belong to an existing section', -2291,
        q'[INSERT INTO instrument VALUES ('Harp-1', 99, 'Lyon', 'LH-001', 9000, 'Good', NULL)]');

    expect_error('T03 BR2  price must be more than RM 0', -2290,
        q'[INSERT INTO instrument VALUES ('Violin-9', 1, 'Yamaha', 'NEW-002', 0, 'Good', NULL)]');

    expect_error('T04 BR3  condition must be Good, Fair, Damaged or Written Off', -2290,
        q'[UPDATE instrument SET condition_grade = 'Broken' WHERE instrument_code = 'Violin-1']');

    expect_error('T05 BR3  brand is required', -1400,
        q'[INSERT INTO instrument VALUES ('Violin-9', 1, NULL, 'NEW-003', 700, 'Good', NULL)]');

    expect_error('T06 BR4  one profile per IC number', -1,
        q'[INSERT INTO member (ic_no, full_name, class_name, phone_no, section_id)
           VALUES ('090314-08-0001', 'Copy of Lim Jia Hui', '5 Bestari', '012-3999999', 1)]');

    expect_error('T07 BR4  attire size must be XS to XXL', -2290,
        q'[UPDATE member SET attire_size = 'XXS' WHERE member_id = 1]');

    expect_error('T08 BR4  IC number must look like 090314-08-0001', -2290,
        q'[UPDATE member SET ic_no = '12345' WHERE member_id = 1]');

    expect_error('T09 BR7  a decided loan needs the deciding teacher', -2290,
        q'[UPDATE loan SET status = 'Approved' WHERE loan_id = 12]');

    expect_error('T10 BR9  due date must be the last day of a month', -2290,
        q'[INSERT INTO loan (member_id, request_date, due_date)
           VALUES (3, DATE '2026-12-09', DATE '2027-03-15')]');

    expect_error('T11 BR9  a loan cannot be longer than 1 year', -2290,
        q'[INSERT INTO loan (member_id, request_date, due_date)
           VALUES (3, DATE '2026-12-09', DATE '2028-01-31')]');

    expect_error('T12 BR10 return date cannot be before the borrow date', -2290,
        q'[UPDATE loan_item SET return_date = DATE '2026-06-01', return_sign = 'Tan Mei Ling'
           WHERE loan_id = 5 AND instrument_code = 'Violin-7']');

    expect_error('T13 BR10 a return must be signed', -2290,
        q'[UPDATE loan_item SET return_date = DATE '2026-12-12'
           WHERE loan_id = 5 AND instrument_code = 'Violin-7']');

    expect_error('T14 BR11 a loan is paid for only once', -1,
        q'[INSERT INTO payment (loan_id, rate_code, paid_date) VALUES (1, 'LONG', DATE '2026-02-01')]');

    expect_error('T15 FK   an instrument with loan history cannot be deleted', -2292,
        q'[DELETE FROM instrument WHERE instrument_code = 'Violin-6']');

    expect_error('T16 FK   a member with loan history cannot be deleted', -2292,
        q'[DELETE FROM member WHERE member_id = 1]');

    expect_error('T17 R8   committee views are read-only', -42399,
        q'[UPDATE v_committee_members SET attire_size = 'L' WHERE member_id = 1]');


    DBMS_OUTPUT.PUT_LINE(CHR(10) || '--- Triggers (02_triggers.sql) ---');

    expect_error('T18 BR6  a request covers at most 2 instruments', -20001,
        q'[INSERT INTO loan_item (loan_id, instrument_code) VALUES (5, 'Violin-3')]');

    expect_error('T19 BR8  a damaged instrument cannot be requested', -20002,
        q'[INSERT INTO loan_item (loan_id, instrument_code) VALUES (13, 'Clarinet-3')]');

    expect_error('T20 BR8  an instrument cannot be on two open loans', -20004,
        q'[UPDATE loan SET status = 'Approved', teacher_id = 1, decision_date = DATE '2026-12-09'
           WHERE loan_id = 13]');

    expect_error('T21 BR6  a member cannot hold more than 2 instruments', -20005,
        q'[UPDATE loan SET status = 'Approved', teacher_id = 1, decision_date = DATE '2026-12-09'
           WHERE loan_id = 12]');

    expect_error('T22 BR10 no hand-over before the request is approved', -20006,
        q'[UPDATE loan_item SET borrow_date = DATE '2026-12-09', borrow_sign = 'Low Pei Shan'
           WHERE loan_id = 13]');

    expect_error('T23 BR10 a loan cannot close while an instrument is still out', -20007,
        q'[UPDATE loan SET status = 'Closed' WHERE loan_id = 5]');

    expect_error('T24 BR7  a closed loan cannot be reopened', -20008,
        q'[UPDATE loan SET status = 'Approved' WHERE loan_id = 1]');

    expect_error('T25 BR7  a rejected request cannot be approved later', -20008,
        q'[UPDATE loan SET status = 'Approved' WHERE loan_id = 4]');

    expect_error('T26 BR11 a pending request cannot be paid for', -20009,
        q'[INSERT INTO payment (loan_id, paid_date) VALUES (13, DATE '2026-12-09')]');

    expect_error('T27 BR11 the rate must match the loan length', -20010,
        q'[INSERT INTO payment (loan_id, rate_code, paid_date) VALUES (10, 'LONG', DATE '2026-12-09')]');

    expect_error('T33 BR7  an approved or closed loan cannot be deleted', -20008,
        q'[DELETE FROM loan WHERE loan_id = 10]');

    expect_error('T34 BR6  the last instrument cannot be deleted from an approved loan', -20003,
        q'[DELETE FROM loan_item WHERE loan_id = 10]');

    expect_error('T35 BR10 borrow date cannot be before the approval date', -20006,
        q'[UPDATE loan_item SET borrow_date = DATE '2026-07-01', borrow_sign = 'Lim Jia Hui'
           WHERE loan_id = 5 AND instrument_code = 'Violin-7']');

    expect_error('T36 BR9  a loan cannot be approved after its due date', -2290,
        q'[UPDATE loan SET status = 'Approved', teacher_id = 1, decision_date = DATE '2027-06-01'
           WHERE loan_id = 12]');

    expect_error('T37 BR7  items on a closed loan cannot be modified or removed', -20008,
        q'[DELETE FROM loan_item WHERE loan_id = 1 AND instrument_code = 'Violin-6']');


    DBMS_OUTPUT.PUT_LINE(CHR(10) || '--- Normal work still goes through ---');

    expect_ok('T28 BR11 rate is picked automatically: loan 7 (1 month) -> SHORT, RM 10',
        q'[DECLARE
               v_rate rental_rate.rate_code%TYPE;
               v_fee  rental_rate.fee_rm%TYPE;
           BEGIN
               INSERT INTO payment (loan_id, paid_date) VALUES (7, DATE '2026-12-09');
               SELECT p.rate_code, r.fee_rm INTO v_rate, v_fee
                 FROM payment p JOIN rental_rate r ON r.rate_code = p.rate_code
                WHERE p.loan_id = 7;
               IF v_rate <> 'SHORT' OR v_fee <> 10 THEN
                   RAISE_APPLICATION_ERROR(-20999, 'got ' || v_rate || ' RM ' || v_fee);
               END IF;
           END;]');

    expect_ok('T29 BR6  a member can request 2 instruments on one form',
        q'[BEGIN
               INSERT INTO loan (loan_id, member_id, request_date, due_date)
               VALUES (900, 3, DATE '2026-12-09', DATE '2027-06-30');
               INSERT INTO loan_item (loan_id, instrument_code) VALUES (900, 'Violin-3');
               INSERT INTO loan_item (loan_id, instrument_code) VALUES (900, 'Viola-2');
               UPDATE loan SET status = 'Approved', teacher_id = 2, decision_date = DATE '2026-12-10'
                WHERE loan_id = 900;
           END;]');

    expect_ok('T30 BR8  a returned instrument can be lent again (Cello-1, returned on loan 6)',
        q'[BEGIN
               INSERT INTO loan (loan_id, member_id, request_date, due_date)
               VALUES (901, 10, DATE '2026-12-12', DATE '2027-03-31');
               INSERT INTO loan_item (loan_id, instrument_code) VALUES (901, 'Cello-1');
               UPDATE loan SET status = 'Approved', teacher_id = 1, decision_date = DATE '2026-12-12'
                WHERE loan_id = 901;
           END;]');

    expect_ok('T31 BR6  once one instrument is returned, the member can borrow another',
        q'[BEGIN
               UPDATE loan_item SET return_date = DATE '2026-12-12', return_sign = 'Tan Mei Ling'
                WHERE loan_id = 5 AND instrument_code = 'Viola-1';
               UPDATE loan SET status = 'Approved', teacher_id = 1, decision_date = DATE '2026-12-12'
                WHERE loan_id = 12;
           END;]');

    expect_ok('T32 BR9  due date built with LAST_DAY(ADD_MONTHS(...)) is accepted',
        q'[INSERT INTO loan (member_id, request_date, due_date)
           VALUES (3, DATE '2026-12-09', LAST_DAY(ADD_MONTHS(DATE '2026-12-09', 6)))]');

    expect_ok('T38 BR7  withdrawing a pending request cascades cleanly without mutating-table error',
        q'[DELETE FROM loan WHERE loan_id = 12 AND status = 'Pending']');

    expect_ok('T39 BR7  a remark can still be added to a rejected request',
        q'[UPDATE loan_item SET remark = 'Rejected: updated note' WHERE loan_id = 4]');

    expect_ok('T40 R4   an approved item not yet handed over shows item_state = Approved',
        q'[DECLARE
               v_state VARCHAR2(20);
           BEGIN
               INSERT INTO loan (loan_id, member_id, teacher_id, request_date, status, decision_date, due_date)
               VALUES (902, 3, 1, DATE '2026-12-09', 'Approved', DATE '2026-12-10', DATE '2027-06-30');
               INSERT INTO loan_item (loan_id, instrument_code)
               VALUES (902, 'Violin-3');
               SELECT item_state INTO v_state
                 FROM v_loan_register
                WHERE loan_id = 902 AND instrument_code = 'Violin-3';
               IF v_state <> 'Approved' THEN
                   RAISE_APPLICATION_ERROR(-20999, 'got ' || v_state);
               END IF;
           END;]');

    DBMS_OUTPUT.PUT_LINE(CHR(10) || 'Result: ' || g_pass || ' passed, ' || g_fail || ' failed');
END;
/
