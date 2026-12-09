-- =====================================================================
-- STSO Inventory & Loan Database
-- 04_sample_data.sql  (DML: INSERT; DDL: ALTER for the identity columns)
--
-- Sample data for every table. All people, IC numbers, phone numbers and
-- e-mails are made up. Dates are set around the 2026 school year so the
-- data covers every case the queries and tests need:
--   * closed loans (history), a rejected request
--   * loans still out, two of them overdue, one partly returned
--   * approved loans not paid yet
--   * pending requests, including two that break a rule if approved
--   * damaged and written-off instruments
-- IDs are given explicitly so other scripts can refer to them; the
-- identity counters are moved past them at the end.
-- =====================================================================


-- ---------------------------------------------------------------------
-- SECTION
-- ---------------------------------------------------------------------
INSERT INTO section (section_id, section_name) VALUES (1, 'Violin');
INSERT INTO section (section_id, section_name) VALUES (2, 'Viola');
INSERT INTO section (section_id, section_name) VALUES (3, 'Cello');
INSERT INTO section (section_id, section_name) VALUES (4, 'Double Bass');
INSERT INTO section (section_id, section_name) VALUES (5, 'Flute');
INSERT INTO section (section_id, section_name) VALUES (6, 'Clarinet');
INSERT INTO section (section_id, section_name) VALUES (7, 'Trumpet');
INSERT INTO section (section_id, section_name) VALUES (8, 'Percussion');


-- ---------------------------------------------------------------------
-- RENTAL_RATE (BR11): under 3 months RM 10, 3 months to 1 year RM 20
-- ---------------------------------------------------------------------
INSERT INTO rental_rate (rate_code, min_months, max_months, fee_rm) VALUES ('SHORT', 0, 2, 10);
INSERT INTO rental_rate (rate_code, min_months, max_months, fee_rm) VALUES ('LONG', 3, 12, 20);


-- ---------------------------------------------------------------------
-- TEACHER
-- ---------------------------------------------------------------------
INSERT INTO teacher (teacher_id, full_name, username, email, phone_no)
VALUES (1, 'Tan Mei Ling', 'tan_ml', 'tan.meiling@stso.example.com', '012-7000001');
INSERT INTO teacher (teacher_id, full_name, username, email, phone_no)
VALUES (2, 'Wong Kah Hoe', 'wong_kh', 'wong.kahhoe@stso.example.com', '012-7000002');
INSERT INTO teacher (teacher_id, full_name, username, email, phone_no)
VALUES (3, 'Nurul Aina binti Hassan', 'nurul_ah', 'nurul.aina@stso.example.com', '012-7000003');


-- ---------------------------------------------------------------------
-- INSTRUMENT (BR1-BR3): code, section, brand, serial, price, condition
-- ---------------------------------------------------------------------
INSERT INTO instrument VALUES ('Violin-1', 1, 'Yamaha',  'YV5-10231', 700,  'Good', NULL);
INSERT INTO instrument VALUES ('Violin-2', 1, 'Yamaha',  'YV5-10232', 700,  'Good', NULL);
INSERT INTO instrument VALUES ('Violin-3', 1, 'Yamaha',  'YV5-10577', 700,  'Fair', 'Small scratch on the back');
INSERT INTO instrument VALUES ('Violin-4', 1, 'Stentor', 'ST2-88412', 650,  'Good', NULL);
INSERT INTO instrument VALUES ('Violin-5', 1, 'Stentor', 'ST2-88413', 650,  'Damaged', 'Cracked bridge, waiting for repair');
INSERT INTO instrument VALUES ('Violin-6', 1, 'Eastman', 'EV305-2291', 1200, 'Good', NULL);
INSERT INTO instrument VALUES ('Violin-7', 1, 'Eastman', 'EV305-2292', 1200, 'Good', NULL);
INSERT INTO instrument VALUES ('Violin-8', 1, 'Yamaha',  'YV5-09118', 700,  'Written Off', 'Neck broken in 2025');

INSERT INTO instrument VALUES ('Viola-1', 2, 'Yamaha',  'YVA-5512',  900,  'Good', NULL);
INSERT INTO instrument VALUES ('Viola-2', 2, 'Yamaha',  'YVA-5513',  900,  'Good', NULL);
INSERT INTO instrument VALUES ('Viola-3', 2, 'Stentor', 'STV-4410',  850,  'Fair', 'Pegs slip in humid weather');
INSERT INTO instrument VALUES ('Viola-4', 2, 'Eastman', 'EVA305-118', 1500, 'Good', 'Reserved for concerts');

