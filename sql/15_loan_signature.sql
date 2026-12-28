-- =====================================================================
-- STSO Inventory & Loan Database
-- 15_loan_signature.sql  (students sign for the loan on the website)
--
-- On the school's paper form ("Borang Peminjaman Instrumen") the student
-- agrees that the instrument belongs to STSO, and to pay if it is damaged
-- or lost, based on the price on the form. This does the same on the
-- website, when the request is sent, with a full loan agreement.
--
--   loan_terms           the agreement, one row for every version of the words
--   loan_agreement       one signed slip per request: who, when, which
--                        words, and the drawing of the signature
--   loan_agreement_item  the instruments on that slip, their price and condition that day
--   loan_agreement_parent  the parent or guardian who signed it too. Most students
--                        are under 18, and a contract signed only by a minor
--                        can hardly be enforced (Contracts Act 1950, section 11)
--   loan_agreement_teacher  the teacher who approved the request and signed for STSO
--   stso_sign            checks and keeps the signatures together with the
--                        request, and shows them to its owner and the teachers.
--                        The slip also says how the fee was paid, with the
--                        verified DuitNow receipt of 12_payment_proofs.sql
--
-- These tables are outside the 8-table design, like the logins in 13.
-- Contract: docs/LOGIN_API.md (POST me/request, me/signature, me/parent-signature, sign_*).
--
-- ORDS (module stso.api): me/request gets a new handler that needs the
-- signature, and me/signature and me/parent-signature are added. So put the
-- new website online FIRST: an old copy of the page cannot send a request
-- once this has run (it is told to refresh). The module itself is never
-- redefined.
--
-- Run after 13_student_login.sql, and re-run 10_teacher_todo.sql once for
-- the teachers' part. Safe to re-run: signed slips are kept.
-- Tests: 17_sign_and_store_tests.sql.
--
-- TO CHANGE THE AGREEMENT: never edit the words of a version that somebody
-- has signed. Put the new words below under a new version, set c_terms to
-- it, change web/js/agreement.js the same way, and publish both together.
-- Older versions stay in the table for the slips that were signed with them.
--
-- PERSONAL DATA: a signature is personal data. Only the shape of the ink is
-- kept, never the speed or the pressure. Only the student and the teachers
-- can see it. The student is told which teacher signed and when, but never
-- gets that drawing, so nobody can copy it onto something else. STSO keeps
-- signed slips for good, as its record of who took what: the trg_..._keep
-- triggers let nobody change or delete one.
-- =====================================================================

DECLARE
    v_n PLS_INTEGER;

    PROCEDURE create_if_missing (p_table IN VARCHAR2, p_sql IN VARCHAR2) IS
    BEGIN
        SELECT COUNT(*) INTO v_n FROM user_tables WHERE table_name = p_table;
        IF v_n = 0 THEN
            EXECUTE IMMEDIATE p_sql;
        END IF;
    END create_if_missing;

    -- for a database where a first draft of this script has run
    PROCEDURE add_if_missing (p_table IN VARCHAR2, p_column IN VARCHAR2, p_type IN VARCHAR2) IS
    BEGIN
        SELECT COUNT(*) INTO v_n FROM user_tab_columns WHERE table_name = p_table AND column_name = p_column;
        IF v_n = 0 THEN
            EXECUTE IMMEDIATE 'ALTER TABLE ' || p_table || ' ADD (' || p_column || ' ' || p_type || ')';
        END IF;
    END add_if_missing;
