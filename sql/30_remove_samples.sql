-- =====================================================================
-- STSO Inventory & Loan Database
-- 30_remove_samples.sql  (the made-up people and instruments, out of the database)
--
-- 04_sample_data.sql, 05_daily_operations.sql and 11_prod_seed_data.sql filled the tables
-- for the course: 161 students, 5 teachers and 193 instruments that do not exist, with
-- their loans. This script takes them out, before the school's own lists come in
-- (Add a list in the teachers' app, docs/REAL_LISTS.md).
--
-- AS IT IS, IT CHANGES NOTHING: it lists what it would take out, and what stays and why.
-- Read that list. Then set the first switch below to TRUE and run the script again.
-- The second switch is for the instruments: only for a school that has its own list of them.
--
--   * A student goes when the IC number and the name are both still those of the sample
--     data, with everything that belongs to that student: loans, payments, receipts,
--     signed slips, login and emails. When one of the two was changed, the row may be a
--     real student by now. It stays, and the list says so. To keep a made-up student,
--     change the name in the app first.
--   * A teacher goes when the name, the username and the email are still those of the
--     sample data and nothing refers to them any more, as soon as somebody else is on
--     the list of teachers.
--   * An instrument goes when every column is as it was inserted and nothing that stays
--     refers to it: a loan, a signed slip, a club, a damage report, who paid for it.
--   * Sections, rental rates and the activity log stay.
--
-- Everything or nothing. Do it when nobody uses the app and the website: for a moment the
-- rule that keeps decided loans (trg_loan_rules in 02_triggers.sql) is switched off. The
-- script switches it on again, also after an error, and says so in its last line. If it
-- was cut off before that line, run it once more: it starts with switching the rule on.
-- 25_security_check.sql looks at it too.
--
-- Make a copy of the data first (README.md, "Putting the new version live", step 1).
-- Run in SQL Workshop > SQL Scripts. Safe to re-run. No ORDS calls. The output has names
-- of teachers in it, so do not put it on GitHub or Discord.
--
-- Errors: -20910 and -20911.
-- =====================================================================
SET SERVEROUTPUT ON SIZE UNLIMITED

DECLARE
    c_remove       CONSTANT BOOLEAN := FALSE;   -- TRUE: take out what the list shows
    c_instruments  CONSTANT BOOLEAN := FALSE;   -- TRUE: the made-up instruments too

    c_last_day  CONSTANT DATE := DATE '2026-12-12';   -- the newest loan of the sample data

    -- IC number and name
    v_people  sys.odcivarchar2list := sys.odcivarchar2list(
        '090314-08-0001 Lim Jia Hui', '090722-08-0002 Ong Wei Xiang', '100105-08-0003 Chong Yee Ling', '100918-08-0004 Muhammad Haziq bin Rahman',
        '110411-08-0005 Tan Zi Xuan', '110630-08-0006 Lee Kai Wen', '120215-08-0007 Ng Shu Qi', '100827-08-0008 Priya a/p Raj Kumar',
        '091203-08-0009 Yap Jun Hao', '120509-08-0010 Goh Xin Yi', '130120-08-0011 Teoh Zhen Yu', '110916-08-0012 Siti Aisyah binti Kamal',
        '130808-08-0013 Chan Hao Ran', '120301-08-0014 Low Pei Shan', '100212-08-0015 Kok Wei Lun', '131125-08-0016 Foo Hui Min',
        '130402-08-0017 Hafiz bin Osman', '130101-08-1000 Ahmad Danish bin Faizal', '130204-08-1017 Amirul Hakim bin Roslan',
        '130307-08-1034 Siti Nurhaliza binti Yusof', '120410-08-1051 Nurul Izzah binti Azmi', '120513-08-1068 Harish a/l Subramaniam',
        '120616-08-1085 Kavitha a/p Ganesan', '110719-08-1102 Pravin a/l Rajan', '110822-08-1119 Dinesh a/l Maniam',
        '110925-08-1136 Aisyah Humaira binti Zaki', '101028-08-1153 Farhan bin Ismail', '101103-08-1170 Khoo Wei Ming', '101206-08-1187 Chin Kai Wen',
        '090109-08-1204 Teoh Yi Xuan', '090212-08-1221 Tan Kai Lun', '090315-08-1238 Wong Xin Ru', '130418-08-1255 Chan Ming Jie',
        '130521-08-1272 Goh Hui En', '130624-08-1289 Ooi Jia Ying', '120727-08-1306 Ho Pei Shan', '120802-08-1323 Yong Zi Kang',
        '120905-08-1340 Lim Wen Xuan', '111008-08-1357 Ng Jun Kit', '111111-08-1374 Cheah Si Qi', '111214-08-1391 Yeoh Jun Wei',
        '100117-08-1408 Lau Zhi Xuan', '100220-08-1425 Koh Hao Ran', '100323-08-1442 Phang Wan Ting', '090426-08-1459 Lee Shi Min',
        '090501-08-1476 Chong Shu Ting', '090604-08-1493 Loh Cheng Hao', '130707-08-1510 Khoo Jia Yi', '130810-08-1527 Chin Yi Heng',
        '130913-08-1544 Teoh Yu Xuan', '121016-08-1561 Tan Tze Yang', '121119-08-1578 Wong Wei Ming', '121222-08-1595 Chan Kai Wen',
        '110125-08-1612 Goh Yi Xuan', '110228-08-1629 Ooi Kai Lun', '110303-08-1646 Ho Xin Ru', '100406-08-1663 Yong Ming Jie', '100509-08-1680 Lim Hui En',
        '100612-08-1697 Ng Jia Ying', '090715-08-1714 Cheah Pei Shan', '090818-08-1731 Yeoh Zi Kang', '090921-08-1748 Lau Wen Xuan',
        '131024-08-1765 Koh Jun Kit', '131127-08-1782 Phang Si Qi', '131202-08-1799 Lee Jun Wei', '120105-08-1816 Chong Zhi Xuan',
        '120208-08-1833 Loh Hao Ran', '120311-08-1850 Khoo Wan Ting', '110414-08-1867 Chin Shi Min', '110517-08-1884 Teoh Shu Ting',
        '110620-08-1901 Tan Cheng Hao', '100723-08-1918 Wong Jia Yi', '100826-08-1935 Chan Yi Heng', '100901-08-1952 Goh Yu Xuan',
        '091004-08-1969 Ooi Tze Yang', '091107-08-1986 Ho Wei Ming', '091210-08-2003 Yong Kai Wen', '130113-08-2020 Lim Yi Xuan', '130216-08-2037 Ng Kai Lun',
        '130319-08-2054 Cheah Xin Ru', '120422-08-2071 Yeoh Ming Jie', '120525-08-2088 Lau Hui En', '120628-08-2105 Koh Jia Ying',
        '110703-08-2122 Phang Pei Shan', '110806-08-2139 Lee Zi Kang', '110909-08-2156 Chong Wen Xuan', '101012-08-2173 Loh Jun Kit',
        '101115-08-2190 Khoo Si Qi', '101218-08-2207 Chin Jun Wei', '090121-08-2224 Teoh Zhi Xuan', '090224-08-2241 Tan Hao Ran',
        '090327-08-2258 Wong Wan Ting', '130402-08-2275 Chan Shi Min', '130505-08-2292 Goh Shu Ting', '130608-08-2309 Ooi Cheng Hao',
        '120711-08-2326 Ho Jia Yi', '120814-08-2343 Yong Yi Heng', '120917-08-2360 Lim Yu Xuan', '111020-08-2377 Ng Tze Yang',
        '111123-08-2394 Cheah Wei Ming', '111226-08-2411 Yeoh Kai Wen', '100101-08-2428 Lau Yi Xuan', '100204-08-2445 Koh Kai Lun',
        '100307-08-2462 Phang Xin Ru', '090410-08-2479 Lee Ming Jie', '090513-08-2496 Chong Hui En', '090616-08-2513 Loh Jia Ying',
        '130719-08-2530 Khoo Pei Shan', '130822-08-2547 Chin Zi Kang', '130925-08-2564 Teoh Wen Xuan', '121028-08-2581 Tan Jun Kit',
        '121103-08-2598 Wong Si Qi', '121206-08-2615 Chan Jun Wei', '110109-08-2632 Goh Zhi Xuan', '110212-08-2649 Ooi Hao Ran', '110315-08-2666 Ho Wan Ting',
        '100418-08-2683 Yong Shi Min', '100521-08-2700 Lim Shu Ting', '100624-08-2717 Ng Cheng Hao', '090727-08-2734 Cheah Jia Yi',
        '090802-08-2751 Yeoh Yi Heng', '090905-08-2768 Lau Yu Xuan', '131008-08-2785 Koh Tze Yang', '131111-08-2802 Phang Wei Ming',
        '131214-08-2819 Lee Kai Wen', '120117-08-2836 Chong Yi Xuan', '120220-08-2853 Loh Kai Lun', '120323-08-2870 Khoo Xin Ru',
        '110426-08-2887 Chin Ming Jie', '110501-08-2904 Teoh Hui En', '110604-08-2921 Tan Jia Ying', '100707-08-2938 Wong Pei Shan',
        '100810-08-2955 Chan Zi Kang', '100913-08-2972 Goh Wen Xuan', '091016-08-2989 Ooi Jun Kit', '091119-08-3006 Ho Si Qi', '091222-08-3023 Yong Jun Wei',
        '130125-08-3040 Lim Zhi Xuan', '130228-08-3057 Ng Hao Ran', '130303-08-3074 Cheah Wan Ting', '120406-08-3091 Yeoh Shi Min',
        '120509-08-3108 Lau Shu Ting', '120612-08-3125 Koh Cheng Hao', '110715-08-3142 Phang Jia Yi', '110818-08-3159 Lee Yi Heng',
        '110921-08-3176 Chong Yu Xuan', '101024-08-3193 Loh Tze Yang', '101127-08-3210 Khoo Wei Ming', '101202-08-3227 Chin Kai Wen',
        '090105-08-3244 Teoh Yi Xuan', '090208-08-3261 Tan Kai Lun', '090311-08-3278 Wong Xin Ru', '130414-08-3295 Chan Ming Jie',
        '130517-08-3312 Goh Hui En', '130620-08-3329 Ooi Jia Ying', '120723-08-3346 Ho Pei Shan', '120826-08-3363 Yong Zi Kang',
        '120901-08-3380 Lim Wen Xuan', '111004-08-3397 Ng Jun Kit', '111107-08-3414 Cheah Si Qi', '111210-08-3431 Yeoh Jun Wei');

    -- username, name and email
    v_staff   sys.odcivarchar2list := sys.odcivarchar2list(
        'tan_ml|Tan Mei Ling|tan.meiling@stso.example.com', 'wong_kh|Wong Kah Hoe|wong.kahhoe@stso.example.com',
        'nurul_ah|Nurul Aina binti Hassan|nurul.aina@stso.example.com', 'chong.sl|Chong Siew Lan|chong.sl@smjksamtet.edu.my',
        'nurul.aina|Nurul Aina binti Azman|nurul.aina@smjksamtet.edu.my');

    -- code, section, brand, serial number, price, condition and remark. Cello-1 and Violin-5
    -- are here twice: 05 changed them.
    v_things  sys.odcivarchar2list := sys.odcivarchar2list(
        'Violin-1|1|Yamaha|YV5-10231|700|Good|', 'Violin-2|1|Yamaha|YV5-10232|700|Good|', 'Violin-3|1|Yamaha|YV5-10577|700|Fair|Small scratch on the back',
        'Violin-4|1|Stentor|ST2-88412|650|Good|', 'Violin-5|1|Stentor|ST2-88413|650|Damaged|Cracked bridge, waiting for repair',
        'Violin-6|1|Eastman|EV305-2291|1200|Good|', 'Violin-7|1|Eastman|EV305-2292|1200|Good|',
        'Violin-8|1|Yamaha|YV5-09118|700|Written Off|Neck broken in 2025', 'Viola-1|2|Yamaha|YVA-5512|900|Good|', 'Viola-2|2|Yamaha|YVA-5513|900|Good|',
        'Viola-3|2|Stentor|STV-4410|850|Fair|Pegs slip in humid weather', 'Viola-4|2|Eastman|EVA305-118|1500|Good|Reserved for concerts',
        'Cello-1|3|Yamaha|VC5S-2201|3500|Good|', 'Cello-2|3|Yamaha|VC5S-2202|3500|Good|', 'Cello-3|3|Stentor|STC-7781|3200|Fair|',
        'Cello-4|3|Eastman|EVC80-1133|4800|Good|', 'DoubleBass-1|4|Yamaha|YDB-1001|8500|Good|', 'DoubleBass-2|4|Stentor|STDB-221|7800|Good|',
        'Flute-1|5|Yamaha|YFL222-6610|2200|Good|', 'Flute-2|5|Yamaha|YFL222-6611|2200|Good|', 'Flute-3|5|Pearl|PF500-3302|1800|Fair|Sticky G key',
        'Clarinet-1|6|Buffet|BC-E11-7720|3000|Good|', 'Clarinet-2|6|Yamaha|YCL255-4410|2600|Good|',
        'Clarinet-3|6|Yamaha|YCL255-4411|2600|Damaged|Cracked barrel', 'Trumpet-1|7|Yamaha|YTR2330-901|2400|Good|',
        'Trumpet-2|7|Yamaha|YTR2330-902|2400|Good|', 'Trumpet-3|7|Bach|TR300-5521|3100|Good|',
        'Percussion-1|8|Majestic|MJ-TP29-01|18000|Good|Timpani 29 inch', 'Percussion-2|8|Pearl|PL-SD14-07|1500|Good|Snare drum 14 inch',
        'Percussion-3|8|Yamaha|YG-250-033|2800|Good|Glockenspiel', 'Violin-9|1|Yamaha V5|STSO-V-009|700|Good|', 'Violin-10|1|Suzuki 220|STSO-V-010|700|Good|',
        'Violin-11|1|Cremona SV-175|STSO-V-011|700|Good|', 'Violin-12|1|Hofner AS-060|STSO-V-012|700|Good|', 'Violin-13|1|Yamaha V5|STSO-V-013|700|Good|',
        'Violin-14|1|Suzuki 220|STSO-V-014|700|Good|', 'Violin-15|1|Cremona SV-175|STSO-V-015|700|Fair|', 'Violin-16|1|Hofner AS-060|STSO-V-016|700|Good|',
        'Violin-17|1|Yamaha V5|STSO-V-017|700|Good|', 'Violin-18|1|Suzuki 220|STSO-V-018|700|Good|', 'Violin-19|1|Cremona SV-175|STSO-V-019|700|Good|',
        'Violin-20|1|Hofner AS-060|STSO-V-020|700|Good|', 'Violin-21|1|Yamaha V5|STSO-V-021|700|Good|', 'Violin-22|1|Suzuki 220|STSO-V-022|700|Fair|',
        'Violin-23|1|Cremona SV-175|STSO-V-023|700|Good|', 'Violin-24|1|Hofner AS-060|STSO-V-024|700|Good|', 'Violin-25|1|Yamaha V5|STSO-V-025|700|Good|',
        'Violin-26|1|Suzuki 220|STSO-V-026|700|Good|', 'Violin-27|1|Cremona SV-175|STSO-V-027|700|Good|', 'Violin-28|1|Hofner AS-060|STSO-V-028|700|Good|',
        'Violin-29|1|Yamaha V5|STSO-V-029|700|Fair|', 'Violin-30|1|Suzuki 220|STSO-V-030|700|Good|', 'Violin-31|1|Cremona SV-175|STSO-V-031|700|Good|',
        'Violin-32|1|Hofner AS-060|STSO-V-032|700|Good|', 'Violin-33|1|Yamaha V5|STSO-V-033|700|Good|', 'Violin-34|1|Suzuki 220|STSO-V-034|700|Good|',
        'Violin-35|1|Cremona SV-175|STSO-V-035|700|Good|', 'Violin-36|1|Hofner AS-060|STSO-V-036|700|Good|',
        'Violin-37|1|Yamaha V5|STSO-V-037|700|Damaged|Bridge cracked; awaiting luthier replacement',
        'Violin-38|1|Suzuki 220|STSO-V-038|700|Damaged|Soundpost fallen; needs workshop reset',
        'Violin-39|1|Cremona SV-175|STSO-V-039|700|Written Off|Neck snapped beyond economical repair (2025)', 'Viola-5|2|Eastman VA100|STSO-A-005|2500|Good|',
        'Viola-6|2|Cremona SVA-175|STSO-A-006|2500|Good|', 'Viola-7|2|Yamaha VA5S|STSO-A-007|2500|Good|', 'Viola-8|2|Eastman VA100|STSO-A-008|2500|Good|',
        'Viola-9|2|Cremona SVA-175|STSO-A-009|2500|Good|', 'Viola-10|2|Yamaha VA5S|STSO-A-010|2500|Good|', 'Viola-11|2|Eastman VA100|STSO-A-011|2500|Good|',
        'Viola-12|2|Cremona SVA-175|STSO-A-012|2500|Fair|', 'Viola-13|2|Yamaha VA5S|STSO-A-013|2500|Good|', 'Viola-14|2|Eastman VA100|STSO-A-014|2500|Good|',
        'Viola-15|2|Cremona SVA-175|STSO-A-015|2500|Good|', 'Viola-16|2|Yamaha VA5S|STSO-A-016|2500|Fair|', 'Viola-17|2|Eastman VA100|STSO-A-017|2500|Good|',
        'Cello-5|3|Eastman VC100|STSO-C-005|3500|Good|', 'Cello-6|3|Gewa Pure|STSO-C-006|3500|Good|', 'Cello-7|3|Yamaha VC5S|STSO-C-007|3500|Good|',
        'Cello-8|3|Eastman VC100|STSO-C-008|3500|Good|', 'Cello-9|3|Gewa Pure|STSO-C-009|3500|Good|', 'Cello-10|3|Yamaha VC5S|STSO-C-010|3500|Good|',
        'Cello-11|3|Eastman VC100|STSO-C-011|3500|Fair|', 'Cello-12|3|Gewa Pure|STSO-C-012|3500|Good|', 'Cello-13|3|Yamaha VC5S|STSO-C-013|3500|Good|',
        'Cello-14|3|Eastman VC100|STSO-C-014|3500|Good|', 'Cello-15|3|Gewa Pure|STSO-C-015|3500|Good|', 'Cello-16|3|Yamaha VC5S|STSO-C-016|3500|Fair|',
        'Cello-17|3|Eastman VC100|STSO-C-017|3500|Good|', 'Cello-18|3|Gewa Pure|STSO-C-018|3500|Good|', 'DoubleBass-3|4|Yamaha SLB200|STSO-D-003|10000|Good|',
        'DoubleBass-4|4|Gewa Student|STSO-D-004|10000|Good|', 'DoubleBass-5|4|Cremona SB-2|STSO-D-005|10000|Good|',
        'DoubleBass-6|4|Yamaha SLB200|STSO-D-006|10000|Fair|', 'Clarinet-4|6|Buffet Crampon B12|STSO-N-004|3200|Good|',
        'Clarinet-5|6|Yamaha YCL-255|STSO-N-005|3200|Good|', 'Clarinet-6|6|Buffet E11|STSO-N-006|3200|Good|',
        'Clarinet-7|6|Buffet Crampon B12|STSO-N-007|3200|Good|', 'Clarinet-8|6|Yamaha YCL-255|STSO-N-008|3200|Good|',
        'Clarinet-9|6|Buffet E11|STSO-N-009|3200|Fair|', 'Clarinet-10|6|Buffet Crampon B12|STSO-N-010|3200|Good|',
        'BassClarinet-1|11|Yamaha YCL-221II|STSO-BN-001|5000|Good|', 'Flute-4|5|Yamaha YFL-222|STSO-F-004|3450|Good|',
        'Flute-5|5|Yamaha YFL-312|STSO-F-005|3450|Good|', 'Flute-6|5|Pearl PF-505|STSO-F-006|3450|Good|', 'Flute-7|5|Yamaha YFL-222|STSO-F-007|3450|Good|',
        'Flute-8|5|Yamaha YFL-312|STSO-F-008|3450|Good|', 'Flute-9|5|Pearl PF-505|STSO-F-009|3450|Good|', 'Flute-10|5|Yamaha YFL-222|STSO-F-010|3450|Good|',
        'Flute-11|5|Yamaha YFL-312|STSO-F-011|3450|Damaged|Sticky G# key pad; sent for servicing', 'Piccolo-1|9|Yamaha YPC-32|STSO-P-001|6000|Good|',
        'Oboe-1|10|Yamaha YOB-241|STSO-O-001|8500|Good|', 'Oboe-2|10|Buffet Crampon Prodige|STSO-O-002|8500|Good|',
        'Oboe-3|10|Yamaha YOB-241|STSO-O-003|8500|Good|', 'Oboe-4|10|Buffet Crampon Prodige|STSO-O-004|8500|Good|',
        'Oboe-5|10|Yamaha YOB-241|STSO-O-005|8500|Damaged|Upper joint tenon cork loose', 'AltoSax-1|18|Yamaha YAS-280|STSO-AS-001|4000|Good|',
        'AltoSax-2|18|Yamaha YAS-480|STSO-AS-002|4000|Good|', 'AltoSax-3|18|Yamaha YAS-280|STSO-AS-003|4000|Good|',
        'AltoSax-4|18|Yamaha YAS-480|STSO-AS-004|4000|Damaged|Neck cork worn and octave key bent', 'TenorSax-1|19|Yamaha YTS-280|STSO-TS-001|4500|Good|',
        'TenorSax-2|19|Jupiter JTS700|STSO-TS-002|4500|Fair|', 'BariSax-1|20|Yamaha YBS-32|STSO-BS-001|6000|Good|',
        'Bassoon-1|12|Schreiber D12|STSO-B-001|17000|Good|', 'Bassoon-2|12|Fox Renard 222|STSO-B-002|17000|Good|',
        'Bassoon-3|12|Schreiber D12|STSO-B-003|17000|Good|', 'Bassoon-4|12|Fox Renard 222|STSO-B-004|17000|Good|',
        'Trumpet-4|7|Yamaha YTR-2330|STSO-T-004|2000|Good|', 'Trumpet-5|7|Bach TR300|STSO-T-005|2000|Good|',
        'Trumpet-6|7|Yamaha YTR-4335|STSO-T-006|2000|Good|', 'Trumpet-7|7|Yamaha YTR-2330|STSO-T-007|2000|Good|',
        'Trumpet-8|7|Bach TR300|STSO-T-008|2000|Fair|', 'Trumpet-9|7|Yamaha YTR-4335|STSO-T-009|2000|Good|',
        'Trumpet-10|7|Yamaha YTR-2330|STSO-T-010|2000|Written Off|Leadpipe corroded and bell crushed', 'Trombone-1|14|Yamaha YSL-354|STSO-M-001|2500|Good|',
        'Trombone-2|14|Bach TB301|STSO-M-002|2500|Good|', 'Trombone-3|14|King 606|STSO-M-003|2500|Good|',
        'Trombone-4|14|Yamaha YSL-354|STSO-M-004|2500|Good|', 'Trombone-5|14|Bach TB301|STSO-M-005|2500|Fair|',
        'Trombone-6|14|King 606|STSO-M-006|2500|Damaged|Outer slide dented near crook', 'BassTrombone-1|15|Yamaha YBL-421G|STSO-BM-001|5550|Good|',
        'FrenchHorn-1|13|Yamaha YHR-567|STSO-H-001|5000|Good|', 'FrenchHorn-2|13|Holton H378|STSO-H-002|5000|Good|',
        'FrenchHorn-3|13|Conn 6D|STSO-H-003|5000|Good|', 'FrenchHorn-4|13|Yamaha YHR-567|STSO-H-004|5000|Good|',
        'FrenchHorn-5|13|Holton H378|STSO-H-005|5000|Good|', 'FrenchHorn-6|13|Conn 6D|STSO-H-006|5000|Good|',
        'FrenchHorn-7|13|Yamaha YHR-567|STSO-H-007|5000|Damaged|Rotor 2 sluggish; needs valve overhaul',
        'Euphonium-1|16|Yamaha YEP-321|STSO-E-001|5700|Good|', 'Euphonium-2|16|Besson BE165|STSO-E-002|5700|Good|',
        'Euphonium-3|16|Yamaha YEP-321|STSO-E-003|5700|Good|', 'Euphonium-4|16|Besson BE165|STSO-E-004|5700|Fair|',
        'Tuba-1|17|Yamaha YBB-321|STSO-U-001|20000|Good|', 'Tuba-2|17|Yamaha YBB-641|STSO-U-002|20000|Good|', 'Tuba-3|17|Besson BE187|STSO-U-003|20000|Good|',
        'Tuba-4|17|Yamaha YBB-321|STSO-U-004|20000|Good|',
        'Percussion-4|8|Adams Concert Marimba|STSO-PC-004|75000|Good|5-octave symphonic marimba (school hall)',
        'Percussion-5|8|Adams Concert Bass Drum|STSO-PC-005|40000|Good|Suspended concert frame',
        'Percussion-6|8|Adams Concert Vibraphone|STSO-PC-006|38000|Good|Motorized concert vibraphone',
        'Percussion-7|8|Adams Concert Xylophone|STSO-PC-007|26000|Good|Symphonic rosewood/synthetic',
        'Percussion-8|8|Yamaha Concert Glockenspiel|STSO-PC-008|8500|Good|Concert frame',
        'Percussion-9|8|Adams Concert Timpani 32"|STSO-PC-009|21250|Good|Timpani set #1 (32-inch)',
        'Percussion-10|8|Adams Concert Timpani 29"|STSO-PC-010|21250|Good|Timpani set #2 (29-inch)',
        'Percussion-11|8|Adams Concert Timpani 26"|STSO-PC-011|21250|Good|Timpani set #3 (26-inch)',
        'Percussion-12|8|Adams Concert Timpani 23"|STSO-PC-012|21250|Good|Timpani set #4 (23-inch)',
        'Percussion-13|8|Adams Tubular Bells|STSO-PC-013|35000|Good|Concert chimes w/ damper',
        'Percussion-14|8|Pearl Drum Set|STSO-PC-014|10000|Good|Complete kit + hardware',
        'Percussion-15|8|Dixon Drum Set|STSO-PC-015|7000|Good|Complete kit + hardware',
        'Percussion-16|8|Jinbao Drum Set|STSO-PC-016|3500|Fair|Practice room kit', 'Percussion-17|8|Dixon Floor Tom|STSO-PC-017|1500|Good|',
        'Percussion-18|8|Jinbao Floor Tom|STSO-PC-018|1500|Fair|', 'Percussion-19|8|LP Concert Conga 1|STSO-PC-019|3500|Good|',
        'Percussion-20|8|LP Concert Conga 2|STSO-PC-020|3500|Good|', 'Percussion-21|8|LP Concert Bongos|STSO-PC-021|1500|Good|',
        'Percussion-22|8|Istanbul Concert Crash|STSO-PC-022|2500|Good|', 'Percussion-23|8|Istanbul Hi-Hat Pair|STSO-PC-023|2500|Good|',
        'Percussion-24|8|Istanbul Crash Cymbal|STSO-PC-024|2500|Good|', 'Percussion-25|8|Istanbul Ride Cymbal|STSO-PC-025|2500|Good|',
        'Percussion-26|8|Zildjian Suspended Cymbal|STSO-PC-026|2500|Good|', 'Percussion-27|8|Meinl Concert Wind Chimes|STSO-PC-027|1500|Good|With stand',
        'Percussion-28|8|LP Vibratone|STSO-PC-028|1500|Good|With mallet', 'Percussion-29|8|LP Cabasa 1|STSO-PC-029|350|Good|',
        'Percussion-30|8|LP Cabasa 2|STSO-PC-030|350|Good|', 'Percussion-31|8|Remo Tambourine 1|STSO-PC-031|350|Good|',
        'Percussion-32|8|Remo Tambourine 2|STSO-PC-032|350|Good|', 'Percussion-33|8|Concert Castanets 1|STSO-PC-033|350|Good|',
        'Percussion-34|8|Concert Castanets 2|STSO-PC-034|350|Good|', 'Percussion-35|8|Concert Castanets 3|STSO-PC-035|350|Good|',
        'Percussion-36|8|Concert Castanets 4|STSO-PC-036|350|Good|', 'Percussion-37|8|Orchestral Triangle|STSO-PC-037|350|Good|',
        'Percussion-38|8|LP Shaker|STSO-PC-038|350|Good|', 'Percussion-39|8|LP Maracas|STSO-PC-039|350|Good|',
        'Percussion-40|8|LP Claves|STSO-PC-040|350|Good|', 'Percussion-41|8|Concert Sleigh Bells|STSO-PC-041|350|Good|',
        'Percussion-42|8|LP Cowbell|STSO-PC-042|350|Good|', 'Cello-1|3|Yamaha|VC5S-2201|3500|Fair|Endpin loose, check before the next loan',
        'Violin-5|1|Stentor|ST2-88413|650|Written Off|Bridge and top cracked, repair not worth the cost');

    TYPE t_words IS TABLE OF VARCHAR2(400) INDEX BY VARCHAR2(20);

    v_members   sys.odcinumberlist;                             -- what goes
    v_loans     sys.odcinumberlist;
    v_teachers  sys.odcinumberlist  := sys.odcinumberlist();
    v_codes     sys.odcivarchar2list := sys.odcivarchar2list();
    v_why       t_words;                                        -- what stays, and why
    v_n         PLS_INTEGER;
    v_error     VARCHAR2(2000);

    PROCEDURE say (p_text IN VARCHAR2 DEFAULT NULL) IS
    BEGIN
        DBMS_OUTPUT.PUT_LINE(p_text);
    END say;

    -- "1 loan", "3 loans"
    FUNCTION many (p_n IN PLS_INTEGER, p_what IN VARCHAR2) RETURN VARCHAR2 IS
    BEGIN
        RETURN p_n || ' ' || p_what || CASE WHEN p_n <> 1 THEN 's' END;
    END many;

    FUNCTION has (p_name IN VARCHAR2) RETURN BOOLEAN IS
        v_found PLS_INTEGER;
    BEGIN
        SELECT COUNT(*) INTO v_found FROM user_objects WHERE object_name = p_name AND object_type IN ('TABLE', 'PACKAGE');
        RETURN v_found > 0;
    END has;

    -- The rows of these loans or students in one table, counted or deleted. Most of the
    -- tables come from optional scripts, so they may not be here.
    FUNCTION rows_of (p_table IN VARCHAR2, p_column IN VARCHAR2, p_ids IN sys.odcinumberlist) RETURN PLS_INTEGER IS
        v_found PLS_INTEGER := 0;
    BEGIN
        IF has(p_table) THEN
            EXECUTE IMMEDIATE 'SELECT COUNT(*) FROM ' || p_table || ' WHERE ' || p_column
                              || ' IN (SELECT COLUMN_VALUE FROM TABLE(CAST(:ids AS sys.odcinumberlist)))' INTO v_found USING p_ids;
        END IF;
        RETURN v_found;
    END rows_of;

    PROCEDURE take_out (p_table IN VARCHAR2, p_column IN VARCHAR2, p_ids IN sys.odcinumberlist) IS
    BEGIN
        IF has(p_table) THEN
            EXECUTE IMMEDIATE 'DELETE FROM ' || p_table || ' WHERE ' || p_column
                              || ' IN (SELECT COLUMN_VALUE FROM TABLE(CAST(:ids AS sys.odcinumberlist)))' USING p_ids;
        END IF;
    END take_out;

    -- Notes in v_why what a table refers to. p_of_loans: only its rows about a loan that stays.
    PROCEDURE keep (p_table IN VARCHAR2, p_column IN VARCHAR2, p_why IN VARCHAR2, p_of_loans IN BOOLEAN DEFAULT FALSE,
                    p_where IN VARCHAR2 DEFAULT '1 = 1') IS
        v_keys  sys.odcivarchar2list;
        v_sql   VARCHAR2(1000) := 'SELECT DISTINCT ' || p_column || ' FROM ' || p_table || ' WHERE ' || p_column || ' IS NOT NULL AND ' || p_where;
    BEGIN
        IF NOT has(p_table) THEN
            RETURN;
        END IF;
        IF p_of_loans THEN
            EXECUTE IMMEDIATE v_sql || ' AND loan_id NOT IN (SELECT COLUMN_VALUE FROM TABLE(CAST(:ids AS sys.odcinumberlist)))'
                BULK COLLECT INTO v_keys USING v_loans;
        ELSE
            EXECUTE IMMEDIATE v_sql BULK COLLECT INTO v_keys;
        END IF;
        FOR i IN 1 .. v_keys.COUNT LOOP
            v_why(v_keys(i)) := CASE WHEN v_why.EXISTS(v_keys(i)) THEN v_why(v_keys(i)) || ', ' END || p_why;
        END LOOP;
    END keep;

    -- ------------------------------------------------------------------
    -- Finds what goes and says so
    -- ------------------------------------------------------------------
    PROCEDURE make_list IS
        TYPE t_set IS TABLE OF BOOLEAN INDEX BY VARCHAR2(400);
        v_made_up  t_set;                                            -- lines and codes of v_things
        v_go       sys.odcivarchar2list := sys.odcivarchar2list();   -- "Violin: Violin-1, Violin-2"
        v_stay     sys.odcivarchar2list := sys.odcivarchar2list();
        v_line     VARCHAR2(4000);
        v_all      PLS_INTEGER;
    BEGIN
        SELECT m.member_id BULK COLLECT INTO v_members
          FROM member m
         WHERE m.ic_no || ' ' || m.full_name IN (SELECT COLUMN_VALUE FROM TABLE(v_people));
        SELECT l.loan_id BULK COLLECT INTO v_loans
          FROM loan l
         WHERE l.member_id IN (SELECT COLUMN_VALUE FROM TABLE(v_members));
        SELECT COUNT(*) INTO v_all FROM member;

        say('STUDENTS: ' || v_members.COUNT || ' of ' || v_all || ' are made up. They go, and with them ' || many(v_loans.COUNT, 'loan') || ', '
            || many(rows_of('PAYMENT', 'loan_id', v_loans), 'payment') || ', '
            || many(rows_of('PAYMENT_PROOF', 'loan_id', v_loans), 'receipt') || ', '
            || many(rows_of('LOAN_AGREEMENT', 'loan_id', v_loans), 'signed slip') || ', '
            || many(rows_of('MEMBER_ACCOUNT', 'member_id', v_members), 'login') || ' and '
            || many(rows_of('MAIL_OUT', 'member_id', v_members), 'email') || '.');
        -- A login that was used may mean a real person, who tried the website under a made-up name.
        keep('MEMBER_ACCOUNT', 'member_id', 'a login', p_where => 'last_login IS NULL');
        keep('MEMBER_ACCOUNT', 'member_id', 'a login that somebody used', p_where => 'last_login IS NOT NULL');
        FOR m IN (SELECT m.member_id, m.full_name, m.class_name, (SELECT COUNT(*) FROM loan l WHERE l.member_id = m.member_id) AS loans
                    FROM member m
                   WHERE m.member_id IN (SELECT COLUMN_VALUE FROM TABLE(v_members))
                   ORDER BY m.full_name, m.member_id) LOOP
            v_line := CASE WHEN m.loans > 0 THEN ', ' || many(m.loans, 'loan') END || CASE WHEN v_why.EXISTS(m.member_id) THEN ', ' || v_why(m.member_id) END;
            say('    ' || m.full_name || ', ' || m.class_name || CASE WHEN v_line IS NOT NULL THEN ': ' || SUBSTR(v_line, 3) END);
        END LOOP;
        v_line := NULL;
        v_n := 0;
        FOR l IN (SELECT l.loan_id, l.request_date, l.status, m.full_name,
                         (SELECT LISTAGG(li.instrument_code, ', ') WITHIN GROUP (ORDER BY li.instrument_code) FROM loan_item li WHERE li.loan_id = l.loan_id) AS codes
                    FROM loan l
                    JOIN member m ON m.member_id = l.member_id
                   WHERE l.request_date > c_last_day
                     AND l.member_id IN (SELECT COLUMN_VALUE FROM TABLE(v_members))
                   ORDER BY l.loan_id) LOOP
            v_n := v_n + 1;
            IF v_n = 1 THEN
                say('  LOOK: these loans go too, and they are newer than the sample data. Is one of them real?');
            END IF;
            say('    loan ' || l.loan_id || ' of ' || TO_CHAR(l.request_date, 'DD Mon YYYY', 'NLS_DATE_LANGUAGE=ENGLISH') || ', ' || l.full_name || ', '
                || l.status || ': ' || NVL(l.codes, 'nothing on it'));
        END LOOP;
        FOR m IN (SELECT m.member_id, MAX(CASE WHEN SUBSTR(p.COLUMN_VALUE, 1, 14) = m.ic_no THEN 1 ELSE 0 END) AS same_ic
                    FROM member m
                    JOIN TABLE(v_people) p ON SUBSTR(p.COLUMN_VALUE, 1, 14) = m.ic_no OR SUBSTR(p.COLUMN_VALUE, 16) = m.full_name
                   WHERE m.member_id NOT IN (SELECT COLUMN_VALUE FROM TABLE(v_members))
                   GROUP BY m.member_id
                   ORDER BY m.member_id) LOOP
            say('  Stays: member ' || m.member_id || ', with ' || CASE m.same_ic WHEN 1 THEN 'the IC number of a made-up student and another name.'
                                                                                ELSE 'the name of a made-up student and another IC number, or none.' END);
        END LOOP;

        -- teachers
        SELECT COUNT(*) INTO v_all FROM teacher;
        SELECT COUNT(*) INTO v_n
          FROM teacher t
         WHERE t.username || '|' || t.full_name || '|' || t.email NOT IN (SELECT COLUMN_VALUE FROM TABLE(v_staff));
        say;
        say('TEACHERS: ' || (v_all - v_n) || ' of ' || v_all || ' are made up.');
        v_why.DELETE;
        keep('LOAN',                   'teacher_id',  'a loan that stays', TRUE);
        keep('PAYMENT_PROOF',          'verified_by', 'a receipt that stays', TRUE);
        keep('LOAN_AGREEMENT_TEACHER', 'teacher_id',  'a signed slip that stays', TRUE);
        keep('TEACHER_ACCESS',         'teacher_id',  'a sign-in for the app');   -- a start code that nobody used (TEACHER_START) goes with its teacher
        FOR t IN (SELECT t.teacher_id, t.full_name, t.username
                    FROM teacher t
                   WHERE t.username || '|' || t.full_name || '|' || t.email IN (SELECT COLUMN_VALUE FROM TABLE(v_staff))
                   ORDER BY t.teacher_id) LOOP
            IF v_n = 0 THEN
                say('  Stays: ' || t.full_name || ' (' || t.username || '). Nobody else is on the list of teachers yet.');
            ELSIF v_why.EXISTS(t.teacher_id) THEN
                say('  Stays: ' || t.full_name || ' (' || t.username || '), because of ' || v_why(t.teacher_id) || '.');
            ELSE
                v_teachers.EXTEND;
                v_teachers(v_teachers.COUNT) := t.teacher_id;
                say('    ' || t.full_name || ' (' || t.username || ') goes.');
            END IF;
        END LOOP;

        -- instruments
        FOR i IN 1 .. v_things.COUNT LOOP
            v_made_up(v_things(i)) := TRUE;
            v_made_up(REGEXP_SUBSTR(v_things(i), '^[^|]+')) := TRUE;
        END LOOP;
        v_why.DELETE;
        keep('LOAN_ITEM',           'instrument_code', 'a loan that stays', TRUE);
        keep('LOAN_AGREEMENT_ITEM', 'instrument_code', 'a signed slip that stays', TRUE);
        keep('CLUB_LOAN_ITEM',      'instrument_code', 'a loan to a club');
        keep('INSTRUMENT_ORIGIN',   'instrument_code', 'a note about who paid for it');
        keep('DAMAGE_REPORT',       'instrument_code', 'a damage report', p_where => '(closed_on IS NOT NULL OR reported_by <> ''Before damage reports were kept'')');
        SELECT COUNT(*) INTO v_all FROM instrument;
        FOR i IN (SELECT s.section_name, i.instrument_code AS code,
                         i.instrument_code || '|' || i.section_id || '|' || i.brand || '|' || i.serial_no || '|' || i.price_rm || '|'
                             || i.condition_grade || '|' || i.remark AS line
                    FROM instrument i
                    JOIN section s ON s.section_id = i.section_id
                   ORDER BY s.section_id, LENGTH(i.instrument_code), i.instrument_code) LOOP
            IF NOT v_made_up.EXISTS(i.code) THEN
                NULL;   -- one of the school
            ELSIF NOT v_made_up.EXISTS(i.line) THEN
                v_stay.EXTEND;
                v_stay(v_stay.COUNT) := i.code || '. It was changed since.';
            ELSIF v_why.EXISTS(i.code) THEN
                v_stay.EXTEND;
                v_stay(v_stay.COUNT) := i.code || ', because of ' || v_why(i.code) || '.';
            ELSE
                v_codes.EXTEND;
                v_codes(v_codes.COUNT) := i.code;
                IF v_line LIKE '    ' || i.section_name || ': %' THEN
                    v_line := v_line || ', ' || i.code;
                ELSE
                    v_go.EXTEND;
                    v_line := '    ' || i.section_name || ': ' || i.code;
                END IF;
                v_go(v_go.COUNT) := v_line;
            END IF;
        END LOOP;
        say;
        say('INSTRUMENTS: ' || v_codes.COUNT || ' of ' || v_all || ' are made up.'
            || CASE WHEN v_codes.COUNT = 0 THEN NULL
                    WHEN c_instruments THEN ' They go:'
                    ELSE ' They stay, because the second switch at the top says FALSE. TRUE takes these out:' END);
        FOR i IN 1 .. v_go.COUNT LOOP
            say(v_go(i));
        END LOOP;
        FOR i IN 1 .. v_stay.COUNT LOOP
            say('  Stays: ' || v_stay(i));
        END LOOP;
        IF has('STOCK_CHECK_ITEM') THEN
            EXECUTE IMMEDIATE 'SELECT COUNT(DISTINCT check_id) FROM stock_check_item WHERE instrument_code IN (SELECT COLUMN_VALUE FROM TABLE(CAST(:codes AS sys.odcivarchar2list)))'
                INTO v_n USING v_codes;
            IF v_n > 0 THEN
                say('  ' || many(v_n, 'stock check') || ' counted some of them. Its lines about them go too, and the whole check when nothing is left of it.');
            END IF;
        END IF;
        say;
    END make_list;

    PROCEDURE take_everything_out IS
    BEGIN
        IF has('STSO_LOG') AND v_members.COUNT + v_teachers.COUNT + v_codes.COUNT > 0 THEN   -- one line under Activity, in place of one for every row
            EXECUTE IMMEDIATE 'BEGIN stso_log.note(p_what => ''samples_out'', p_kind => ''job'', p_detail => :d); stso_log.job_started; END;'
                USING many(v_members.COUNT, 'student') || ', ' || many(v_teachers.COUNT, 'teacher') || ' and '
                      || many(CASE WHEN c_instruments THEN v_codes.COUNT ELSE 0 END, 'instrument');
        END IF;
        FOR i IN 1 .. v_loans.COUNT LOOP   -- what trg_loan_rules does when a request is withdrawn
            stso_trg_ctx.g_deleting_loan_ids(v_loans(i)) := TRUE;
        END LOOP;
        take_out('PAYMENT',          'loan_id',    v_loans);
        take_out('PAYMENT_PROOF',    'loan_id',    v_loans);
        take_out('LOAN',             'loan_id',    v_loans);       -- with its instruments, slips and emails
        take_out('COMMITTEE_ACCESS', 'member_id',  v_members);
        take_out('MEMBER',           'member_id',  v_members);     -- with the login
        take_out('TEACHER',          'teacher_id', v_teachers);
        IF c_instruments THEN
            DELETE FROM instrument WHERE instrument_code IN (SELECT COLUMN_VALUE FROM TABLE(v_codes));
            IF has('STOCK_CHECK') THEN
                EXECUTE IMMEDIATE 'DELETE FROM stock_check c WHERE NOT EXISTS (SELECT 1 FROM stock_check_item i WHERE i.check_id = c.check_id)';
            END IF;
        END IF;
    END take_everything_out;

    PROCEDURE rule_on IS
    BEGIN
        FOR i IN 1 .. 10 LOOP
            BEGIN
                EXECUTE IMMEDIATE 'ALTER TRIGGER trg_loan_rules ENABLE';
                RETURN;
            EXCEPTION
                WHEN OTHERS THEN   -- somebody uses the table at this moment
                    IF i = 10 THEN
                        RAISE_APPLICATION_ERROR(-20910, 'The rule that keeps decided loans is STILL OFF. Run this now: ALTER TRIGGER trg_loan_rules ENABLE; (' || SQLERRM || ')');
                    END IF;
            END;
            BEGIN
                EXECUTE IMMEDIATE 'BEGIN DBMS_SESSION.SLEEP(1); END;';
            EXCEPTION
                WHEN OTHERS THEN NULL;
            END;
        END LOOP;
    END rule_on;
BEGIN
    SELECT COUNT(*) INTO v_n FROM user_triggers WHERE trigger_name = 'TRG_LOAN_RULES' AND status = 'DISABLED';
    IF v_n > 0 THEN
        rule_on;
        say('An earlier run was cut off. The rule that keeps decided loans is on again.');
        say;
    END IF;

    IF NOT c_remove THEN
        make_list;
        say('NOTHING WAS CHANGED. This is only the list. To take these rows out, set the first switch at the top of the script to TRUE and run it again.');
        RETURN;
    END IF;

    EXECUTE IMMEDIATE 'ALTER TRIGGER trg_loan_rules DISABLE';
    BEGIN
        LOCK TABLE loan, member, instrument, teacher IN EXCLUSIVE MODE WAIT 20;
        make_list;
        take_everything_out;
        COMMIT;
    EXCEPTION
        WHEN OTHERS THEN
            v_error := SQLERRM;
            ROLLBACK;
    END;
    stso_trg_ctx.g_deleting_loan_ids.DELETE;
    rule_on;
    IF v_error IS NOT NULL THEN
        RAISE_APPLICATION_ERROR(-20911, 'NOTHING WAS CHANGED, and the rule that keeps decided loans is on again. The reason: ' || v_error);
    END IF;
    say('DONE. These rows are gone, and the rule that keeps decided loans is on again.');
END;
/
