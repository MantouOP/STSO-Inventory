-- =====================================================================
-- STSO Inventory & Loan Database
-- 09_rest_api.sql  (ORDS REST API for the public website)
--
-- Read-only GET endpoints that the STSO website (web/) calls.
-- Base URL on oracleapex.com:
--   https://oracleapex.com/ords/stso-inventory/api/<endpoint>
--
--   summary      one row of headline numbers
--   stock        v_stock_dashboard (R3)
--   instruments  every instrument with its state and current holder (R7)
--   loans        v_committee_loans, the committee-safe register (R7, R8)
--
-- Only names, classes and instrument data leave the database.
-- IC numbers, phone numbers and addresses are never selected here.
-- Run after 03_views.sql. Needs the schema to be REST-enabled
-- (on apex.oracle.com it already is). Safe to re-run.
-- =====================================================================

BEGIN
    ORDS.DEFINE_MODULE(
        p_module_name    => 'stso.api',
        p_base_path      => '/api/',
        p_items_per_page => 0,
        p_status         => 'PUBLISHED',
        p_comments       => 'Read-only API for the STSO website. No IC, phone or address.');

    -- Headline numbers for the top of the website
    ORDS.DEFINE_TEMPLATE(p_module_name => 'stso.api', p_pattern => 'summary');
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
         WHERE due_date < TRUNC(SYSDATE))                      AS overdue,
       (SELECT COUNT(*) FROM instrument
         WHERE condition_grade = 'Damaged')                    AS damaged,
       (SELECT COUNT(*) FROM member)                           AS members,
       (SELECT COUNT(*) FROM loan WHERE status = 'Pending')    AS pending_requests,
       (SELECT NVL(SUM(price_rm), 0) FROM instrument
         WHERE condition_grade <> 'Written Off')               AS asset_value_rm,
       (SELECT NVL(SUM(r.fee_rm), 0)
          FROM payment p
          JOIN rental_rate r ON r.rate_code = p.rate_code)     AS fees_collected_rm,
       TO_CHAR(SYSDATE, 'YYYY-MM-DD"T"HH24:MI:SS')             AS as_of
  FROM dual]');

    -- R3: stock per section
    ORDS.DEFINE_TEMPLATE(p_module_name => 'stso.api', p_pattern => 'stock');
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

    -- R7: every instrument, its state and who holds it now
    ORDS.DEFINE_TEMPLATE(p_module_name => 'stso.api', p_pattern => 'instruments');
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
       CASE
           WHEN o.instrument_code IS NOT NULL
                AND o.due_date < TRUNC(SYSDATE)   THEN 'Overdue'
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

    -- R7/R8: loan register without contact details
    ORDS.DEFINE_TEMPLATE(p_module_name => 'stso.api', p_pattern => 'loans');
    ORDS.DEFINE_HANDLER(
        p_module_name    => 'stso.api',
        p_pattern        => 'loans',
        p_method         => 'GET',
        p_source_type    => ORDS.source_type_collection_feed,
        p_items_per_page => 0,
        p_source         => q'[
SELECT loan_id, member_name, class_name, instrument_code, section_name, brand,
       status, request_date, borrow_date, due_date, return_date, item_state,
       CASE WHEN item_state = 'Overdue'
            THEN TRUNC(SYSDATE) - due_date END AS days_overdue
  FROM v_committee_loans
 ORDER BY request_date DESC, loan_id DESC, instrument_code]');

    COMMIT;
END;
/