INSERT INTO instrument VALUES ('Cello-1', 3, 'Yamaha',  'VC5S-2201', 3500, 'Good', NULL);
INSERT INTO instrument VALUES ('Cello-2', 3, 'Yamaha',  'VC5S-2202', 3500, 'Good', NULL);
INSERT INTO instrument VALUES ('Cello-3', 3, 'Stentor', 'STC-7781',  3200, 'Fair', NULL);
INSERT INTO instrument VALUES ('Cello-4', 3, 'Eastman', 'EVC80-1133', 4800, 'Good', NULL);

INSERT INTO instrument VALUES ('DoubleBass-1', 4, 'Yamaha',  'YDB-1001', 8500, 'Good', NULL);
INSERT INTO instrument VALUES ('DoubleBass-2', 4, 'Stentor', 'STDB-221', 7800, 'Good', NULL);

INSERT INTO instrument VALUES ('Flute-1', 5, 'Yamaha', 'YFL222-6610', 2200, 'Good', NULL);
INSERT INTO instrument VALUES ('Flute-2', 5, 'Yamaha', 'YFL222-6611', 2200, 'Good', NULL);
INSERT INTO instrument VALUES ('Flute-3', 5, 'Pearl',  'PF500-3302',  1800, 'Fair', 'Sticky G key');

INSERT INTO instrument VALUES ('Clarinet-1', 6, 'Buffet', 'BC-E11-7720', 3000, 'Good', NULL);
INSERT INTO instrument VALUES ('Clarinet-2', 6, 'Yamaha', 'YCL255-4410', 2600, 'Good', NULL);
INSERT INTO instrument VALUES ('Clarinet-3', 6, 'Yamaha', 'YCL255-4411', 2600, 'Damaged', 'Cracked barrel');

INSERT INTO instrument VALUES ('Trumpet-1', 7, 'Yamaha', 'YTR2330-901', 2400, 'Good', NULL);
INSERT INTO instrument VALUES ('Trumpet-2', 7, 'Yamaha', 'YTR2330-902', 2400, 'Good', NULL);
INSERT INTO instrument VALUES ('Trumpet-3', 7, 'Bach',   'TR300-5521',  3100, 'Good', NULL);

INSERT INTO instrument VALUES ('Percussion-1', 8, 'Majestic', 'MJ-TP29-01', 18000, 'Good', 'Timpani 29 inch');
INSERT INTO instrument VALUES ('Percussion-2', 8, 'Pearl',    'PL-SD14-07', 1500,  'Good', 'Snare drum 14 inch');
INSERT INTO instrument VALUES ('Percussion-3', 8, 'Yamaha',   'YG-250-033', 2800,  'Good', 'Glockenspiel');


-- ---------------------------------------------------------------------
-- MEMBER (BR4): one profile each. Form 1 = born 2013 ... Form 5 = born 2009
-- ---------------------------------------------------------------------
INSERT INTO member VALUES (1,  '090314-08-0001', 'Lim Jia Hui',               '5 Bestari',   '012-3000001', 'Taman Canning, Ipoh',      'S',  'President',          1);
INSERT INTO member VALUES (2,  '090722-08-0002', 'Ong Wei Xiang',             '5 Cemerlang', '012-3000002', 'Bercham, Ipoh',            'L',  'Room Master',        3);
INSERT INTO member VALUES (3,  '100105-08-0003', 'Chong Yee Ling',            '4 Bestari',   '012-3000003', 'Taman Ipoh Jaya, Ipoh',    'M',  'Instrument Manager', 1);
INSERT INTO member VALUES (4,  '100918-08-0004', 'Muhammad Haziq bin Rahman', '4 Dedikasi',  '012-3000004', 'Menglembu, Ipoh',          'L',  NULL,                 7);
INSERT INTO member VALUES (5,  '110411-08-0005', 'Tan Zi Xuan',               '3 Amanah',    '012-3000005', 'Pasir Pinji, Ipoh',        'S',  NULL,                 1);
INSERT INTO member VALUES (6,  '110630-08-0006', 'Lee Kai Wen',               '3 Bestari',   '012-3000006', 'Taman Cempaka, Ipoh',      'M',  NULL,                 2);
INSERT INTO member VALUES (7,  '120215-08-0007', 'Ng Shu Qi',                 '2 Cemerlang', '012-3000007', 'Gunung Rapat, Ipoh',       'XS', NULL,                 5);
INSERT INTO member VALUES (8,  '100827-08-0008', 'Priya a/p Raj Kumar',       '4 Amanah',    '012-3000008', 'Silibin, Ipoh',            'M',  NULL,                 6);
INSERT INTO member VALUES (9,  '091203-08-0009', 'Yap Jun Hao',               '5 Dedikasi',  '012-3000009', 'Falim, Ipoh',              'XL', NULL,                 4);
INSERT INTO member VALUES (10, '120509-08-0010', 'Goh Xin Yi',                '2 Bestari',   '012-3000010', 'Taman Canning, Ipoh',      'S',  NULL,                 3);
INSERT INTO member VALUES (11, '130120-08-0011', 'Teoh Zhen Yu',              '1 Cemerlang', '012-3000011', 'Jelapang, Ipoh',           'M',  NULL,                 8);
INSERT INTO member VALUES (12, '110916-08-0012', 'Siti Aisyah binti Kamal',   '3 Dedikasi',  '012-3000012', 'Tasek, Ipoh',              'S',  NULL,                 5);
INSERT INTO member VALUES (13, '130808-08-0013', 'Chan Hao Ran',              '1 Bestari',   '012-3000013', 'Taman Rishah, Ipoh',       'S',  NULL,                 1);
INSERT INTO member VALUES (14, '120301-08-0014', 'Low Pei Shan',              '2 Amanah',    '012-3000014', 'Buntong, Ipoh',            'XS', NULL,                 2);
INSERT INTO member VALUES (15, '100212-08-0015', 'Kok Wei Lun',               '4 Cemerlang', '012-3000015', 'Chemor, Perak',            'XL', NULL,                 8);
INSERT INTO member VALUES (16, '131125-08-0016', 'Foo Hui Min',               '1 Amanah',    '012-3000016', 'Taman Pertama, Ipoh',      'XS', NULL,                 1);


