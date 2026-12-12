-- =====================================================================
-- STSO Inventory & Loan Database
-- 06_queries.sql  (SELECT: joins, aggregates, nested queries)
--
-- Reports and searches for the user requirements on our poster.
-- Search values (e.g. 'Cello-2', 'Violin', 'Lim Jia Hui') are examples:
-- change them to search for something else.
-- Overdue and "due soon" depend on today's date (Malaysia time, UTC+8).
--
--   Q1  R3      Stock dashboard per section
--   Q2  R2      Pending requests waiting for a decision
--   Q3  R7      Who is holding a given instrument?
--   Q4  R7      Which instruments in a section are available?
--   Q5  R7      A member's full loan history
--   Q6  R5, R7  Overdue loans and days overdue
--   Q7  R5      Long-term loans due in the next two months
--   Q8  R6      Rental fee due vs paid for every approved loan
--   Q9  R6      Rental income per month, with a grand total
--   Q10 R3      Asset value per section, with a grand total
--   Q11 R3      Sections borrowed more often than average
--   Q12 R2      Members already holding the maximum of 2 instruments
--   Q13 R3      Usable instruments that have never been borrowed
-- =====================================================================


-- Q1 (R3) Stock dashboard: No, Instrument, Code, Total per section
SELECT no, instrument, codes, total, available, on_loan, damaged
  FROM v_stock_dashboard
 ORDER BY no;


-- Q2 (R2) Pending requests, oldest first, with what the member already holds
SELECT l.loan_id,
       l.request_date,
       m.full_name,
       m.class_name,
       LISTAGG(li.instrument_code, ', ') WITHIN GROUP (ORDER BY li.instrument_code) AS requested,
       l.due_date,
       (SELECT COUNT(*)
          FROM loan_item o
          JOIN loan ol ON ol.loan_id = o.loan_id
         WHERE ol.member_id = l.member_id
           AND ol.status = 'Approved'
           AND o.return_date IS NULL)                         AS currently_holds
  FROM loan l
  JOIN member m     ON m.member_id = l.member_id
  JOIN loan_item li ON li.loan_id = l.loan_id
 WHERE l.status = 'Pending'
 GROUP BY l.loan_id, l.request_date, m.full_name, m.class_name, l.due_date, l.member_id
 ORDER BY l.request_date;


-- Q3 (R7) Who is holding Cello-2 right now?
SELECT li.instrument_code,
       s.section_name,
       i.brand,
       m.full_name,
       m.class_name,
       m.phone_no,
       li.borrow_date,
       l.due_date
  FROM loan_item li
  JOIN loan l       ON l.loan_id = li.loan_id
  JOIN member m     ON m.member_id = l.member_id
  JOIN instrument i ON i.instrument_code = li.instrument_code
  JOIN section s    ON s.section_id = i.section_id
 WHERE li.instrument_code = 'Cello-2'
   AND l.status = 'Approved'
   AND li.return_date IS NULL;


-- Q4 (R7) Which violins can be lent out now? (usable and not on an open loan)
SELECT i.instrument_code,
       i.brand,
       i.price_rm,
       i.condition_grade,
       i.remark
  FROM instrument i
  JOIN section s ON s.section_id = i.section_id
 WHERE s.section_name = 'Violin'
   AND i.condition_grade IN ('Good', 'Fair')
   AND NOT EXISTS (SELECT 1
                     FROM loan_item li
                     JOIN loan l ON l.loan_id = li.loan_id
                    WHERE li.instrument_code = i.instrument_code
                      AND l.status = 'Approved'
                      AND li.return_date IS NULL)
 ORDER BY LENGTH(i.instrument_code), i.instrument_code;


-- Q5 (R7) Full loan history of one member, with who decided and what was paid
SELECT l.loan_id,
       l.request_date,
       l.status,
       li.instrument_code,
       li.borrow_date,
       l.due_date,
       li.return_date,
       t.full_name  AS decided_by,
       r.fee_rm     AS fee_paid_rm,
       p.paid_date
  FROM member m
  JOIN loan l          ON l.member_id = m.member_id
  JOIN loan_item li    ON li.loan_id = l.loan_id
  LEFT JOIN teacher t  ON t.teacher_id = l.teacher_id
  LEFT JOIN payment p  ON p.loan_id = l.loan_id
  LEFT JOIN rental_rate r ON r.rate_code = p.rate_code
 WHERE m.full_name = 'Lim Jia Hui'
 ORDER BY l.request_date, li.instrument_code;


-- Q6 (R5, R7) Overdue loans: handed over, not returned, past the due date
SELECT m.full_name,
       m.class_name,
       m.phone_no,
       li.instrument_code,
       l.due_date,
       TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24) - l.due_date  AS days_overdue
  FROM loan l
  JOIN member m     ON m.member_id = l.member_id
  JOIN loan_item li ON li.loan_id = l.loan_id
 WHERE l.status = 'Approved'
   AND li.borrow_date IS NOT NULL
   AND li.return_date IS NULL
   AND l.due_date < TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24)
 ORDER BY days_overdue DESC;


