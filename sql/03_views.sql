-- =====================================================================
-- STSO Inventory & Loan Database
-- 03_views.sql  (DDL: CREATE VIEW)
--
-- Views give each user group the data it needs:
--   v_open_items         helper: every instrument currently held
--   v_stock_dashboard    R3  stock per section (No, Instrument, Code, Total)
--   v_loan_register      R4  teachers' full loan register
--   v_committee_members  R8  committee view of members, IC and phone masked
--   v_committee_loans    R8  committee view of loans and due dates
-- The committee views are WITH READ ONLY, so they cannot be used to
-- change data (BR5, R12). 08_roles_dba_only.sql grants them to a role.
-- =====================================================================


-- Every instrument that is on an Approved loan and not returned yet
CREATE OR REPLACE VIEW v_open_items AS
SELECT li.loan_id,
       li.instrument_code,
       l.member_id,
       li.borrow_date,
       l.due_date
  FROM loan_item li
  JOIN loan l ON l.loan_id = li.loan_id
 WHERE l.status = 'Approved'
   AND li.return_date IS NULL;


-- R3: stock dashboard. Written-off instruments are not counted as stock.
CREATE OR REPLACE VIEW v_stock_dashboard AS
SELECT ROW_NUMBER() OVER (ORDER BY s.section_name)            AS no,
       s.section_name                                         AS instrument,
       LISTAGG(i.instrument_code, ', ')
           WITHIN GROUP (ORDER BY LENGTH(i.instrument_code), i.instrument_code) AS codes,
       COUNT(i.instrument_code)                               AS total,
       COUNT(CASE WHEN i.condition_grade IN ('Good', 'Fair')
                   AND o.instrument_code IS NULL THEN 1 END)  AS available,
       COUNT(o.instrument_code)                               AS on_loan,
       COUNT(CASE WHEN i.condition_grade = 'Damaged'
                   AND o.instrument_code IS NULL THEN 1 END)  AS damaged
  FROM section s
  LEFT JOIN instrument i
         ON i.section_id = s.section_id
        AND i.condition_grade <> 'Written Off'
  LEFT JOIN v_open_items o
         ON o.instrument_code = i.instrument_code
 GROUP BY s.section_name
WITH READ ONLY;


-- R4: loan register for teachers (code, class, brand, dates, signatures, remark)
CREATE OR REPLACE VIEW v_loan_register AS
SELECT l.loan_id,
       m.full_name        AS member_name,
       m.class_name,
       li.instrument_code,
       s.section_name,
       i.brand,
       i.price_rm,
       l.status,
       l.request_date,
       t.full_name        AS decided_by,
       l.decision_date,
       li.borrow_date,
       li.borrow_sign,
       l.due_date,
       li.return_date,
       li.return_sign,
       li.remark,
       CASE
           WHEN l.status = 'Approved' AND li.borrow_date IS NOT NULL
                AND li.return_date IS NULL
                AND l.due_date < TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24) THEN 'Overdue'
           WHEN l.status = 'Approved' AND li.borrow_date IS NOT NULL
                AND li.return_date IS NULL THEN 'Out'
           WHEN l.status = 'Approved' AND li.borrow_date IS NULL
                AND li.return_date IS NULL THEN 'Approved'
           WHEN li.return_date IS NOT NULL THEN 'Returned'
           ELSE l.status
       END                AS item_state
  FROM loan l
  JOIN member m      ON m.member_id = l.member_id
  JOIN loan_item li  ON li.loan_id = l.loan_id
  JOIN instrument i  ON i.instrument_code = li.instrument_code
  JOIN section s     ON s.section_id = i.section_id
  LEFT JOIN teacher t ON t.teacher_id = l.teacher_id;


-- R8: committee view of members. Address is hidden; IC and phone are masked (PDPA).
CREATE OR REPLACE VIEW v_committee_members AS
SELECT m.member_id,
       m.full_name,
       m.class_name,
       s.section_name,
       m.committee_post,
       m.attire_size,
       '******-**-' || SUBSTR(m.ic_no, -4)                    AS ic_masked,
       SUBSTR(m.phone_no, 1, 3) || '-****' || SUBSTR(m.phone_no, -3) AS phone_masked
  FROM member m
  JOIN section s ON s.section_id = m.section_id
WITH READ ONLY;


-- R8: committee view of loans and due dates (no personal contact details)
CREATE OR REPLACE VIEW v_committee_loans AS
SELECT loan_id,
       member_name,
       class_name,
       instrument_code,
       section_name,
       brand,
       status,
       request_date,
       borrow_date,
       due_date,
       return_date,
       item_state
  FROM v_loan_register
WITH READ ONLY;
