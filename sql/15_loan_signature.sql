-- =====================================================================
-- STSO Inventory & Loan Database
-- 15_loan_signature.sql  (students sign for the loan on the website)
--
-- The school's paper form ("Borang Peminjaman Instrumen") has the
-- student sign a promise: the instrument belongs to STSO, and if it is
-- damaged or lost the student pays, based on the price on the form.
-- This does the same on the website, when the request is sent.
--
--   loan_terms           the promise, one row for every version of the words
--   loan_agreement       one signed slip per request: who, when, which
--                        words, and the drawing of the signature
--   loan_agreement_item  the instruments on that slip and their price that day
--   stso_sign            checks and keeps the signature together with the
--                        request, and shows it to its owner and the teachers
--
-- These tables are outside the 8-table design, like the logins in 13.
-- Contract: docs/LOGIN_API.md (POST me/request, POST me/signature, sign_*).
--
-- ORDS (module stso.api): me/request gets a new handler that needs the
-- signature, and me/signature is added. So put the new website online
-- FIRST: an old copy of the page cannot send a request once this has run
-- (it is told to refresh). The module itself is never redefined.
--
-- Run after 13_student_login.sql, and re-run 10_teacher_todo.sql once for
-- the teachers' part. Safe to re-run: signed slips are kept.
-- Tests: 17_sign_and_store_tests.sql.
--
-- TO CHANGE THE PROMISE: never edit the words of a version that somebody
-- has signed. Add the new words below under a new version, set c_terms to
-- it, change web/js/promise.js the same way, and publish both together.
--
-- PERSONAL DATA: a signature is personal data. Only the shape of the ink is
-- kept, never the speed or the pressure. Only the student and the teachers
-- can see it. The drawing is emptied c_keep_days after everything on the
-- request is back (or it was turned down). purge_drawings runs whenever a
-- student signs and whenever a teacher opens the To do list.
-- =====================================================================

DECLARE
    PROCEDURE create_if_missing (p_table IN VARCHAR2, p_sql IN VARCHAR2) IS
        v_n PLS_INTEGER;
    BEGIN
        SELECT COUNT(*) INTO v_n FROM user_tables WHERE table_name = p_table;
        IF v_n = 0 THEN
            EXECUTE IMMEDIATE p_sql;
        END IF;
    END create_if_missing;
