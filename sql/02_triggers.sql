-- =====================================================================
-- STSO Inventory & Loan Database
-- 02_triggers.sql  (PL/SQL: business rules that CHECK constraints can't do)
--
-- A CHECK constraint only sees one row. These rules have to look at
-- other rows, so they are enforced here:
--   BR6  a request covers 1-2 instruments; a member holds at most 2
--   BR8  one open loan per instrument; only usable instruments are lent
--   BR10 instruments are handed over only after approval
--   BR11 only approved loans are paid for, at the right rate band
--   Loan status flow: Pending -> Approved/Rejected, Approved -> Closed
--
-- "Open" item = on an Approved loan and not returned yet.
--
-- Why compound triggers: a normal row-level trigger on LOAN_ITEM may not
-- query LOAN_ITEM itself (ORA-04091 "table is mutating"). A compound
-- trigger collects the affected loan_ids row by row and checks them
-- once in AFTER STATEMENT, when the table can be queried safely.
--
-- Error codes raised (see README):
--   -20001 more than 2 instruments on one request          (BR6)
--   -20002 instrument not in usable condition              (BR8)
--   -20003 approving a request with no instruments         (BR6)
--   -20004 instrument already on another open loan         (BR8)
--   -20005 member would hold more than 2 instruments       (BR6)
--   -20006 instrument handed over before approval or before decision date (BR10)
--   -20007 closing a loan while an instrument is still out (BR10)
--   -20008 invalid status change, non-pending delete, or closed/rejected item edit (BR7)
--   -20009 payment for a loan that is not approved         (BR11)
--   -20010 payment rate does not match the loan length     (BR11)
--   -20011 no rate band covers the loan length             (BR11)
-- =====================================================================


-- ---------------------------------------------------------------------
-- stso_trg_ctx: tracks loan_ids being deleted by DELETE FROM loan so
-- cascading deletes on LOAN_ITEM do not query a mutating LOAN table.
-- ---------------------------------------------------------------------
CREATE OR REPLACE PACKAGE stso_trg_ctx IS
    TYPE t_id_set IS TABLE OF BOOLEAN INDEX BY PLS_INTEGER;
    g_deleting_loan_ids t_id_set;
END stso_trg_ctx;
/


-- ---------------------------------------------------------------------
-- check_loan_rules: checks every cross-row rule for one loan.
-- Called from the AFTER STATEMENT part of the triggers below.
-- ---------------------------------------------------------------------
CREATE OR REPLACE PROCEDURE check_loan_rules (p_loan_id IN NUMBER) IS
    v_status    loan.status%TYPE;
    v_member    loan.member_id%TYPE;
    v_decision  loan.decision_date%TYPE;
    v_due       loan.due_date%TYPE;
    v_items     PLS_INTEGER;
    v_count     PLS_INTEGER;
    v_code      loan_item.instrument_code%TYPE;
    v_months    NUMBER;
    v_expected  rental_rate.rate_code%TYPE;
    v_paid      rental_rate.rate_code%TYPE;
BEGIN
    BEGIN
        SELECT status, member_id, decision_date, due_date
          INTO v_status, v_member, v_decision, v_due
          FROM loan
         WHERE loan_id = p_loan_id;
    EXCEPTION
        WHEN NO_DATA_FOUND THEN
            RETURN;   -- the loan was deleted in the same statement
    END;

    SELECT COUNT(*) INTO v_items FROM loan_item WHERE loan_id = p_loan_id;

    -- BR6: one request covers at most 2 instruments
    IF v_items > 2 THEN
        RAISE_APPLICATION_ERROR(-20001,
            'BR6: loan ' || p_loan_id || ' lists ' || v_items
            || ' instruments. A request can cover at most 2.');
    END IF;

    -- BR8: only usable instruments (Good or Fair) can be requested or lent.
    -- Checked until the instrument is handed over; if it is damaged while
    -- on loan, that does not block the return.
    IF v_status IN ('Pending', 'Approved') THEN
        SELECT MIN(li.instrument_code)
          INTO v_code
          FROM loan_item li
          JOIN instrument i ON i.instrument_code = li.instrument_code
         WHERE li.loan_id = p_loan_id
           AND li.borrow_date IS NULL
           AND i.condition_grade NOT IN ('Good', 'Fair');
        IF v_code IS NOT NULL THEN
            RAISE_APPLICATION_ERROR(-20002,
                'BR8: ' || v_code || ' is not in usable condition and cannot be lent.');
        END IF;
    END IF;

    IF v_status = 'Approved' THEN
        -- Two teachers approving at the same moment must not both pass the
        -- BR6/BR8 checks below: neither would see the other's approval until
        -- it is committed. Locking the member and the instruments first makes
        -- the second approval wait here until the first commits, and its
        -- checks then see it. Rows are locked in a fixed order (member, then
        -- instruments by code) so two approvals cannot wait on each other.
        SELECT member_id INTO v_member FROM member WHERE member_id = v_member FOR UPDATE;
        FOR r IN (SELECT i.instrument_code
                    FROM instrument i
                   WHERE i.instrument_code IN (SELECT li.instrument_code FROM loan_item li WHERE li.loan_id = p_loan_id)
                   ORDER BY i.instrument_code
                     FOR UPDATE) LOOP
            NULL;
        END LOOP;

        -- BR6: an approved loan must list at least one instrument
        IF v_items = 0 THEN
            RAISE_APPLICATION_ERROR(-20003,
                'BR6: loan ' || p_loan_id || ' has no instruments and cannot be approved.');
        END IF;

        -- BR8: an instrument can be on only one open loan at a time
        SELECT MIN(li.instrument_code)
          INTO v_code
          FROM loan_item li
         WHERE li.loan_id = p_loan_id
           AND li.return_date IS NULL
           AND EXISTS (SELECT 1
                         FROM loan_item o
                         JOIN loan ol ON ol.loan_id = o.loan_id
                        WHERE o.instrument_code = li.instrument_code
                          AND o.loan_id <> li.loan_id
                          AND ol.status = 'Approved'
                          AND o.return_date IS NULL);
        IF v_code IS NOT NULL THEN
            RAISE_APPLICATION_ERROR(-20004,
                'BR8: ' || v_code || ' is already on another open loan.');
        END IF;

        -- BR6: a member can hold at most 2 instruments at a time
        SELECT COUNT(*)
          INTO v_count
          FROM loan_item o
          JOIN loan ol ON ol.loan_id = o.loan_id
         WHERE ol.member_id = v_member
           AND ol.status = 'Approved'
           AND o.return_date IS NULL;
        IF v_count > 2 THEN
            RAISE_APPLICATION_ERROR(-20005,
                'BR6: member ' || v_member || ' would hold ' || v_count
                || ' instruments. The limit is 2.');
        END IF;
    END IF;

    -- BR10: an instrument is handed over (borrow date + sign) only after approval
    IF v_status IN ('Pending', 'Rejected') THEN
        SELECT COUNT(*) INTO v_count
          FROM loan_item
         WHERE loan_id = p_loan_id
           AND borrow_date IS NOT NULL;
        IF v_count > 0 THEN
            RAISE_APPLICATION_ERROR(-20006,
                'BR10: loan ' || p_loan_id || ' is ' || v_status
                || '. Instruments can only be handed over after approval.');
        END IF;
    ELSIF v_status IN ('Approved', 'Closed') THEN
        SELECT COUNT(*) INTO v_count
          FROM loan_item
         WHERE loan_id = p_loan_id
           AND borrow_date IS NOT NULL
           AND borrow_date < v_decision;
        IF v_count > 0 THEN
            RAISE_APPLICATION_ERROR(-20006,
                'BR10: loan ' || p_loan_id || ' cannot have a borrow date before its approval date.');
        END IF;

        -- BR11: if a payment already exists, keep its rate consistent with due_date/decision_date
        BEGIN
            SELECT rate_code INTO v_paid
              FROM payment
             WHERE loan_id = p_loan_id;

            v_months := FLOOR(MONTHS_BETWEEN(v_due, v_decision));
            BEGIN
                SELECT rate_code INTO v_expected
                  FROM rental_rate
                 WHERE v_months BETWEEN min_months AND max_months;
            EXCEPTION
                WHEN NO_DATA_FOUND THEN
                    RAISE_APPLICATION_ERROR(-20011,
                        'BR11: no rental rate covers a loan of ' || v_months || ' month(s).');
            END;

            IF v_paid <> v_expected THEN
                RAISE_APPLICATION_ERROR(-20010,
                    'BR11: loan ' || p_loan_id || ' runs ' || v_months
                    || ' month(s), so the rate is ' || v_expected || ', not ' || v_paid || '.');
            END IF;
        EXCEPTION
            WHEN NO_DATA_FOUND THEN
                NULL;   -- unpaid loan
        END;
    END IF;

    -- A loan is closed only when every instrument handed over is back
    IF v_status = 'Closed' THEN
        SELECT COUNT(*) INTO v_count
          FROM loan_item
         WHERE loan_id = p_loan_id
           AND borrow_date IS NOT NULL
           AND return_date IS NULL;
        IF v_count > 0 THEN
            RAISE_APPLICATION_ERROR(-20007,
                'Loan ' || p_loan_id || ' still has ' || v_count
                || ' instrument(s) out and cannot be closed.');
        END IF;
    END IF;
END check_loan_rules;
/


-- ---------------------------------------------------------------------
-- trg_loan_rules: status flow on LOAN + rule check after each statement
-- ---------------------------------------------------------------------
CREATE OR REPLACE TRIGGER trg_loan_rules
FOR INSERT OR UPDATE OR DELETE ON loan
COMPOUND TRIGGER

    TYPE t_ids IS TABLE OF BOOLEAN INDEX BY PLS_INTEGER;
    g_ids t_ids;

    BEFORE STATEMENT IS
    BEGIN
        IF DELETING THEN
            stso_trg_ctx.g_deleting_loan_ids.DELETE;
        END IF;
    END BEFORE STATEMENT;

    BEFORE EACH ROW IS
    BEGIN
        -- Only Pending requests can be withdrawn (deleted)
        IF DELETING AND :OLD.status <> 'Pending' THEN
            RAISE_APPLICATION_ERROR(-20008,
                'Loan ' || :OLD.loan_id || ' is ' || :OLD.status
                || ' and cannot be deleted. Only pending requests can be withdrawn.');
        END IF;

        IF DELETING THEN
            stso_trg_ctx.g_deleting_loan_ids(:OLD.loan_id) := TRUE;
        END IF;

        IF UPDATING AND stso_trg_ctx.g_deleting_loan_ids.EXISTS(:NEW.loan_id) THEN
            stso_trg_ctx.g_deleting_loan_ids.DELETE(:NEW.loan_id);
        END IF;

        IF INSERTING OR UPDATING THEN
            -- BR7 status flow: Pending -> Approved / Rejected, Approved -> Closed
            IF UPDATING AND :OLD.status <> :NEW.status THEN
                IF NOT (   (:OLD.status = 'Pending'  AND :NEW.status IN ('Approved', 'Rejected'))
                        OR (:OLD.status = 'Approved' AND :NEW.status = 'Closed')) THEN
                    RAISE_APPLICATION_ERROR(-20008,
                        'Loan ' || :OLD.loan_id || ' cannot change from '
                        || :OLD.status || ' to ' || :NEW.status || '.');
                END IF;
            END IF;

            -- The decision date defaults to today (Malaysia time, UTC+8) when a teacher decides
            IF :NEW.status <> 'Pending' AND :NEW.decision_date IS NULL THEN
                :NEW.decision_date := TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24);
            END IF;
        END IF;
    END BEFORE EACH ROW;

    AFTER EACH ROW IS
    BEGIN
        -- New rows are checked when their items are added (trg_loan_item_rules)
        IF UPDATING THEN
            g_ids(:NEW.loan_id) := TRUE;
        END IF;
    END AFTER EACH ROW;

    AFTER STATEMENT IS
        v_id PLS_INTEGER := g_ids.FIRST;
    BEGIN
        IF DELETING THEN
            stso_trg_ctx.g_deleting_loan_ids.DELETE;
        ELSE
            WHILE v_id IS NOT NULL LOOP
                check_loan_rules(v_id);
                v_id := g_ids.NEXT(v_id);
            END LOOP;
        END IF;
    END AFTER STATEMENT;