BEGIN
    -- The first line is the introduction, every other line one clause, "Heading: text".
    create_if_missing('LOAN_TERMS', q'~
CREATE TABLE loan_terms (
    terms_version  VARCHAR2(12)    NOT NULL,
    text_en        VARCHAR2(4000)  NOT NULL,
    text_ms        VARCHAR2(4000)  NOT NULL,
    CONSTRAINT pk_loan_terms PRIMARY KEY (terms_version)
)~');

    -- due_date and fee_rm are what the slip said when it was signed.
    -- signature_path is the drawing, "M12 80L14 78...", in a box of 600 by 240.
    -- adult is 'Y' when the student said they are 18 or older, so nobody signs with them.
    create_if_missing('LOAN_AGREEMENT', q'~
CREATE TABLE loan_agreement (
    loan_id         NUMBER(8)       NOT NULL,
    terms_version   VARCHAR2(12)    NOT NULL,
    signed_name     VARCHAR2(80)    NOT NULL,
    signed_at       DATE            NOT NULL,
    signed_how      VARCHAR2(5)     NOT NULL,
    signature_path  VARCHAR2(4000),
    due_date        DATE            NOT NULL,
    fee_rm          NUMBER(6,2)     NOT NULL,
    adult           CHAR(1)         DEFAULT 'N' NOT NULL,
    CONSTRAINT pk_loan_agreement  PRIMARY KEY (loan_id),
    CONSTRAINT ck_agreement_adult CHECK (adult IN ('Y', 'N')),
    CONSTRAINT ck_agreement_how   CHECK (signed_how IN ('Drawn', 'Typed')),
    CONSTRAINT ck_agreement_path  CHECK ((signed_how = 'Typed' AND signature_path IS NULL)
                                      OR (signed_how = 'Drawn' AND signature_path IS NOT NULL)),
    CONSTRAINT fk_agreement_loan  FOREIGN KEY (loan_id) REFERENCES loan (loan_id) ON DELETE CASCADE,
    CONSTRAINT fk_agreement_terms FOREIGN KEY (terms_version) REFERENCES loan_terms (terms_version)
)~');

    create_if_missing('LOAN_AGREEMENT_ITEM', q'~
CREATE TABLE loan_agreement_item (
    loan_id          NUMBER(8)     NOT NULL,
    instrument_code  VARCHAR2(20)  NOT NULL,
    price_rm         NUMBER(9,2)   NOT NULL,
    condition_grade  VARCHAR2(12),
    CONSTRAINT pk_agreement_item      PRIMARY KEY (loan_id, instrument_code),
    CONSTRAINT fk_agreement_item_loan FOREIGN KEY (loan_id) REFERENCES loan_agreement (loan_id) ON DELETE CASCADE,
    CONSTRAINT fk_agreement_item_inst FOREIGN KEY (instrument_code) REFERENCES instrument (instrument_code)
)~');

    create_if_missing('LOAN_AGREEMENT_PARENT', q'~
CREATE TABLE loan_agreement_parent (
    loan_id         NUMBER(8)          NOT NULL,
    full_name       VARCHAR2(80 CHAR)  NOT NULL,
    relation        VARCHAR2(8)        NOT NULL,
    signed_at       DATE               NOT NULL,
    signed_how      VARCHAR2(5)        NOT NULL,
    signature_path  VARCHAR2(4000),
    CONSTRAINT pk_agreement_parent      PRIMARY KEY (loan_id),
    CONSTRAINT ck_parent_relation       CHECK (relation IN ('Mother', 'Father', 'Guardian')),
    CONSTRAINT ck_parent_how            CHECK (signed_how IN ('Drawn', 'Typed')),
    CONSTRAINT ck_parent_path           CHECK ((signed_how = 'Typed' AND signature_path IS NULL)
                                            OR (signed_how = 'Drawn' AND signature_path IS NOT NULL)),
    CONSTRAINT fk_agreement_parent_loan FOREIGN KEY (loan_id) REFERENCES loan_agreement (loan_id) ON DELETE CASCADE
)~');

    -- A child of LOAN: a teacher also approves requests that were not signed on the website.
    create_if_missing('LOAN_AGREEMENT_TEACHER', q'~
CREATE TABLE loan_agreement_teacher (
    loan_id         NUMBER(8)     NOT NULL,
    teacher_id      NUMBER(4)     NOT NULL,
    full_name       VARCHAR2(80)  NOT NULL,
    signed_at       DATE          NOT NULL,
    signed_how      VARCHAR2(5)   NOT NULL,
    signature_path  VARCHAR2(4000),
    CONSTRAINT pk_agreement_teacher      PRIMARY KEY (loan_id),
    CONSTRAINT ck_teacher_how            CHECK (signed_how IN ('Drawn', 'Typed')),
    CONSTRAINT ck_teacher_path           CHECK ((signed_how = 'Typed' AND signature_path IS NULL)
                                             OR (signed_how = 'Drawn' AND signature_path IS NOT NULL)),
    CONSTRAINT fk_agreement_teacher_loan FOREIGN KEY (loan_id) REFERENCES loan (loan_id) ON DELETE CASCADE,
    CONSTRAINT fk_agreement_teacher_who  FOREIGN KEY (teacher_id) REFERENCES teacher (teacher_id)
)~');

    add_if_missing('LOAN_AGREEMENT_ITEM', 'CONDITION_GRADE', 'VARCHAR2(12)');
    add_if_missing('LOAN_AGREEMENT', 'ADULT', q'~CHAR(1) DEFAULT 'N' NOT NULL CONSTRAINT ck_agreement_adult CHECK (adult IN ('Y', 'N'))~');
END;
/

-- ---------------------------------------------------------------------
-- The agreement. The same words as web/js/agreement.js (tests/sign.test.mjs
-- compares them). A version that is already here is left alone.
-- ---------------------------------------------------------------------
INSERT INTO loan_terms (terms_version, text_en, text_ms)
SELECT '2027-4',
       'This agreement is between the Symphony Orchestra Club of SMJK Sam Tet, Ipoh (STSO) and the student named on this slip (the borrower). It covers every instrument on this slip, with its case, bow and other parts. It starts when a teacher approves the request and signs for STSO.' || CHR(10) ||
       'Ownership: The instruments belong to STSO at all times. The borrower may not sell, pawn, lend or give them to anyone else.' || CHR(10) ||
       'Use: The borrower has special permission to take the instruments home to practise. They may be used only for that and for STSO rehearsals, lessons and performances.' || CHR(10) ||
       'Care: The borrower must look after the instruments as carefully as their own, keep them in their cases when nobody is playing them, and never leave them unattended in a public place or in a vehicle.' || CHR(10) ||
       'Reporting and repairs: The borrower must tell an STSO teacher at once about any damage, loss or theft. A theft must also be reported to the police. Only STSO may arrange repairs or changes to an instrument.' || CHR(10) ||
       'Loss and damage: The borrower is fully responsible for the instruments from the day they are collected until STSO has received them back, whatever the cause of the loss or damage. The borrower MUST pay the cost of repair or, if an instrument is lost, stolen or cannot be repaired, compensation based on the price on this slip. The amount is never more than that price for each instrument. Normal wear from playing is not damage.' || CHR(10) ||
       'Rental fee: The borrower must pay the rental fee on this slip once, after the request is approved. It is not a deposit and does not cover loss or damage.' || CHR(10) ||
       'Return: The borrower must return every instrument on or before the return date on this slip without being asked, in good condition and with no parts missing. The loan ends only when a teacher has checked the instrument and recorded its return.' || CHR(10) ||
       'Early return: STSO may take back the loan at any time, for example for a stock check, a performance or a repair. The borrower must then return the instruments by the date STSO gives.' || CHR(10) ||
       'Late return and breach: If the borrower returns an instrument late or breaks this agreement, STSO may end the loan at once and refuse new requests. The borrower stays responsible for the instruments until they are returned.' || CHR(10) ||
       'Personal data: STSO uses the names, signatures and payment receipt on this slip and the borrower''s class only to manage this loan and to keep a record of it. The signed slip is kept permanently as a record of STSO, also after the loan is over. Anyone named on this slip may ask a teacher to see or correct their data. The parent or guardian agrees to this for a borrower under 18.' || CHR(10) ||
       'Electronic signature: Whoever signs on the STSO website or in the STSO teachers'' app agrees to sign electronically. A signature drawn or typed there counts the same as one on paper.' || CHR(10) ||
       'Parent or guardian: If the borrower is under 18, a parent or guardian must also sign before the instruments are collected. By signing, they accept this agreement and promise, as a debt of their own, to pay STSO for any loss, damage or fee under it.' || CHR(10) ||
       'Law and language: The laws of Malaysia apply to this agreement. If the two languages differ, the Bahasa Malaysia text is followed.',
       'Perjanjian ini dibuat antara Kelab Orkestra Simfoni SMJK Sam Tet, Ipoh (STSO) dengan pelajar yang namanya tertera pada slip ini (peminjam). Perjanjian ini meliputi setiap instrumen pada slip ini berserta bekas, penggesek dan bahagian-bahagiannya yang lain. Perjanjian ini bermula apabila guru meluluskan permohonan dan menandatanganinya bagi pihak STSO.' || CHR(10) ||
       'Pemilikan: Instrumen kekal sebagai hak milik STSO pada setiap masa. Peminjam tidak boleh menjual, menggadai, meminjamkan atau memberikannya kepada orang lain.' || CHR(10) ||
       'Kegunaan: Peminjam diberi kebenaran khas untuk membawa pulang instrumen dengan tujuan menjalani latihan. Instrumen hanya boleh digunakan untuk latihan itu serta raptai, kelas dan persembahan STSO.' || CHR(10) ||
       'Penjagaan: Peminjam mesti menjaga instrumen seperti barang miliknya sendiri, menyimpannya di dalam bekas apabila tidak dimainkan, dan tidak meninggalkannya tanpa pengawasan di tempat awam atau di dalam kenderaan.' || CHR(10) ||
       'Laporan dan pembaikan: Peminjam mesti memberitahu guru STSO dengan segera tentang sebarang kerosakan, kehilangan atau kecurian. Kecurian mesti juga dilaporkan kepada polis. Hanya STSO boleh menguruskan pembaikan atau pengubahsuaian instrumen.' || CHR(10) ||
       'Kehilangan dan kerosakan: Peminjam bertanggungjawab sepenuhnya terhadap instrumen dari hari instrumen diambil sehingga STSO menerimanya semula, walau apa pun punca kehilangan atau kerosakan. Peminjam MESTI membayar kos pembaikan atau, jika instrumen hilang, dicuri atau tidak dapat dibaiki, ganti rugi berdasarkan harga yang dipaparkan pada slip ini. Jumlahnya tidak akan melebihi harga tersebut bagi setiap instrumen. Haus dan lusuh biasa akibat permainan tidak dikira sebagai kerosakan.' || CHR(10) ||
       'Bayaran sewa: Peminjam mesti membayar sewa yang dipaparkan pada slip ini sekali sahaja, selepas permohonan diluluskan. Bayaran ini bukan deposit dan tidak meliputi kehilangan atau kerosakan.' || CHR(10) ||
       'Pemulangan: Peminjam mesti memulangkan setiap instrumen pada atau sebelum tarikh pemulangan pada slip ini tanpa perlu diminta, dalam keadaan yang baik dan tanpa kehilangan mana-mana bahagian. Pinjaman tamat hanya selepas guru memeriksa instrumen dan merekodkan pemulangannya.' || CHR(10) ||
       'Penarikan balik: STSO berhak menarik balik peminjaman pada bila-bila masa, contohnya untuk penyemakan stok, persembahan atau pembaikan. Peminjam mesti memulangkan instrumen pada tarikh yang ditetapkan oleh STSO.' || CHR(10) ||
       'Kelewatan dan pelanggaran: Jika peminjam lewat memulangkan instrumen atau melanggar perjanjian ini, STSO boleh menamatkan pinjaman serta-merta dan menolak permohonan baharu. Peminjam kekal bertanggungjawab terhadap instrumen sehingga instrumen dipulangkan.' || CHR(10) ||
       'Data peribadi: STSO menggunakan nama, tandatangan dan resit bayaran pada slip ini serta kelas peminjam hanya untuk menguruskan pinjaman ini dan menyimpan rekodnya. Slip yang telah ditandatangani disimpan secara kekal sebagai rekod STSO, termasuk selepas pinjaman tamat. Sesiapa yang namanya tertera pada slip ini boleh meminta guru menunjukkan atau membetulkan datanya. Bagi peminjam di bawah 18 tahun, ibu bapa atau penjaga bersetuju bagi pihaknya.' || CHR(10) ||
       'Tandatangan elektronik: Sesiapa yang menandatangani di laman web STSO atau dalam aplikasi guru STSO bersetuju menandatangani secara elektronik. Tandatangan yang dilukis atau ditaip di situ sama kesannya dengan tandatangan di atas kertas.' || CHR(10) ||
       'Ibu bapa atau penjaga: Jika peminjam berumur di bawah 18 tahun, ibu bapa atau penjaga mesti turut menandatangani sebelum instrumen diambil. Dengan menandatanganinya, mereka menerima perjanjian ini dan berjanji, sebagai hutang mereka sendiri, untuk membayar STSO bagi sebarang kehilangan, kerosakan atau bayaran di bawahnya.' || CHR(10) ||
       'Undang-undang dan bahasa: Perjanjian ini tertakluk kepada undang-undang Malaysia. Jika terdapat perbezaan antara kedua-dua bahasa, teks Bahasa Malaysia diguna pakai.'
  FROM dual
 WHERE NOT EXISTS (SELECT 1 FROM loan_terms WHERE terms_version = '2027-4');
COMMIT;

-- ---------------------------------------------------------------------
-- A signed slip is a record: nobody changes it, and it is deleted only
-- together with a request that is withdrawn. trg_loan_rules (02) allows that
-- while a request is waiting, and notes in stso_trg_ctx which one it is.
-- ---------------------------------------------------------------------
CREATE OR REPLACE TRIGGER trg_agreement_keep
BEFORE UPDATE OR DELETE ON loan_agreement
FOR EACH ROW
BEGIN
    IF UPDATING OR NOT stso_trg_ctx.g_deleting_loan_ids.EXISTS(:OLD.loan_id) THEN
        RAISE_APPLICATION_ERROR(-20403, 'A signed slip is a record. It cannot be changed or deleted.');
    END IF;
END trg_agreement_keep;
/

CREATE OR REPLACE TRIGGER trg_agreement_item_keep
BEFORE UPDATE OR DELETE ON loan_agreement_item
FOR EACH ROW
BEGIN
    IF UPDATING OR NOT stso_trg_ctx.g_deleting_loan_ids.EXISTS(:OLD.loan_id) THEN
        RAISE_APPLICATION_ERROR(-20403, 'A signed slip is a record. It cannot be changed or deleted.');
    END IF;
END trg_agreement_item_keep;
/

CREATE OR REPLACE TRIGGER trg_agreement_parent_keep
BEFORE UPDATE OR DELETE ON loan_agreement_parent
FOR EACH ROW
BEGIN
    IF UPDATING OR NOT stso_trg_ctx.g_deleting_loan_ids.EXISTS(:OLD.loan_id) THEN
        RAISE_APPLICATION_ERROR(-20403, 'A signed slip is a record. It cannot be changed or deleted.');
    END IF;
END trg_agreement_parent_keep;
/

CREATE OR REPLACE TRIGGER trg_agreement_teacher_keep
BEFORE UPDATE OR DELETE ON loan_agreement_teacher
FOR EACH ROW
BEGIN
    IF UPDATING OR NOT stso_trg_ctx.g_deleting_loan_ids.EXISTS(:OLD.loan_id) THEN
        RAISE_APPLICATION_ERROR(-20403, 'A signed slip is a record. It cannot be changed or deleted.');
    END IF;
END trg_agreement_teacher_keep;
/

CREATE OR REPLACE PACKAGE stso_sign AS
    -- the agreement students sign now (TERMS.version in web/js/agreement.js)
    c_terms  CONSTANT VARCHAR2(12) := '2027-4';

    -- 'Y' when the text is a drawing that could be a signature
    FUNCTION drawing_ok (p_signature IN VARCHAR2) RETURN VARCHAR2;

    -- The borrowing form with its signatures: all of it is kept, or nothing.
    -- p_parent: 'now' when a parent or guardian signs on the same screen (then the
    -- other p_parent_ values are needed), 'later' when one still has to sign, 'adult'
    -- when the student says they are 18 or older.
    -- Does not commit. o_error is a plain message, NULL when it worked.
    PROCEDURE sign_request (p_member_id        IN  NUMBER,
                            p_codes            IN  VARCHAR2,
                            p_due              IN  VARCHAR2,
                            p_remark           IN  VARCHAR2,
                            p_terms            IN  VARCHAR2,
                            p_agree            IN  VARCHAR2,
                            p_signature        IN  VARCHAR2,
                            p_typed_name       IN  VARCHAR2,
                            o_loan_id          OUT NUMBER,
                            o_due              OUT DATE,
                            o_error            OUT VARCHAR2,
                            p_parent           IN  VARCHAR2 DEFAULT 'later',
                            p_parent_name      IN  VARCHAR2 DEFAULT NULL,
                            p_parent_relation  IN  VARCHAR2 DEFAULT NULL,
                            p_parent_signature IN  VARCHAR2 DEFAULT NULL,
                            p_parent_agree     IN  VARCHAR2 DEFAULT NULL);

    -- A parent or guardian signs later, for a request that the student has signed.
    -- p_terms is the version the student signed. Does not commit.
    PROCEDURE sign_as_parent (p_loan_id   IN  NUMBER,
                              p_terms     IN  VARCHAR2,
                              p_name      IN  VARCHAR2,
                              p_relation  IN  VARCHAR2,
                              p_signature IN  VARCHAR2,
                              p_agree     IN  VARCHAR2,
                              o_error     OUT VARCHAR2);

    -- A teacher approves a request and signs for STSO, with a drawing or by typing their
    -- name: both are kept, or nothing. Stops with an error like stso_todo.approve (10),
    -- which it calls. Does not commit.
    PROCEDURE approve_signed (p_loan_id    IN NUMBER,
                              p_teacher_id IN NUMBER,
                              p_signature  IN VARCHAR2,
                              p_typed_name IN VARCHAR2);

    -- ORDS handlers, used like the api_* functions of stso_auth (13)
    FUNCTION api_request   (p_token IN VARCHAR2, p_codes IN VARCHAR2, p_due_month IN VARCHAR2,
                            p_remark IN VARCHAR2, p_terms IN VARCHAR2, p_agree IN VARCHAR2,
                            p_signature IN VARCHAR2, p_typed_name IN VARCHAR2,
                            p_parent IN VARCHAR2 DEFAULT NULL, p_parent_name IN VARCHAR2 DEFAULT NULL,
                            p_parent_relation IN VARCHAR2 DEFAULT NULL, p_parent_signature IN VARCHAR2 DEFAULT NULL,
                            p_parent_agree IN VARCHAR2 DEFAULT NULL) RETURN PLS_INTEGER;
    FUNCTION api_signature (p_token IN VARCHAR2, p_loan_id IN VARCHAR2) RETURN PLS_INTEGER;
    FUNCTION api_parent    (p_token IN VARCHAR2, p_loan_id IN VARCHAR2, p_terms IN VARCHAR2,
                            p_name IN VARCHAR2, p_relation IN VARCHAR2, p_signature IN VARCHAR2,
                            p_agree IN VARCHAR2) RETURN PLS_INTEGER;
    PROCEDURE write_result;

    -- Teachers: stso_todo.ajax passes every job starting with sign_ here.
    PROCEDURE teacher_ajax;
END stso_sign;
/

CREATE OR REPLACE PACKAGE BODY stso_sign AS
    c_signin    CONSTANT VARCHAR2(100) := 'Please sign in again.';
    c_must      CONSTANT VARCHAR2(100) := 'Choose your own password first.';
    c_broken    CONSTANT VARCHAR2(100) := 'Something went wrong on the server. Try again in a minute.';
    c_not_here  CONSTANT VARCHAR2(100) := 'You have no request with that number.';
    c_scribble  CONSTANT VARCHAR2(100) := 'That does not look like a signature. Clear it and sign again.';
    c_once      CONSTANT VARCHAR2(100) := 'A parent or guardian has already signed this request.';

    -- the answer that write_result sends
    g_kind    VARCHAR2(10);
    g_status  PLS_INTEGER;
    g_msg     VARCHAR2(400);
    g_loan    NUMBER;
    g_due     DATE;

    FUNCTION drawing_ok (p_signature IN VARCHAR2) RETURN VARCHAR2 IS
    BEGIN
        IF p_signature IS NULL OR LENGTHB(p_signature) > 4000 OR SUBSTR(p_signature, 1, 1) <> 'M' THEN
            RETURN 'N';
        END IF;
        -- nothing but "M12 80" and "L14 78", over and over
        IF REGEXP_REPLACE(p_signature, '[ML][0-9]{1,3} [0-9]{1,3}') IS NOT NULL THEN
            RETURN 'N';
        END IF;
        -- a dot or a slip of the finger is not a signature
        RETURN CASE WHEN REGEXP_COUNT(p_signature, 'L') >= 4 THEN 'Y' ELSE 'N' END;
    END drawing_ok;

    FUNCTION tidy_name (p_name IN VARCHAR2) RETURN VARCHAR2 IS
    BEGIN
        RETURN stso_secure.plain_text(p_name, 200);
    END tidy_name;

    -- Names are compared without caring about case or extra spaces.
    FUNCTION plain_name (p_name IN VARCHAR2) RETURN VARCHAR2 IS
    BEGIN
        RETURN UPPER(tidy_name(p_name));
    END plain_name;

    -- What is wrong with the part of the parent or guardian, or NULL.
    FUNCTION parent_problem (p_student IN VARCHAR2, p_name IN VARCHAR2, p_relation IN VARCHAR2,
                             p_signature IN VARCHAR2, p_agree IN VARCHAR2) RETURN VARCHAR2 IS
        v_name VARCHAR2(800) := tidy_name(p_name);
    BEGIN
        IF NVL(LENGTH(v_name), 0) NOT BETWEEN 2 AND 80 OR REGEXP_LIKE(v_name, '[0-9<>]') THEN
            RETURN 'Type the full name of the parent or guardian.';
        ELSIF plain_name(v_name) = plain_name(p_student) THEN
            RETURN 'Type the name of the parent or guardian here, not your own.';
        ELSIF NVL(p_relation, '-') NOT IN ('Mother', 'Father', 'Guardian') THEN
            RETURN 'Choose mother, father or guardian.';
        ELSIF p_signature IS NOT NULL AND drawing_ok(p_signature) <> 'Y' THEN
            RETURN c_scribble;
        ELSIF NVL(p_agree, '0') <> '1' THEN
            RETURN 'The parent or guardian has to tick their box too.';
        END IF;
        RETURN NULL;
    END parent_problem;

    -- No drawing means that they signed by typing their name.
    PROCEDURE keep_parent (p_loan_id IN NUMBER, p_name IN VARCHAR2, p_relation IN VARCHAR2, p_signature IN VARCHAR2) IS
        v_name  loan_agreement_parent.full_name%TYPE := tidy_name(p_name);
    BEGIN
        INSERT INTO loan_agreement_parent (loan_id, full_name, relation, signed_at, signed_how, signature_path)
        VALUES (p_loan_id, v_name, p_relation, stso_auth.now_myt,
                CASE WHEN p_signature IS NULL THEN 'Typed' ELSE 'Drawn' END, p_signature);
    END keep_parent;

    PROCEDURE sign_request (p_member_id        IN  NUMBER,
                            p_codes            IN  VARCHAR2,
                            p_due              IN  VARCHAR2,
                            p_remark           IN  VARCHAR2,
                            p_terms            IN  VARCHAR2,
                            p_agree            IN  VARCHAR2,
                            p_signature        IN  VARCHAR2,
                            p_typed_name       IN  VARCHAR2,
                            o_loan_id          OUT NUMBER,
                            o_due              OUT DATE,
                            o_error            OUT VARCHAR2,
                            p_parent           IN  VARCHAR2 DEFAULT 'later',
                            p_parent_name      IN  VARCHAR2 DEFAULT NULL,
                            p_parent_relation  IN  VARCHAR2 DEFAULT NULL,
                            p_parent_signature IN  VARCHAR2 DEFAULT NULL,
                            p_parent_agree     IN  VARCHAR2 DEFAULT NULL)
    IS
        v_name  member.full_name%TYPE;
        v_now   DATE := stso_auth.now_myt;
        v_fee   rental_rate.fee_rm%TYPE;
        v_path  loan_agreement.signature_path%TYPE;
        v_loan  loan.loan_id%TYPE;
        v_due   DATE;
    BEGIN
        SELECT MAX(full_name) INTO v_name FROM member WHERE member_id = p_member_id;
        IF v_name IS NULL THEN
            o_error := c_signin;
            RETURN;
        END IF;

        -- 1. The agreement and the signature. Without terms it is an old copy of the page.
        IF p_terms IS NULL OR p_terms <> c_terms THEN
            o_error := 'This page is out of date. Refresh it, then sign and send your request again.';
        ELSIF NVL(p_agree, '0') <> '1' THEN
            o_error := 'Tick the box to agree to the loan agreement first.';
        ELSIF p_signature IS NULL AND p_typed_name IS NULL THEN
            o_error := 'Sign in the box first.';
        ELSIF p_signature IS NOT NULL AND drawing_ok(p_signature) <> 'Y' THEN
            o_error := c_scribble;
        ELSIF p_signature IS NULL AND NVL(plain_name(p_typed_name), ' ') <> plain_name(v_name) THEN
            o_error := 'Type your full name exactly as it is on the slip.';
        ELSIF NVL(p_parent, 'later') NOT IN ('now', 'later', 'adult') THEN
            o_error := 'Choose if a parent or guardian signs now or later.';
        ELSIF p_parent = 'now' THEN
            o_error := parent_problem(v_name, p_parent_name, p_parent_relation, p_parent_signature, p_parent_agree);
        END IF;
        IF o_error IS NOT NULL THEN
            RETURN;
        END IF;
        v_path := p_signature;

        -- 2. The request itself, with the same rules as before.
        stso_auth.submit_request_for(p_member_id, p_codes, p_due, p_remark, v_loan, v_due, o_error);
        IF o_error IS NOT NULL THEN
            RETURN;
        END IF;

        -- 3. The slip as the student saw it.
        SELECT MAX(fee_rm) INTO v_fee
          FROM rental_rate
         WHERE FLOOR(MONTHS_BETWEEN(v_due, TRUNC(v_now))) BETWEEN min_months AND max_months;
        INSERT INTO loan_agreement (loan_id, terms_version, signed_name, signed_at, signed_how,
                                    signature_path, due_date, fee_rm, adult)
        VALUES (v_loan, c_terms, v_name, v_now, CASE WHEN v_path IS NULL THEN 'Typed' ELSE 'Drawn' END,
                v_path, v_due, v_fee, CASE WHEN p_parent = 'adult' THEN 'Y' ELSE 'N' END);
        INSERT INTO loan_agreement_item (loan_id, instrument_code, price_rm, condition_grade)
        SELECT li.loan_id, li.instrument_code, i.price_rm, i.condition_grade
          FROM loan_item li
          JOIN instrument i ON i.instrument_code = li.instrument_code
         WHERE li.loan_id = v_loan;
        IF p_parent = 'now' THEN
            keep_parent(v_loan, p_parent_name, p_parent_relation, p_parent_signature);
        END IF;
        o_loan_id := v_loan;
        o_due     := v_due;
    END sign_request;

    PROCEDURE sign_as_parent (p_loan_id   IN  NUMBER,
                              p_terms     IN  VARCHAR2,
                              p_name      IN  VARCHAR2,
                              p_relation  IN  VARCHAR2,
                              p_signature IN  VARCHAR2,
                              p_agree     IN  VARCHAR2,
                              o_error     OUT VARCHAR2)
    IS
        v_status  loan.status%TYPE;
        v_terms   loan_agreement.terms_version%TYPE;
        v_name    loan_agreement.signed_name%TYPE;
        v_done    PLS_INTEGER;
    BEGIN
        SELECT MAX(status) INTO v_status FROM loan WHERE loan_id = p_loan_id;
        SELECT MAX(terms_version), MAX(signed_name) INTO v_terms, v_name FROM loan_agreement WHERE loan_id = p_loan_id;
        SELECT COUNT(*) INTO v_done FROM loan_agreement_parent WHERE loan_id = p_loan_id;
        IF v_terms IS NULL THEN
            o_error := 'This request was not signed on the website. Print the slip and sign it by hand.';
        ELSIF v_done > 0 THEN
            o_error := c_once;
        ELSIF v_status NOT IN ('Pending', 'Approved') THEN
            o_error := 'This request is over, so nobody has to sign it any more.';
        ELSIF NVL(p_terms, '-') <> v_terms THEN
            o_error := 'This page is out of date. Refresh it, then sign again.';
        ELSE
            o_error := parent_problem(v_name, p_name, p_relation, p_signature, p_agree);
        END IF;
        IF o_error IS NULL THEN
            keep_parent(p_loan_id, p_name, p_relation, p_signature);
        END IF;
    EXCEPTION
        WHEN DUP_VAL_ON_INDEX THEN  -- signed on two phones at the same moment
            o_error := c_once;
    END sign_as_parent;

    PROCEDURE approve_signed (p_loan_id    IN NUMBER,
                              p_teacher_id IN NUMBER,
                              p_signature  IN VARCHAR2,
                              p_typed_name IN VARCHAR2)
    IS
        v_name  teacher.full_name%TYPE;
    BEGIN
        SELECT MAX(full_name) INTO v_name FROM teacher WHERE teacher_id = p_teacher_id;
        IF v_name IS NULL THEN
            NULL;   -- approve() says it: choose which teacher you are
        ELSIF p_signature IS NULL AND TRIM(p_typed_name) IS NULL THEN
            RAISE_APPLICATION_ERROR(-20404, 'Sign in the box first.');
        ELSIF p_signature IS NOT NULL AND drawing_ok(p_signature) <> 'Y' THEN
            RAISE_APPLICATION_ERROR(-20404, c_scribble);
        ELSIF p_signature IS NULL AND plain_name(p_typed_name) <> plain_name(v_name) THEN
            RAISE_APPLICATION_ERROR(-20404, 'Type your full name exactly like this: ' || v_name);
        END IF;
        stso_todo.approve(p_loan_id, p_teacher_id);
        INSERT INTO loan_agreement_teacher (loan_id, teacher_id, full_name, signed_at, signed_how, signature_path)
        VALUES (p_loan_id, p_teacher_id, v_name, stso_auth.now_myt,
                CASE WHEN p_signature IS NULL THEN 'Typed' ELSE 'Drawn' END, p_signature);
    END approve_signed;

    -- =================================================================
    -- JSON
    -- =================================================================
    -- The DuitNow receipt for this loan: while it waits to be checked, and for good once
    -- it is verified, then with the picture. Dynamic, because 12 is optional too.
    PROCEDURE write_receipt (p_loan_id IN NUMBER) IS
        v_n        PLS_INTEGER;
        v_row      SYS_REFCURSOR;
        v_status   VARCHAR2(12);
        v_amount   NUMBER;
        v_note     VARCHAR2(480);
        v_sent     DATE;
        v_checked  DATE;
        v_by       teacher.full_name%TYPE;
        v_picture  CLOB;
    BEGIN
        SELECT COUNT(*) INTO v_n FROM user_tables WHERE table_name = 'PAYMENT_PROOF';
        IF v_n = 0 THEN
            RETURN;
        END IF;
        OPEN v_row FOR q'[
            SELECT p.status, p.amount_rm, p.reference_note, p.submitted_at, p.verified_at, t.full_name,
                   CASE WHEN p.status = 'Verified' THEN p.receipt_data END
              FROM payment_proof p
              LEFT JOIN teacher t ON t.teacher_id = p.verified_by
             WHERE p.loan_id = :loan
               AND p.status IN ('Submitted', 'Verified')]' USING p_loan_id;
        FETCH v_row INTO v_status, v_amount, v_note, v_sent, v_checked, v_by, v_picture;
        IF v_row%FOUND THEN
            apex_json.open_object('receipt');
            apex_json.write('status', v_status);
            apex_json.write('amount_rm', v_amount);
            apex_json.write('reference', v_note);
            apex_json.write('sent_at', TO_CHAR(v_sent, 'YYYY-MM-DD HH24:MI'));
            apex_json.write('checked_by', v_by);
            apex_json.write('checked_at', TO_CHAR(v_checked, 'YYYY-MM-DD HH24:MI'));
            apex_json.write('image', v_picture);
            apex_json.close_object;
        END IF;
        CLOSE v_row;
    END write_receipt;

    -- Everything on the printed slip of one request (web/js/slip.js). The student gets
    -- it for their own requests only (api_signature checks that), the teachers for any.
    -- Only teachers get the drawing of the teacher who approved it.
    -- When nobody signed on the website, v_a stays empty: then it is the slip to print
    -- and sign by hand, with the agreement and the prices of now.
    PROCEDURE write_slip (p_loan_id IN NUMBER, p_for_teacher IN BOOLEAN) IS
        v_a        loan_agreement%ROWTYPE;
        v_g        loan_agreement_parent%ROWTYPE;
        v_s        loan_agreement_teacher%ROWTYPE;
        v_t        loan_terms%ROWTYPE;
        v_l        loan%ROWTYPE;
        v_name     member.full_name%TYPE;
        v_class    member.class_name%TYPE;
        v_teacher  teacher.full_name%TYPE;
        v_paid     DATE;
        v_fee      NUMBER;
        v_changed  PLS_INTEGER := 0;
        v_items    SYS_REFCURSOR;

        PROCEDURE write_day (p_name IN VARCHAR2, p_day IN DATE) IS
        BEGIN
            apex_json.write(p_name, TO_CHAR(p_day, 'YYYY-MM-DD'), p_write_null => TRUE);
        END write_day;

        PROCEDURE write_ink (p_before IN VARCHAR2, p_name IN VARCHAR2, p_at IN DATE, p_how IN VARCHAR2,
                             p_path IN VARCHAR2) IS
        BEGIN
            apex_json.write(NVL(p_before, 'signed_') || 'name', p_name, p_write_null => TRUE);
            apex_json.write(p_before || 'signed_at', TO_CHAR(p_at, 'YYYY-MM-DD"T"HH24:MI:SS"+08:00"'), p_write_null => TRUE);
            apex_json.write(p_before || 'how', p_how, p_write_null => TRUE);
            apex_json.write(p_before || 'signature', p_path, p_write_null => TRUE);
        END write_ink;
    BEGIN
        SELECT * INTO v_l FROM loan WHERE loan_id = p_loan_id;
        SELECT full_name, class_name INTO v_name, v_class FROM member WHERE member_id = v_l.member_id;
        SELECT MAX(full_name) INTO v_teacher FROM teacher WHERE teacher_id = v_l.teacher_id;
        FOR a IN (SELECT * FROM loan_agreement WHERE loan_id = p_loan_id) LOOP
            v_a := a;
        END LOOP;
        FOR g IN (SELECT * FROM loan_agreement_parent WHERE loan_id = p_loan_id) LOOP
            v_g := g;
        END LOOP;
        FOR s IN (SELECT * FROM loan_agreement_teacher WHERE loan_id = p_loan_id) LOOP
            v_s := s;
        END LOOP;
        SELECT * INTO v_t FROM loan_terms WHERE terms_version = NVL(v_a.terms_version, c_terms);

        -- The fee that was paid, or else what it is now (as fee_line in sql/10 shows it).
        SELECT MAX(p.paid_date), MAX(r.fee_rm) INTO v_paid, v_fee
          FROM payment p JOIN rental_rate r ON r.rate_code = p.rate_code
         WHERE p.loan_id = p_loan_id;
        IF v_paid IS NULL THEN
            SELECT MAX(fee_rm) INTO v_fee
              FROM rental_rate
             WHERE FLOOR(MONTHS_BETWEEN(v_l.due_date, NVL(v_l.decision_date, v_l.request_date)))
                   BETWEEN min_months AND max_months;
        END IF;

        -- Something else is lent now than what was signed for?
        IF v_a.loan_id IS NOT NULL THEN
            SELECT COUNT(*) INTO v_changed
              FROM loan_item li
             WHERE li.loan_id = p_loan_id
               AND NOT EXISTS (SELECT 1 FROM loan_agreement_item ai
                                WHERE ai.loan_id = li.loan_id
                                  AND ai.instrument_code = li.instrument_code);
            IF v_l.due_date <> v_a.due_date THEN
                v_changed := v_changed + 1;
            END IF;
        END IF;

        apex_json.write('loan_id', v_l.loan_id);
        apex_json.write('name', v_name);
        apex_json.write('class_name', v_class);
        apex_json.write('status', v_l.status);
        write_day('request_date', v_l.request_date);
        apex_json.write('decided_by', v_teacher, p_write_null => TRUE);
        write_day('decision_date', v_l.decision_date);
        write_day('paid_date', v_paid);
        write_ink('', v_a.signed_name, v_a.signed_at, v_a.signed_how, v_a.signature_path);
        write_ink('parent_', v_g.full_name, v_g.signed_at, v_g.signed_how, v_g.signature_path);
        apex_json.write('parent_relation', v_g.relation, p_write_null => TRUE);
        apex_json.write('adult', NVL(v_a.adult, 'N') = 'Y');
        write_ink('teacher_', v_s.full_name, v_s.signed_at, v_s.signed_how, CASE WHEN p_for_teacher THEN v_s.signature_path END);
        write_day('due_date', NVL(v_a.due_date, v_l.due_date));
        apex_json.write('fee_rm', v_fee);
        apex_json.write('changed', v_changed > 0);
        apex_json.open_object('terms');
        apex_json.write('version', v_t.terms_version);
        apex_json.write('en', v_t.text_en);
        apex_json.write('ms', v_t.text_ms);
        apex_json.close_object;
        -- The instruments, prices and conditions that were signed for, or else those of now
        OPEN v_items FOR
            SELECT x.instrument_code AS "instrument_code", x.price_rm AS "price_rm", x.condition_grade AS "condition",
                   s.section_name AS "section_name", i.brand AS "brand", i.serial_no AS "serial_no",
                   TO_CHAR(li.borrow_date, 'YYYY-MM-DD') AS "borrow_date",
                   TO_CHAR(li.return_date, 'YYYY-MM-DD') AS "return_date", li.return_sign AS "returned_to",
                   -- signed for, but nobody came: taken off the loan, or the whole loan ended that way
                   CASE WHEN v_l.status IN ('Approved', 'Closed') AND li.instrument_code IS NULL THEN 1
                        WHEN v_l.status = 'Closed' AND li.borrow_date IS NULL THEN 1 END AS "not_collected"
              FROM (SELECT instrument_code, price_rm, condition_grade
                      FROM loan_agreement_item
                     WHERE loan_id = v_a.loan_id
                     UNION ALL
                    SELECT i2.instrument_code, i2.price_rm, i2.condition_grade
                      FROM loan_item l2
                      JOIN instrument i2 ON i2.instrument_code = l2.instrument_code
                     WHERE l2.loan_id = p_loan_id
                       AND v_a.loan_id IS NULL) x
              JOIN instrument i ON i.instrument_code = x.instrument_code
              JOIN section s    ON s.section_id = i.section_id
              LEFT JOIN loan_item li ON li.loan_id = p_loan_id AND li.instrument_code = x.instrument_code
             ORDER BY x.instrument_code;
        apex_json.write('items', v_items);
        write_receipt(p_loan_id);
    END write_slip;

    -- =================================================================
    -- ORDS handlers
    -- =================================================================
    PROCEDURE reset_result (p_kind IN VARCHAR2) IS
    BEGIN
        g_kind   := p_kind;
        g_status := 500;
        g_msg    := c_broken;
        g_loan   := NULL;
        g_due    := NULL;
    END reset_result;

    -- The signed-in member, or NULL after setting the 401 or 403 answer.
    FUNCTION signed_in (p_token IN VARCHAR2) RETURN NUMBER IS
        v_status PLS_INTEGER := stso_auth.session_status(p_token);
    BEGIN
        IF v_status = 200 THEN
            RETURN stso_auth.session_member(p_token);
        END IF;
        g_status := v_status;
        g_msg    := CASE WHEN v_status = 403 THEN c_must ELSE c_signin END;
        RETURN NULL;
    END signed_in;

    FUNCTION api_request (p_token IN VARCHAR2, p_codes IN VARCHAR2, p_due_month IN VARCHAR2,
                          p_remark IN VARCHAR2, p_terms IN VARCHAR2, p_agree IN VARCHAR2,
                          p_signature IN VARCHAR2, p_typed_name IN VARCHAR2,
                          p_parent IN VARCHAR2 DEFAULT NULL, p_parent_name IN VARCHAR2 DEFAULT NULL,
                          p_parent_relation IN VARCHAR2 DEFAULT NULL, p_parent_signature IN VARCHAR2 DEFAULT NULL,
                          p_parent_agree IN VARCHAR2 DEFAULT NULL) RETURN PLS_INTEGER IS
        v_member NUMBER;
    BEGIN
        reset_result('request');
        v_member := signed_in(p_token);
        IF v_member IS NULL THEN
            RETURN g_status;
        END IF;
        sign_request(v_member, p_codes, p_due_month, p_remark, p_terms, p_agree, p_signature, p_typed_name,
                     g_loan, g_due, g_msg,
                     p_parent, p_parent_name, p_parent_relation, p_parent_signature, p_parent_agree);
        IF g_msg IS NULL THEN
            COMMIT;
            stso_todo.mail_work;
            g_status := 201;
        ELSE
            ROLLBACK;
            g_status := 400;
            g_loan   := NULL;
            g_due    := NULL;
        END IF;
        RETURN g_status;
    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK;
            stso_todo.note_error('me/request', SQLCODE, SQLERRM);
            reset_result('request');
            RETURN g_status;
    END api_request;

    FUNCTION api_signature (p_token IN VARCHAR2, p_loan_id IN VARCHAR2) RETURN PLS_INTEGER IS
        v_member NUMBER;
        v_loan   NUMBER := TO_NUMBER(p_loan_id DEFAULT NULL ON CONVERSION ERROR);
    BEGIN
        reset_result('signature');
        v_member := signed_in(p_token);
        IF v_member IS NULL THEN
            RETURN g_status;
        END IF;
        SELECT MAX(loan_id) INTO g_loan
          FROM loan
         WHERE loan_id = v_loan
           AND member_id = v_member;
        g_status := CASE WHEN g_loan IS NULL THEN 404 ELSE 200 END;
        g_msg    := CASE WHEN g_loan IS NULL THEN c_not_here END;
        RETURN g_status;
    EXCEPTION
        WHEN OTHERS THEN    -- read-only: nothing to roll back
            stso_todo.note_error('me/signature', SQLCODE, SQLERRM);
            reset_result('signature');
            RETURN g_status;
    END api_signature;

    FUNCTION api_parent (p_token IN VARCHAR2, p_loan_id IN VARCHAR2, p_terms IN VARCHAR2,
                         p_name IN VARCHAR2, p_relation IN VARCHAR2, p_signature IN VARCHAR2,
                         p_agree IN VARCHAR2) RETURN PLS_INTEGER IS
        v_member NUMBER;
        v_loan   NUMBER := TO_NUMBER(p_loan_id DEFAULT NULL ON CONVERSION ERROR);
    BEGIN
        reset_result('parent');
        v_member := signed_in(p_token);
        IF v_member IS NULL THEN
            RETURN g_status;
        END IF;
        SELECT MAX(loan_id) INTO v_loan
          FROM loan
         WHERE loan_id = v_loan
           AND member_id = v_member;
        IF v_loan IS NULL THEN
            g_status := 404;
            g_msg    := c_not_here;
            RETURN g_status;
        END IF;
        sign_as_parent(v_loan, p_terms, p_name, p_relation, p_signature, p_agree, g_msg);
        IF g_msg IS NULL THEN
            COMMIT;
            g_status := 200;
            g_loan   := v_loan;
        ELSE
            ROLLBACK;
            g_status := 400;
        END IF;
        RETURN g_status;
    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK;
            stso_todo.note_error('me/parent-signature', SQLCODE, SQLERRM);
            reset_result('parent');
            RETURN g_status;
    END api_parent;

    PROCEDURE write_result IS
    BEGIN
        apex_json.open_object;
        apex_json.write('ok', g_status IN (200, 201));
        IF g_status = 403 THEN
            apex_json.write('must_change', TRUE);
        ELSIF g_kind = 'request' AND g_status IN (201, 400) THEN
            apex_json.write('loan_id', g_loan);
            apex_json.write('due_date', TO_CHAR(g_due, 'YYYY-MM-DD'));
            IF g_status = 201 THEN
                apex_json.write('signed', TRUE);
            END IF;
        ELSIF g_kind = 'signature' AND g_status = 200 THEN
            write_slip(g_loan, p_for_teacher => FALSE);
        ELSIF g_kind = 'parent' AND g_status IN (200, 400) THEN
            apex_json.write('loan_id', g_loan);
        END IF;
        apex_json.write('message', g_msg);
        apex_json.close_object;
    END write_result;

    -- =================================================================
    -- Teachers (APEX app 166554, page 1, Ajax process TODO_ACTION)
    -- =================================================================
    PROCEDURE teacher_ajax IS
        v_user     VARCHAR2(255) := SYS_CONTEXT('APEX$SESSION', 'APP_USER');
        v_job      VARCHAR2(80)  := SUBSTR(apex_application.g_x01, 1, 20);
        v_loan     NUMBER;
        v_teacher  NUMBER;
        v_words    VARCHAR2(400);
        v_n        PLS_INTEGER;
        v_items    SYS_REFCURSOR;
    BEGIN
        -- the same guard as stso_auth.teacher_ajax
        IF NVL(apex_application.g_flow_id, 0) <> 166554 OR NVL(apex_application.g_flow_step_id, 0) <> 1
           OR v_user IS NULL OR NOT apex_authentication.is_authenticated THEN
            RAISE_APPLICATION_ERROR(-20401, 'Teachers app sign-in required.');
        END IF;
        v_loan := TO_NUMBER(apex_application.g_x02 DEFAULT NULL ON CONVERSION ERROR);

        IF v_job = 'sign_list' THEN
            OPEN v_items FOR
                SELECT a.loan_id AS "loan_id", a.signed_name AS "signed_name", a.signed_how AS "how",
                       TO_CHAR(a.signed_at, 'YYYY-MM-DD HH24:MI') AS "signed_at",
                       a.signature_path AS "signature",
                       CASE WHEN a.adult = 'Y' THEN 1 ELSE 0 END AS "adult",
                       g.full_name AS "parent_name", g.relation AS "parent_relation",
                       TO_CHAR(g.signed_at, 'YYYY-MM-DD HH24:MI') AS "parent_signed_at"
                  FROM loan_agreement a
                  JOIN loan l ON l.loan_id = a.loan_id
                  LEFT JOIN loan_agreement_parent g ON g.loan_id = a.loan_id
                 WHERE l.status IN ('Pending', 'Approved')
                 ORDER BY a.loan_id;
            apex_json.open_object;
            apex_json.write('ok', TRUE);
            apex_json.write('items', v_items);
            apex_json.close_object;
        ELSIF v_job = 'sign_view' THEN
            SELECT COUNT(*) INTO v_n FROM loan WHERE loan_id = v_loan;
            IF v_n = 0 THEN
                RAISE_APPLICATION_ERROR(-20402, 'That request no longer exists. Refresh the list.');
            END IF;
            apex_json.open_object;
            apex_json.write('ok', TRUE);
            write_slip(v_loan, p_for_teacher => TRUE);
            apex_json.close_object;
        ELSIF v_job = 'sign_approve' THEN
            -- x04 the drawing, or x07 the name when they type it; x05 the teacher, for an
            -- account that is not on the Teachers list
            v_teacher := stso_todo.current_teacher;
            IF v_teacher IS NULL THEN
                v_teacher := TO_NUMBER(apex_application.g_x05 DEFAULT NULL ON CONVERSION ERROR);
            END IF;
            approve_signed(v_loan, v_teacher, apex_application.g_x04, SUBSTR(apex_application.g_x07, 1, 200));
            COMMIT;
            apex_json.open_object;
            apex_json.write('ok', TRUE);
            apex_json.write('message', 'Request ' || v_loan || ' approved and signed. Its instruments are now under Instruments to hand over.');
            apex_json.close_object;
        ELSIF v_job = 'sign_find' THEN
            -- Every loan there ever was, newest first. x04: words from the name, the class,
            -- an instrument or the number on the slip, in any order.
            v_words := UPPER(TRIM(REGEXP_REPLACE(SUBSTR(apex_application.g_x04, 1, 100), '[[:space:],]+', ' ')));
            OPEN v_items FOR
                SELECT q.loan_id AS "loan_id", q.full_name AS "name", q.class_name AS "class_name",
                       q.codes AS "codes", q.status AS "status", q.out_now AS "out_now",
                       CASE WHEN q.status = 'Closed' AND q.taken = 0 THEN 1 END AS "not_collected",
                       TO_CHAR(q.request_date, 'YYYY-MM-DD') AS "request_date",
                       TO_CHAR(q.paid_date, 'YYYY-MM-DD') AS "paid_date"
                  FROM (SELECT l.loan_id, m.full_name, m.class_name, l.status, l.request_date, p.paid_date,
                               (SELECT LISTAGG(li.instrument_code, ', ') WITHIN GROUP (ORDER BY li.instrument_code)
                                  FROM loan_item li WHERE li.loan_id = l.loan_id) AS codes,
                               (SELECT COUNT(*) FROM loan_item lo
                                 WHERE lo.loan_id = l.loan_id AND lo.borrow_date IS NOT NULL AND lo.return_date IS NULL) AS out_now,
                               (SELECT COUNT(lt.borrow_date) FROM loan_item lt WHERE lt.loan_id = l.loan_id) AS taken
                          FROM loan l
                          JOIN member m ON m.member_id = l.member_id
                          LEFT JOIN payment p ON p.loan_id = l.loan_id) q
                 WHERE NOT EXISTS (SELECT 1
                                     FROM (SELECT REGEXP_SUBSTR(v_words, '[^ ]+', 1, LEVEL) AS word
                                             FROM dual
                                          CONNECT BY LEVEL <= REGEXP_COUNT(v_words, '[^ ]+')) w
                                    WHERE INSTR(UPPER(q.full_name || ' ' || q.class_name || ' ' || q.codes || ' STSO' || q.loan_id), w.word) = 0)
                 ORDER BY q.loan_id DESC
                 FETCH FIRST 51 ROWS ONLY;   -- the page shows 50, and says when there are more
            apex_json.open_object;
            apex_json.write('ok', TRUE);
            apex_json.write('items', v_items);
            apex_json.close_object;
        ELSE
            RAISE_APPLICATION_ERROR(-20400, 'Unknown job.');
        END IF;
    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK;
            apex_json.open_object;
            apex_json.write('ok', FALSE);
            apex_json.write('message', stso_todo.friendly(SQLCODE, SQLERRM));
            apex_json.close_object;
    END teacher_ajax;
END stso_sign;
/

-- ---------------------------------------------------------------------
-- ORDS routes, in the existing module (AGENTS.md invariant 4).
-- ---------------------------------------------------------------------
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

    PROCEDURE post_handler(p_route IN VARCHAR2, p_source IN VARCHAR2) IS
    BEGIN
        ensure_template(p_route);
        ORDS.DEFINE_HANDLER(
            p_module_name    => 'stso.api',
            p_pattern        => p_route,
            p_method         => 'POST',
            p_source_type    => ORDS.source_type_plsql,
            p_source         => p_source);
    END post_handler;
BEGIN
    -- Leave ORDS alone if the package failed to compile, or 13 was not run.
    SELECT COUNT(*) INTO v_exists FROM user_objects
     WHERE object_name = 'STSO_SIGN' AND object_type IN ('PACKAGE','PACKAGE BODY')
       AND status = 'VALID';
    IF v_exists <> 2 THEN
        RAISE_APPLICATION_ERROR(-20409, 'Check STSO_SIGN compilation before updating ORDS. Was 13_student_login.sql run?');
    END IF;
    SELECT COUNT(*) INTO v_exists FROM user_ords_modules WHERE name = 'stso.api';
    IF v_exists = 0 THEN
        RAISE_APPLICATION_ERROR(-20409, 'Run 13_student_login.sql first: it makes the API this belongs to.');
    END IF;

    -- The borrowing form, now with the agreement and the signature.
    post_handler('me/request', q'[
BEGIN
    :status_code := stso_sign.api_request(:token, :codes, :due_month, :remark,
                                          :terms, :agree, :signature, :typed_name,
                                          :parent, :parent_name, :parent_relation,
                                          :parent_signature, :parent_agree);
    OWA_UTIL.MIME_HEADER('application/json', TRUE);
    stso_sign.write_result;
END;]');

    -- The slip of one of the signed-in student's own requests.
    post_handler('me/signature', q'[
BEGIN
    :status_code := stso_sign.api_signature(:token, :loan_id);
    OWA_UTIL.MIME_HEADER('application/json', TRUE);
    stso_sign.write_result;
END;]');

    -- A parent or guardian signs one of them later.
    post_handler('me/parent-signature', q'[
BEGIN
    :status_code := stso_sign.api_parent(:token, :loan_id, :terms, :parent_name,
                                         :parent_relation, :parent_signature, :parent_agree);
    OWA_UTIL.MIME_HEADER('application/json', TRUE);
    stso_sign.write_result;
END;]');

    COMMIT;
END;
/