BEGIN
    -- One promise per line in each language.
    create_if_missing('LOAN_TERMS', q'~
CREATE TABLE loan_terms (
    terms_version  VARCHAR2(12)    NOT NULL,
    text_en        VARCHAR2(4000)  NOT NULL,
    text_ms        VARCHAR2(4000)  NOT NULL,
    CONSTRAINT pk_loan_terms PRIMARY KEY (terms_version)
)~');

    -- due_date and fee_rm are what the slip said when it was signed.
    -- signature_path is the drawing, "M12 80L14 78...", in a box of 600 by 240.
    create_if_missing('LOAN_AGREEMENT', q'~
CREATE TABLE loan_agreement (
    loan_id         NUMBER(8)       NOT NULL,
    terms_version   VARCHAR2(12)    NOT NULL,
    signed_name     VARCHAR2(80)    NOT NULL,
    signed_at       DATE            NOT NULL,
    signed_how      VARCHAR2(5)     NOT NULL,
    signature_path  VARCHAR2(4000),
    erased_on       DATE,
    due_date        DATE            NOT NULL,
    fee_rm          NUMBER(6,2)     NOT NULL,
    CONSTRAINT pk_loan_agreement  PRIMARY KEY (loan_id),
    CONSTRAINT ck_agreement_how   CHECK (signed_how IN ('Drawn', 'Typed')),
    CONSTRAINT ck_agreement_path  CHECK ((signed_how = 'Typed' AND signature_path IS NULL AND erased_on IS NULL)
                                      OR (signed_how = 'Drawn' AND signature_path IS NOT NULL AND erased_on IS NULL)
                                      OR (signed_how = 'Drawn' AND signature_path IS NULL AND erased_on IS NOT NULL)),
    CONSTRAINT fk_agreement_loan  FOREIGN KEY (loan_id) REFERENCES loan (loan_id) ON DELETE CASCADE,
    CONSTRAINT fk_agreement_terms FOREIGN KEY (terms_version) REFERENCES loan_terms (terms_version)
)~');

    create_if_missing('LOAN_AGREEMENT_ITEM', q'~
CREATE TABLE loan_agreement_item (
    loan_id          NUMBER(8)     NOT NULL,
    instrument_code  VARCHAR2(20)  NOT NULL,
    price_rm         NUMBER(9,2)   NOT NULL,
    CONSTRAINT pk_agreement_item      PRIMARY KEY (loan_id, instrument_code),
    CONSTRAINT fk_agreement_item_loan FOREIGN KEY (loan_id) REFERENCES loan_agreement (loan_id) ON DELETE CASCADE,
    CONSTRAINT fk_agreement_item_inst FOREIGN KEY (instrument_code) REFERENCES instrument (instrument_code)
)~');
END;
/

-- ---------------------------------------------------------------------
-- The promise. The same words as web/js/promise.js (tests/sign.test.mjs
-- compares them). A version that is already here is left alone.
-- ---------------------------------------------------------------------
INSERT INTO loan_terms (terms_version, text_en, text_ms)
SELECT '2027-1',
       'Every instrument on this slip belongs to STSO. I may take it home to practise, and I am fully responsible for it until I return it.' || CHR(10) ||
       'If it is damaged or lost, I must pay for it, based on the price on this slip.' || CHR(10) ||
       'I will bring it back on time, in good condition and with no parts missing.' || CHR(10) ||
       'If STSO asks for it back early, for example to count its stock, I will return it.' || CHR(10) ||
       'I will pay the rental fee on this slip.',
       'Pelajar yang nama tertera pada slip ini diberi kebenaran khas untuk meminjam instrumen milik Kelab Orkestra Simfoni untuk dibawa pulang ke rumah dengan tujuan menjalani latihan. Pelajar tersebut bertanggungjawab sepenuhnya terhadap instrumen yang dipinjam.' || CHR(10) ||
       'Sebarang kerosakan atau kehilangan pada instrumen tersebut adalah tanggungjawab peminjam tersebut dan peminjam MESTI membayar ganti rugi berdasarkan harga yang dipaparkan pada slip ini.' || CHR(10) ||
       'Pelajar yang memulangkan instrumen yang dipinjamkan perlulah memastikan instrumen tersebut dalam keadaan yang baik tanpa sebarang kerosakan atau kehilangan mana-mana bahagian.' || CHR(10) ||
       'Kelab Orkestra Simfoni berhak untuk menarik balik peminjaman instrumen tersebut dan penyerahan balik instrumen untuk tujuan penyemakan stok.' || CHR(10) ||
       'Peminjam dikenakan bayaran sewa yang dipaparkan pada slip ini.'
  FROM dual
 WHERE NOT EXISTS (SELECT 1 FROM loan_terms WHERE terms_version = '2027-1');
COMMIT;

CREATE OR REPLACE PACKAGE stso_sign AS
    -- the promise students sign now (PROMISE.version in web/js/promise.js)
    c_terms      CONSTANT VARCHAR2(12) := '2027-1';
    -- how long a drawing is kept once the loan is over (KEEP_DAYS in web/js/promise.js)
    c_keep_days  CONSTANT PLS_INTEGER  := 90;

    -- 'Y' when the text is a drawing that could be a signature
    FUNCTION drawing_ok (p_signature IN VARCHAR2) RETURN VARCHAR2;

    -- The borrowing form with its signature: both are kept, or neither.
    -- Does not commit. o_error is a plain message, NULL when it worked.
    PROCEDURE sign_request (p_member_id  IN  NUMBER,
                            p_codes      IN  VARCHAR2,
                            p_due        IN  VARCHAR2,
                            p_remark     IN  VARCHAR2,
                            p_terms      IN  VARCHAR2,
                            p_agree      IN  VARCHAR2,
                            p_signature  IN  VARCHAR2,
                            p_typed_name IN  VARCHAR2,
                            o_loan_id    OUT NUMBER,
                            o_due        OUT DATE,
                            o_error      OUT VARCHAR2);

    -- Empties the drawings that are past their time. Does not commit.
    PROCEDURE purge_drawings;

    -- ORDS handlers, used like the api_* functions of stso_auth (13)
    FUNCTION api_request   (p_token IN VARCHAR2, p_codes IN VARCHAR2, p_due_month IN VARCHAR2,
                            p_remark IN VARCHAR2, p_terms IN VARCHAR2, p_agree IN VARCHAR2,
                            p_signature IN VARCHAR2, p_typed_name IN VARCHAR2) RETURN PLS_INTEGER;
    FUNCTION api_signature (p_token IN VARCHAR2, p_loan_id IN VARCHAR2) RETURN PLS_INTEGER;
    PROCEDURE write_result;

    -- Teachers: stso_todo.ajax passes every job starting with sign_ here.
    PROCEDURE teacher_ajax;
END stso_sign;
/

CREATE OR REPLACE PACKAGE BODY stso_sign AS
    c_signin    CONSTANT VARCHAR2(100) := 'Please sign in again.';
    c_must      CONSTANT VARCHAR2(100) := 'Choose your own password first.';
    c_broken    CONSTANT VARCHAR2(100) := 'Something went wrong on the server. Try again in a minute.';
    c_not_here  CONSTANT VARCHAR2(100) := 'You did not sign this request on the website.';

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

    -- Names are compared without caring about case or extra spaces.
    FUNCTION plain_name (p_name IN VARCHAR2) RETURN VARCHAR2 IS
    BEGIN
        RETURN UPPER(TRIM(REGEXP_REPLACE(SUBSTR(p_name, 1, 200), '[[:space:]]+', ' ')));
    END plain_name;

    PROCEDURE sign_request (p_member_id  IN  NUMBER,
                            p_codes      IN  VARCHAR2,
                            p_due        IN  VARCHAR2,
                            p_remark     IN  VARCHAR2,
                            p_terms      IN  VARCHAR2,
                            p_agree      IN  VARCHAR2,
                            p_signature  IN  VARCHAR2,
                            p_typed_name IN  VARCHAR2,
                            o_loan_id    OUT NUMBER,
                            o_due        OUT DATE,
                            o_error      OUT VARCHAR2)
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

        -- 1. The promise and the signature. Without terms it is an old copy of the page.
        IF p_terms IS NULL OR p_terms <> c_terms THEN
            o_error := 'This page is out of date. Refresh it, then sign and send your request again.';
        ELSIF NVL(p_agree, '0') <> '1' THEN
            o_error := 'Tick the box to agree to the promise first.';
        ELSIF p_signature IS NULL AND p_typed_name IS NULL THEN
            o_error := 'Sign in the box first.';
        ELSIF p_signature IS NOT NULL AND drawing_ok(p_signature) <> 'Y' THEN
            o_error := 'That does not look like a signature. Clear it and sign again.';
        ELSIF p_signature IS NULL AND NVL(plain_name(p_typed_name), ' ') <> plain_name(v_name) THEN
            o_error := 'Type your full name exactly as it is on the slip.';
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
                                    signature_path, due_date, fee_rm)
        VALUES (v_loan, c_terms, v_name, v_now, CASE WHEN v_path IS NULL THEN 'Typed' ELSE 'Drawn' END,
                v_path, v_due, v_fee);
        INSERT INTO loan_agreement_item (loan_id, instrument_code, price_rm)
        SELECT li.loan_id, li.instrument_code, i.price_rm
          FROM loan_item li
          JOIN instrument i ON i.instrument_code = li.instrument_code
         WHERE li.loan_id = v_loan;
        o_loan_id := v_loan;
        o_due     := v_due;
    END sign_request;

    PROCEDURE purge_drawings IS
        v_before DATE := TRUNC(stso_auth.now_myt) - c_keep_days;
    BEGIN
        UPDATE loan_agreement a
           SET a.signature_path = NULL,
               a.erased_on      = TRUNC(stso_auth.now_myt)
         WHERE a.signature_path IS NOT NULL
           AND EXISTS (SELECT 1
                         FROM loan l
                        WHERE l.loan_id = a.loan_id
                          AND ((l.status = 'Rejected' AND l.decision_date < v_before)
                            OR (l.status = 'Closed'
                                AND l.decision_date < v_before
                                AND NOT EXISTS (SELECT 1
                                                  FROM loan_item li
                                                 WHERE li.loan_id = l.loan_id
                                                   AND li.return_date >= v_before))));
    END purge_drawings;

    -- The purge must never stop a student from borrowing or a teacher from working.
    PROCEDURE purge_quietly IS
    BEGIN
        purge_drawings;
        COMMIT;
    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK;
    END purge_quietly;

    -- =================================================================
    -- JSON
    -- =================================================================
    -- One signed slip. The student gets it for their own request only
    -- (api_signature checks that), the teachers for any request.
    PROCEDURE write_slip (p_loan_id IN NUMBER) IS
        v_a      loan_agreement%ROWTYPE;
        v_t      loan_terms%ROWTYPE;
        v_items  SYS_REFCURSOR;
    BEGIN
        SELECT * INTO v_a FROM loan_agreement WHERE loan_id = p_loan_id;
        SELECT * INTO v_t FROM loan_terms WHERE terms_version = v_a.terms_version;
        apex_json.write('loan_id', v_a.loan_id);
        apex_json.write('signed_name', v_a.signed_name);
        apex_json.write('signed_at', TO_CHAR(v_a.signed_at, 'YYYY-MM-DD"T"HH24:MI:SS"+08:00"'));
        apex_json.write('how', v_a.signed_how);
        apex_json.write('signature', v_a.signature_path, p_write_null => TRUE);
        apex_json.write('erased_on', TO_CHAR(v_a.erased_on, 'YYYY-MM-DD'), p_write_null => TRUE);
        apex_json.write('due_date', TO_CHAR(v_a.due_date, 'YYYY-MM-DD'));
        apex_json.write('fee_rm', v_a.fee_rm);
        apex_json.open_object('terms');
        apex_json.write('version', v_t.terms_version);
        apex_json.write('en', v_t.text_en);
        apex_json.write('ms', v_t.text_ms);
        apex_json.close_object;
        OPEN v_items FOR
            SELECT instrument_code AS "instrument_code", price_rm AS "price_rm"
              FROM loan_agreement_item
             WHERE loan_id = p_loan_id
             ORDER BY instrument_code;
        apex_json.write('items', v_items);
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
                          p_signature IN VARCHAR2, p_typed_name IN VARCHAR2) RETURN PLS_INTEGER IS
        v_member NUMBER;
    BEGIN
        reset_result('request');
        v_member := signed_in(p_token);
        IF v_member IS NULL THEN
            RETURN g_status;
        END IF;
        sign_request(v_member, p_codes, p_due_month, p_remark, p_terms, p_agree, p_signature, p_typed_name,
                     g_loan, g_due, g_msg);
        IF g_msg IS NULL THEN
            COMMIT;
            g_status := 201;
            purge_quietly;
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
        SELECT MAX(a.loan_id) INTO g_loan
          FROM loan_agreement a
          JOIN loan l ON l.loan_id = a.loan_id
         WHERE a.loan_id = v_loan
           AND l.member_id = v_member;
        g_status := CASE WHEN g_loan IS NULL THEN 404 ELSE 200 END;
        g_msg    := CASE WHEN g_loan IS NULL THEN c_not_here END;
        RETURN g_status;
    EXCEPTION
        WHEN OTHERS THEN    -- read-only: nothing to roll back
            reset_result('signature');
            RETURN g_status;
    END api_signature;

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
            write_slip(g_loan);
        END IF;
        apex_json.write('message', g_msg);
        apex_json.close_object;
    END write_result;

    -- =================================================================
    -- Teachers (APEX app 166554, page 1, Ajax process TODO_ACTION)
    -- =================================================================
    PROCEDURE teacher_ajax IS
        v_user     VARCHAR2(255) := SYS_CONTEXT('APEX$SESSION', 'APP_USER');
        v_job      VARCHAR2(20)  := SUBSTR(apex_application.g_x01, 1, 20);
        v_loan     NUMBER;
        v_n        PLS_INTEGER;
        v_changed  PLS_INTEGER;
        v_class    member.class_name%TYPE;
        v_items    SYS_REFCURSOR;
    BEGIN
        -- the same guard as stso_auth.teacher_ajax
        IF NVL(apex_application.g_flow_id, 0) <> 166554 OR NVL(apex_application.g_flow_step_id, 0) <> 1
           OR v_user IS NULL OR NOT apex_authentication.is_authenticated THEN
            RAISE_APPLICATION_ERROR(-20401, 'Teachers app sign-in required.');
        END IF;
        v_loan := TO_NUMBER(apex_application.g_x02 DEFAULT NULL ON CONVERSION ERROR);

        IF v_job = 'sign_list' THEN
            purge_quietly;
            OPEN v_items FOR
                SELECT a.loan_id AS "loan_id", a.signed_name AS "signed_name", a.signed_how AS "how",
                       TO_CHAR(a.signed_at, 'YYYY-MM-DD HH24:MI') AS "signed_at",
                       a.signature_path AS "signature"
                  FROM loan_agreement a
                  JOIN loan l ON l.loan_id = a.loan_id
                 WHERE l.status IN ('Pending', 'Approved')
                 ORDER BY a.loan_id;
            apex_json.open_object;
            apex_json.write('ok', TRUE);
            apex_json.write('items', v_items);
            apex_json.close_object;
        ELSIF v_job = 'sign_view' THEN
            SELECT COUNT(*) INTO v_n FROM loan_agreement WHERE loan_id = v_loan;
            IF v_n = 0 THEN
                RAISE_APPLICATION_ERROR(-20402, 'This request was not signed on the website.');
            END IF;
            SELECT m.class_name,
                   (SELECT COUNT(*) FROM loan_item li
                     WHERE li.loan_id = l.loan_id
                       AND NOT EXISTS (SELECT 1 FROM loan_agreement_item ai
                                        WHERE ai.loan_id = li.loan_id
                                          AND ai.instrument_code = li.instrument_code))
                   + CASE WHEN l.due_date <> a.due_date THEN 1 ELSE 0 END
              INTO v_class, v_changed
              FROM loan l
              JOIN member m         ON m.member_id = l.member_id
              JOIN loan_agreement a ON a.loan_id = l.loan_id
             WHERE l.loan_id = v_loan;
            apex_json.open_object;
            apex_json.write('ok', TRUE);
            write_slip(v_loan);
            apex_json.write('class_name', v_class);
            apex_json.write('changed', v_changed > 0);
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

    -- The borrowing form, now with the promise and the signature.
    post_handler('me/request', q'[
BEGIN
    :status_code := stso_sign.api_request(:token, :codes, :due_month, :remark,
                                          :terms, :agree, :signature, :typed_name);
    OWA_UTIL.MIME_HEADER('application/json', TRUE);
    stso_sign.write_result;
END;]');

    -- What the signed-in student signed for one of their own requests.
    post_handler('me/signature', q'[
BEGIN
    :status_code := stso_sign.api_signature(:token, :loan_id);
    OWA_UTIL.MIME_HEADER('application/json', TRUE);
    stso_sign.write_result;
END;]');

    COMMIT;
END;
/