END trg_loan_rules;
/


-- ---------------------------------------------------------------------
-- trg_loan_item_rules: rule check whenever items are added, changed or removed
-- (request, hand-over, return, item deletion)
-- ---------------------------------------------------------------------
CREATE OR REPLACE TRIGGER trg_loan_item_rules
FOR INSERT OR UPDATE OR DELETE ON loan_item
COMPOUND TRIGGER

    TYPE t_ids IS TABLE OF BOOLEAN INDEX BY PLS_INTEGER;
    g_ids         t_ids;
    g_mutated_ids t_ids;

    AFTER EACH ROW IS
    BEGIN
        IF DELETING THEN
            IF NOT stso_trg_ctx.g_deleting_loan_ids.EXISTS(:OLD.loan_id) THEN
                g_ids(:OLD.loan_id) := TRUE;
                g_mutated_ids(:OLD.loan_id) := TRUE;
            END IF;
        ELSIF INSERTING THEN
            g_ids(:NEW.loan_id) := TRUE;
        ELSE
            g_ids(:NEW.loan_id) := TRUE;
            IF :OLD.loan_id <> :NEW.loan_id THEN
                g_ids(:OLD.loan_id) := TRUE;
                g_mutated_ids(:OLD.loan_id) := TRUE;
                g_mutated_ids(:NEW.loan_id) := TRUE;
            ELSIF :OLD.instrument_code <> :NEW.instrument_code
               OR NVL(:OLD.borrow_date, DATE '1900-01-01') <> NVL(:NEW.borrow_date, DATE '1900-01-01')
               OR NVL(:OLD.borrow_sign, CHR(0))           <> NVL(:NEW.borrow_sign, CHR(0))
               OR NVL(:OLD.return_date, DATE '1900-01-01') <> NVL(:NEW.return_date, DATE '1900-01-01')
               OR NVL(:OLD.return_sign, CHR(0))           <> NVL(:NEW.return_sign, CHR(0)) THEN
                g_mutated_ids(:NEW.loan_id) := TRUE;
            END IF;
        END IF;
    END AFTER EACH ROW;

    AFTER STATEMENT IS
        v_id     PLS_INTEGER;
        v_status loan.status%TYPE;
    BEGIN
        v_id := g_mutated_ids.FIRST;
        WHILE v_id IS NOT NULL LOOP
            BEGIN
                SELECT status INTO v_status FROM loan WHERE loan_id = v_id;
                IF v_status IN ('Closed', 'Rejected') THEN
                    RAISE_APPLICATION_ERROR(-20008,
                        'Loan ' || v_id || ' is ' || v_status
                        || ' and its items cannot be modified or removed.');
                END IF;
            EXCEPTION
                WHEN NO_DATA_FOUND THEN
                    NULL;
            END;
            v_id := g_mutated_ids.NEXT(v_id);
        END LOOP;

        v_id := g_ids.FIRST;
        WHILE v_id IS NOT NULL LOOP
            check_loan_rules(v_id);
            v_id := g_ids.NEXT(v_id);
        END LOOP;
    END AFTER STATEMENT;