-- ---------------------------------------------------------------------
-- LOAN + LOAN_ITEM + PAYMENT
-- (loan_id, member_id, teacher_id, request_date, status, decision_date, due_date)
-- ---------------------------------------------------------------------

-- Loan 1: closed, 5-month loan, paid RM 20
INSERT INTO loan VALUES (1, 1, 1, DATE '2026-01-05', 'Closed', DATE '2026-01-07', DATE '2026-06-30');
INSERT INTO loan_item VALUES (1, 'Violin-6', DATE '2026-01-08', 'Lim Jia Hui', DATE '2026-06-26', 'Tan Mei Ling', NULL);

-- Loan 2: closed, 1-month loan, paid RM 10
INSERT INTO loan VALUES (2, 5, 2, DATE '2026-02-02', 'Closed', DATE '2026-02-03', DATE '2026-03-31');
INSERT INTO loan_item VALUES (2, 'Violin-1', DATE '2026-02-04', 'Tan Zi Xuan', DATE '2026-03-30', 'Wong Kah Hoe', NULL);

-- Loan 3: closed early (returned before the due date)
INSERT INTO loan VALUES (3, 9, 1, DATE '2026-01-10', 'Closed', DATE '2026-01-12', DATE '2026-12-31');
INSERT INTO loan_item VALUES (3, 'DoubleBass-1', DATE '2026-01-13', 'Yap Jun Hao', DATE '2026-10-30', 'Tan Mei Ling', 'Returned early before SPM');

-- Loan 4: rejected request, never handed over
INSERT INTO loan VALUES (4, 6, 3, DATE '2026-03-02', 'Rejected', DATE '2026-03-04', DATE '2026-08-31');
INSERT INTO loan_item VALUES (4, 'Viola-4', NULL, NULL, NULL, NULL, 'Rejected: kept for concerts');

-- Loan 5: still out until June 2027. Lim Jia Hui now holds 2 instruments (the limit).
INSERT INTO loan VALUES (5, 1, 1, DATE '2026-07-01', 'Approved', DATE '2026-07-02', DATE '2027-06-30');
INSERT INTO loan_item VALUES (5, 'Violin-7', DATE '2026-07-03', 'Lim Jia Hui', NULL, NULL, NULL);
INSERT INTO loan_item VALUES (5, 'Viola-1',  DATE '2026-07-03', 'Lim Jia Hui', NULL, NULL, 'For viola section practice');

-- Loan 6: OVERDUE since 30 Nov 2026
INSERT INTO loan VALUES (6, 2, 2, DATE '2026-08-03', 'Approved', DATE '2026-08-04', DATE '2026-11-30');
INSERT INTO loan_item VALUES (6, 'Cello-1', DATE '2026-08-05', 'Ong Wei Xiang', NULL, NULL, NULL);

-- Loan 7: OVERDUE since 31 Oct 2026, not paid yet
INSERT INTO loan VALUES (7, 4, 3, DATE '2026-09-01', 'Approved', DATE '2026-09-02', DATE '2026-10-31');
INSERT INTO loan_item VALUES (7, 'Trumpet-1', DATE '2026-09-03', 'Muhammad Haziq bin Rahman', NULL, NULL, NULL);

-- Loan 8: two cellos, one already returned
INSERT INTO loan VALUES (8, 10, 1, DATE '2026-10-05', 'Approved', DATE '2026-10-06', DATE '2027-03-31');
INSERT INTO loan_item VALUES (8, 'Cello-2', DATE '2026-10-07', 'Goh Xin Yi', NULL, NULL, NULL);
INSERT INTO loan_item VALUES (8, 'Cello-3', DATE '2026-10-07', 'Goh Xin Yi', DATE '2026-11-20', 'Tan Mei Ling', 'Returned early, only needs one cello');