-- Q7 (R5) Instruments due back by the end of next month, longest loans first
SELECT m.full_name,
       li.instrument_code,
       li.borrow_date,
       l.due_date,
       FLOOR(MONTHS_BETWEEN(l.due_date, l.decision_date)) AS loan_months,
       l.due_date - TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24) AS days_left
  FROM loan l
  JOIN member m     ON m.member_id = l.member_id
  JOIN loan_item li ON li.loan_id = l.loan_id
 WHERE l.status = 'Approved'
   AND li.return_date IS NULL
   AND l.due_date BETWEEN TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24)
                      AND LAST_DAY(ADD_MONTHS(TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24), 1))
 ORDER BY loan_months DESC, l.due_date;


-- Q8 (R6) Rental fee for every approved loan: band from the loan length
--         (non-equi join on RENTAL_RATE), paid or not
SELECT l.loan_id,
       m.full_name,
       l.status,
       FLOOR(MONTHS_BETWEEN(l.due_date, l.decision_date)) AS loan_months,
       r.rate_code,
       r.fee_rm,
       CASE WHEN p.payment_id IS NULL THEN 'UNPAID'
            ELSE 'Paid ' || TO_CHAR(p.paid_date, 'DD-MM-YYYY')
       END                                                 AS payment_status
  FROM loan l
  JOIN member m      ON m.member_id = l.member_id
  JOIN rental_rate r ON FLOOR(MONTHS_BETWEEN(l.due_date, l.decision_date))
                        BETWEEN r.min_months AND r.max_months
  LEFT JOIN payment p ON p.loan_id = l.loan_id
 WHERE l.status IN ('Approved', 'Closed')
 ORDER BY CASE WHEN p.payment_id IS NULL THEN 0 ELSE 1 END, l.loan_id;


-- Q9 (R6) Rental income per month and rate, with subtotals and a grand total
SELECT NVL(TO_CHAR(p.paid_date, 'YYYY-MM'), 'TOTAL') AS month,
       NVL(r.rate_code, 'ALL')                       AS rate,
       COUNT(*)                                      AS payments,
       SUM(r.fee_rm)                                 AS income_rm
  FROM payment p
  JOIN rental_rate r ON r.rate_code = p.rate_code
 GROUP BY ROLLUP (TO_CHAR(p.paid_date, 'YYYY-MM'), r.rate_code)
 ORDER BY TO_CHAR(p.paid_date, 'YYYY-MM') NULLS LAST, r.rate_code NULLS LAST;


-- Q10 (R3) Asset value per section (written-off instruments excluded)
SELECT NVL(s.section_name, 'ALL SECTIONS')  AS section_name,
       COUNT(*)                             AS instruments,
       SUM(i.price_rm)                      AS total_value_rm,
       ROUND(AVG(i.price_rm), 2)            AS avg_price_rm,
       MAX(i.price_rm)                      AS most_expensive_rm
  FROM instrument i
  JOIN section s ON s.section_id = i.section_id
 WHERE i.condition_grade <> 'Written Off'
 GROUP BY ROLLUP (s.section_name)
 ORDER BY GROUPING(s.section_name), total_value_rm DESC;


-- Q11 (R3) Sections whose instruments are borrowed more often than the
--          average section (nested query in HAVING)
SELECT s.section_name,
       COUNT(*) AS times_borrowed
  FROM loan_item li
  JOIN instrument i ON i.instrument_code = li.instrument_code
  JOIN section s    ON s.section_id = i.section_id
 WHERE li.borrow_date IS NOT NULL
 GROUP BY s.section_name
HAVING COUNT(*) > (SELECT AVG(cnt)
                     FROM (SELECT COUNT(li2.instrument_code) AS cnt
                             FROM section s2
                             LEFT JOIN instrument i2 ON i2.section_id = s2.section_id
                             LEFT JOIN loan_item li2 ON li2.instrument_code = i2.instrument_code
                                                    AND li2.borrow_date IS NOT NULL
                            GROUP BY s2.section_id))
 ORDER BY times_borrowed DESC;


-- Q12 (R2) Members already holding 2 instruments (new requests must wait)
SELECT m.full_name,
       m.class_name,
       COUNT(*)                                                         AS holding,
       LISTAGG(li.instrument_code, ', ') WITHIN GROUP (ORDER BY li.instrument_code) AS instruments
  FROM member m
  JOIN loan l       ON l.member_id = m.member_id
  JOIN loan_item li ON li.loan_id = l.loan_id
 WHERE l.status = 'Approved'
   AND li.return_date IS NULL
 GROUP BY m.member_id, m.full_name, m.class_name
HAVING COUNT(*) >= 2;


-- Q13 (R3) Usable instruments that have never been handed over
SELECT s.section_name,
       i.instrument_code,
       i.brand,
       i.price_rm
  FROM instrument i
  JOIN section s ON s.section_id = i.section_id
 WHERE i.condition_grade IN ('Good', 'Fair')
   AND NOT EXISTS (SELECT 1
                     FROM loan_item li
                    WHERE li.instrument_code = i.instrument_code
                      AND li.borrow_date IS NOT NULL)
 ORDER BY s.section_name, LENGTH(i.instrument_code), i.instrument_code;