END trg_loan_item_rules;
/


-- ---------------------------------------------------------------------
-- trg_payment_rules: BR11 "rent once, pay once"
--   * only approved (or since closed) loans can be paid for
--   * loan length = whole months from approval to due date
--   * if rate_code is left empty it is filled in; if given, it must match
-- ---------------------------------------------------------------------
CREATE OR REPLACE TRIGGER trg_payment_rules
BEFORE INSERT OR UPDATE OF loan_id, rate_code ON payment
FOR EACH ROW
DECLARE
    v_status  loan.status%TYPE;
    v_months  NUMBER;
    v_rate    rental_rate.rate_code%TYPE;
BEGIN
    BEGIN
        SELECT status, FLOOR(MONTHS_BETWEEN(due_date, decision_date))
          INTO v_status, v_months
          FROM loan
         WHERE loan_id = :NEW.loan_id;
    EXCEPTION
        WHEN NO_DATA_FOUND THEN
            RETURN;   -- the foreign key reports the missing loan
    END;

    IF v_status NOT IN ('Approved', 'Closed') THEN
        RAISE_APPLICATION_ERROR(-20009,
            'BR11: loan ' || :NEW.loan_id || ' is ' || v_status
            || '. Only approved loans are paid for.');
    END IF;

    BEGIN
        SELECT rate_code
          INTO v_rate
          FROM rental_rate
         WHERE v_months BETWEEN min_months AND max_months;
    EXCEPTION
        WHEN NO_DATA_FOUND THEN
            RAISE_APPLICATION_ERROR(-20011,
                'BR11: no rental rate covers a loan of ' || v_months || ' month(s).');
    END;

    IF :NEW.rate_code IS NULL THEN
        :NEW.rate_code := v_rate;
    ELSIF :NEW.rate_code <> v_rate THEN
        RAISE_APPLICATION_ERROR(-20010,
            'BR11: loan ' || :NEW.loan_id || ' runs ' || v_months
            || ' month(s), so the rate is ' || v_rate || ', not ' || :NEW.rate_code || '.');
    END IF;
END trg_payment_rules;
/