-- Loan 9: due at the end of this month
INSERT INTO loan VALUES (9, 7, 2, DATE '2026-11-02', 'Approved', DATE '2026-11-03', DATE '2026-12-31');
INSERT INTO loan_item VALUES (9, 'Flute-1', DATE '2026-11-04', 'Ng Shu Qi', NULL, NULL, NULL);

-- Loan 10: short loan, not paid yet
INSERT INTO loan VALUES (10, 11, 3, DATE '2026-11-16', 'Approved', DATE '2026-11-17', DATE '2027-01-31');
INSERT INTO loan_item VALUES (10, 'Percussion-2', DATE '2026-11-18', 'Teoh Zhen Yu', NULL, NULL, NULL);

-- Loans 11-15: pending requests (no teacher, no decision yet)
-- 11: a normal request, approved in 05_daily_operations.sql
INSERT INTO loan VALUES (11, 13, NULL, DATE '2026-12-01', 'Pending', NULL, DATE '2027-11-30');
INSERT INTO loan_item VALUES (11, 'Violin-2', NULL, NULL, NULL, NULL, NULL);

-- 12: Lim Jia Hui already holds 2, so approving this breaks BR6 (see 07_tests.sql)
INSERT INTO loan VALUES (12, 1, NULL, DATE '2026-12-03', 'Pending', NULL, DATE '2027-05-31');
INSERT INTO loan_item VALUES (12, 'Violin-4', NULL, NULL, NULL, NULL, NULL);

-- 13: Viola-1 is still out on loan 5, so approving this breaks BR8 (see 07_tests.sql)
INSERT INTO loan VALUES (13, 14, NULL, DATE '2026-12-04', 'Pending', NULL, DATE '2027-06-30');
INSERT INTO loan_item VALUES (13, 'Viola-1', NULL, NULL, NULL, NULL, NULL);

-- 14: rejected in 05_daily_operations.sql
INSERT INTO loan VALUES (14, 12, NULL, DATE '2026-12-07', 'Pending', NULL, DATE '2027-02-28');
INSERT INTO loan_item VALUES (14, 'Flute-2', NULL, NULL, NULL, NULL, NULL);

-- 15: withdrawn (deleted) in 05_daily_operations.sql
INSERT INTO loan VALUES (15, 15, NULL, DATE '2026-12-08', 'Pending', NULL, DATE '2027-03-31');
INSERT INTO loan_item VALUES (15, 'Percussion-3', NULL, NULL, NULL, NULL, NULL);


-- PAYMENT (BR11): the trigger checks each rate against the loan length.
-- Loans 7 and 10 are left unpaid on purpose.
INSERT INTO payment (payment_id, loan_id, rate_code, paid_date) VALUES (1, 1, 'LONG',  DATE '2026-01-08');
INSERT INTO payment (payment_id, loan_id, rate_code, paid_date) VALUES (2, 2, 'SHORT', DATE '2026-02-04');
INSERT INTO payment (payment_id, loan_id, rate_code, paid_date) VALUES (3, 3, 'LONG',  DATE '2026-01-13');
INSERT INTO payment (payment_id, loan_id, rate_code, paid_date) VALUES (4, 5, 'LONG',  DATE '2026-07-03');
INSERT INTO payment (payment_id, loan_id, rate_code, paid_date) VALUES (5, 6, 'LONG',  DATE '2026-08-05');
INSERT INTO payment (payment_id, loan_id, rate_code, paid_date) VALUES (6, 8, 'LONG',  DATE '2026-10-07');
INSERT INTO payment (payment_id, loan_id, rate_code, paid_date) VALUES (7, 9, 'SHORT', DATE '2026-11-04');

COMMIT;


-- ---------------------------------------------------------------------
-- ALTER: move each identity counter past the IDs used above, so new rows
-- (e.g. a new member in 05_daily_operations.sql) get the next free ID.
-- ---------------------------------------------------------------------
ALTER TABLE section MODIFY section_id GENERATED BY DEFAULT ON NULL AS IDENTITY (START WITH LIMIT VALUE);
ALTER TABLE teacher MODIFY teacher_id GENERATED BY DEFAULT ON NULL AS IDENTITY (START WITH LIMIT VALUE);
ALTER TABLE member  MODIFY member_id  GENERATED BY DEFAULT ON NULL AS IDENTITY (START WITH LIMIT VALUE);
ALTER TABLE loan    MODIFY loan_id    GENERATED BY DEFAULT ON NULL AS IDENTITY (START WITH LIMIT VALUE);
ALTER TABLE payment MODIFY payment_id GENERATED BY DEFAULT ON NULL AS IDENTITY (START WITH LIMIT VALUE);
