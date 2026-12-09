-- =====================================================================
-- STSO Inventory & Loan Database
-- 05_daily_operations.sql  (DML: INSERT, UPDATE, DELETE)
--
-- The everyday jobs a teacher does in the system, in the order they
-- happen. Run after 04_sample_data.sql. Each step names the business
-- rule (BR) or user requirement (R) it covers. Dates are fixed so the
-- results are the same every time the build is run.
-- =====================================================================


-- 1. A new member joins STSO and fills in the profile form (R10, BR4)
INSERT INTO member (ic_no, full_name, class_name, phone_no, address, attire_size, committee_post, section_id)
VALUES ('130402-08-0017', 'Hafiz bin Osman', '1 Dedikasi', '012-3000017', 'Taman Meru, Ipoh', 'M', NULL,
        (SELECT section_id FROM section WHERE section_name = 'Trumpet'));

-- 2. A member updates their profile: new phone number and attire size (R10)
UPDATE member
   SET phone_no    = '016-5000013',
       attire_size = 'M'
 WHERE member_id = 13;

-- 3. The new member requests a trumpet until the end of June 2027 (R9)
INSERT INTO loan (member_id, request_date, due_date)
VALUES ((SELECT member_id FROM member WHERE ic_no = '130402-08-0017'),
        DATE '2026-12-09', DATE '2027-06-30');

INSERT INTO loan_item (loan_id, instrument_code)
VALUES ((SELECT MAX(loan_id) FROM loan
          WHERE member_id = (SELECT member_id FROM member WHERE ic_no = '130402-08-0017')),
        'Trumpet-2');

-- 4. A teacher approves request 11 (R2, BR7). The triggers check BR6 and BR8.
UPDATE loan
   SET status        = 'Approved',
       teacher_id    = 1,
       decision_date = DATE '2026-12-09'
 WHERE loan_id = 11
   AND status  = 'Pending';

-- 5. The violin is handed over and the member signs for it (R4, BR10)
UPDATE loan_item
   SET borrow_date = DATE '2026-12-10',
       borrow_sign = 'Chan Hao Ran'
 WHERE loan_id = 11
   AND instrument_code = 'Violin-2';

-- 6. The rental fee is paid. The rate is left out, so the trigger picks
--    it from the loan length: 11 months -> LONG (RM 20) (R6, BR11)
INSERT INTO payment (loan_id, paid_date)
VALUES (11, DATE '2026-12-10');

-- 7. A teacher rejects request 14 and notes the reason (R2, BR7)
UPDATE loan
   SET status        = 'Rejected',
       teacher_id    = 2,
       decision_date = DATE '2026-12-09'
 WHERE loan_id = 14
   AND status  = 'Pending';

UPDATE loan_item
   SET remark = 'Rejected: Flute-2 is booked for the school concert'
 WHERE loan_id = 14;

-- 8. A member withdraws request 15 before it is decided.
--    ON DELETE CASCADE removes the instrument listed on it as well.
DELETE FROM loan
 WHERE loan_id = 15
   AND status  = 'Pending';

-- 9. The overdue cello on loan 6 comes back; the teacher signs it in (R4, BR10)
UPDATE loan_item
   SET return_date = DATE '2026-12-11',
       return_sign = 'Wong Kah Hoe',
       remark      = 'Returned 11 days late; endpin loose'
 WHERE loan_id = 6
   AND instrument_code = 'Cello-1';

-- 10. After checking it, the teacher downgrades the cello's condition (BR3)
UPDATE instrument
   SET condition_grade = 'Fair',
       remark          = 'Endpin loose, check before the next loan'
 WHERE instrument_code = 'Cello-1';

-- 11. Every instrument on loan 6 is back, so the loan is closed
UPDATE loan
   SET status = 'Closed'
 WHERE loan_id = 6;

-- 12. The repair shop says Violin-5 cannot be fixed, so it is written off (BR3)
UPDATE instrument
   SET condition_grade = 'Written Off',
       remark          = 'Bridge and top cracked, repair not worth the cost'
 WHERE instrument_code = 'Violin-5';

-- 13. A member who left STSO is removed, but only if they never borrowed
--     anything (loan history must be kept)
DELETE FROM member m
 WHERE m.member_id = 16
   AND NOT EXISTS (SELECT 1 FROM loan l WHERE l.member_id = m.member_id);

COMMIT;
