-- =====================================================================
-- STSO Inventory & Loan Database
-- 09_rest_api.sql  (ORDS REST API for the public website)
--
-- Endpoints that the STSO website (web/) calls.
-- Base URL on oracleapex.com:
--   https://oracleapex.com/ords/stso-inventory/api/<endpoint>
--
--   GET  summary      one row of headline numbers
--   GET  stock        v_stock_dashboard (R3)
--   GET  instruments  every instrument with its state, current holder and remark (R7)
--   GET  loans        the loan register as on the paper slip: dates, signatures,
--                     brand and remark, without contact details (R4, R7, R8)
--   POST request      the borrowing form: a member asks for 1 or 2 instruments (R9)
--
-- Only names, classes and instrument data leave the database.
-- IC numbers, phone numbers and addresses are never selected here. The form
-- sends only the last 4 digits of the member's IC, to check who is asking.
-- The form can only create a Pending request; approving, handing over and
-- returning stay with the teachers (BR5, BR7).
-- Run after 03_views.sql. Needs the schema to be REST-enabled
-- (on oracleapex.com it already is). Safe to re-run.
-- =====================================================================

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
    BEGIN
        SELECT member_id INTO v_member
          FROM member
         WHERE UPPER(REGEXP_REPLACE(TRIM(full_name), '\s+', ' '))
             = UPPER(REGEXP_REPLACE(TRIM(p_name), '\s+', ' '))
           AND UPPER(REPLACE(class_name, ' ')) = UPPER(REPLACE(p_class, ' '))
           AND SUBSTR(REPLACE(ic_no, '-'), -4) = TRIM(p_ic4)
           FOR UPDATE;
    EXCEPTION
        WHEN NO_DATA_FOUND OR TOO_MANY_ROWS THEN
            o_error := 'No member matches that name, class and IC. Check the spelling, '
                    || 'or ask a teacher to add your member profile first.';
            RETURN;
    END;

    -- 2. what they ask for: 1 or 2 different instruments (BR6)
    v_code1 := TRIM(REGEXP_SUBSTR(p_codes, '[^,]+', 1, 1));
    v_code2 := TRIM(REGEXP_SUBSTR(p_codes, '[^,]+', 1, 2));
    v_extra := TRIM(REGEXP_SUBSTR(p_codes, '[^,]+', 1, 3));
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
        o_error := 'The database refused the request: '
                || REGEXP_REPLACE(REGEXP_SUBSTR(SQLERRM, '[^' || CHR(10) || ']+'),
                                  '^ORA-[0-9]+: (BR[0-9]+: )?');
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
BEGIN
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
    ensure_template('summary');
    ORDS.DEFINE_HANDLER(
        p_module_name    => 'stso.api',
        p_pattern        => 'summary',
        p_method         => 'GET',
        p_source_type    => ORDS.source_type_collection_feed,
        p_items_per_page => 0,
        p_source         => q'[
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
       (SELECT NVL(SUM(price_rm), 0) FROM instrument
         WHERE condition_grade <> 'Written Off')               AS asset_value_rm,
       (SELECT NVL(SUM(r.fee_rm), 0)
          FROM payment p
          JOIN rental_rate r ON r.rate_code = p.rate_code)     AS fees_collected_rm,
       TO_CHAR(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24,
               'YYYY-MM-DD"T"HH24:MI:SS"+08:00"')              AS as_of
  FROM dual]');

    -- R3: stock per section
    ensure_template('stock');
    ORDS.DEFINE_HANDLER(
        p_module_name    => 'stso.api',
        p_pattern        => 'stock',
        p_method         => 'GET',
        p_source_type    => ORDS.source_type_collection_feed,
        p_items_per_page => 0,
        p_source         => q'[
SELECT no, instrument AS section, codes, total, available, on_loan, damaged
  FROM v_stock_dashboard
 ORDER BY no]');

    -- R7: every instrument, its state, who holds it now and its remark
    ensure_template('instruments');
    ORDS.DEFINE_HANDLER(
        p_module_name    => 'stso.api',
        p_pattern        => 'instruments',
        p_method         => 'GET',
        p_source_type    => ORDS.source_type_collection_feed,
        p_items_per_page => 0,
        p_source         => q'[
SELECT i.instrument_code AS code,
       s.section_name    AS section,
       i.brand,
       i.condition_grade AS condition,
       i.price_rm,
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
       m.full_name       AS holder,
       m.class_name      AS holder_class,
       o.loan_id,
       o.borrow_date,
       o.due_date
  FROM instrument i
  JOIN section s          ON s.section_id = i.section_id
  LEFT JOIN v_open_items o ON o.instrument_code = i.instrument_code
  LEFT JOIN member m       ON m.member_id = o.member_id
 ORDER BY s.section_name, LENGTH(i.instrument_code), i.instrument_code]');

    -- R4/R7/R8: the loan register as on the paper slip, without contact details
    ensure_template('loans');
    ORDS.DEFINE_HANDLER(
        p_module_name    => 'stso.api',
        p_pattern        => 'loans',
        p_method         => 'GET',
        p_source_type    => ORDS.source_type_collection_feed,
        p_items_per_page => 0,
        p_source         => q'[
SELECT loan_id, member_name, class_name, instrument_code, section_name, brand,
       status, request_date, decided_by, decision_date,
       borrow_date, borrow_sign, due_date, return_date, return_sign, remark,
       item_state,
       CASE WHEN item_state = 'Overdue'
            THEN TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24) - due_date END AS days_overdue
  FROM v_loan_register
 ORDER BY request_date DESC, loan_id DESC, instrument_code]');

    -- R9: the borrowing form. Sent as an HTML form post, so browsers need no preflight.
    ensure_template('request');
    ORDS.DEFINE_HANDLER(
        p_module_name    => 'stso.api',
        p_pattern        => 'request',
        p_method         => 'POST',
        p_source_type    => ORDS.source_type_plsql,
        p_source         => q'[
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

    COMMIT;
END;
/
