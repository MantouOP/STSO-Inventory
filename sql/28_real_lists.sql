-- =====================================================================
-- STSO Inventory & Loan Database
-- 28_real_lists.sql  (students and instruments from STSO's own lists)
--
-- The 8 tables want an IC number and a phone number from every student, and the
-- record pages take one student or one instrument at a time. STSO's own borrowing
-- form only asks for a name and a class, and its lists are in Excel. This script
--
--   * makes the IC number and the phone number of a member optional. What is there
--     stays, and so do the checks: a number that somebody types still has to look right.
--   * adds stso_lists, the jobs behind the screen "Add a list": a teacher copies a list
--     in Excel, pastes it, sees what becomes of every row, and then adds the new ones
--     in one go (docs/REAL_LISTS.md).
--
-- Outside the 8-table design, and optional: without this script Add a list says that
-- it needs one more step. No ORDS calls.
--
-- Run after 10_teacher_todo.sql. Safe to re-run. Tests: 29_real_lists_tests.sql.
-- 30_remove_samples.sql takes the made-up people out of the database first.
--
-- Errors: -20901 ... -20906.
-- =====================================================================

DECLARE
    v_n PLS_INTEGER := 0;
BEGIN
    FOR c IN (SELECT column_name
                FROM user_tab_columns
               WHERE table_name = 'MEMBER' AND column_name IN ('IC_NO', 'PHONE_NO') AND nullable = 'N') LOOP
        EXECUTE IMMEDIATE 'ALTER TABLE member MODIFY (' || c.column_name || ' NULL)';
        v_n := v_n + 1;
    END LOOP;
    IF v_n > 0 THEN
        DBMS_OUTPUT.PUT_LINE('A member needs no IC number and no phone number any more.');
        BEGIN
            DBMS_UTILITY.COMPILE_SCHEMA(SYS_CONTEXT('USERENV', 'CURRENT_SCHEMA'), compile_all => FALSE);   -- what reads these columns, now instead of at the next click
        EXCEPTION
            WHEN OTHERS THEN NULL;   -- Oracle does it by itself later
        END;
    END IF;
END;
/

CREATE OR REPLACE PACKAGE stso_lists AS

    c_most  CONSTANT PLS_INTEGER := 500;   -- rows at once

    -- What becomes of one row of a list. state:
    --   new    it is added
    --   there  the database has it already, or it stands on this list twice
    --   look   a student with this name is in another class: nothing happens
    --   bad    it cannot be read
    -- why says it in words, when there is something to say. {7} in it means row 7 of
    -- the same list: the screen knows which line of the Excel file that is.
    TYPE t_line IS RECORD (
        state            VARCHAR2(5),
        why              VARCHAR2(300),
        full_name        member.full_name%TYPE,
        class_name       member.class_name%TYPE,
        section_id       section.section_id%TYPE,
        instrument_code  instrument.instrument_code%TYPE,
        brand            instrument.brand%TYPE,
        serial_no        instrument.serial_no%TYPE,
        price_rm         instrument.price_rm%TYPE,
        condition_grade  instrument.condition_grade%TYPE,
        remark           instrument.remark%TYPE
    );
    TYPE t_lines IS TABLE OF t_line INDEX BY PLS_INTEGER;

    -- Looks at a list and changes nothing. p_kind is 'students' or 'instruments',
    -- p_rows a JSON array with one array for each row, p_count how many rows there are:
    --   students     [name, class, section]
    --   instruments  [code, section, brand, serial number, price, condition, remark]
    FUNCTION judge (p_kind IN VARCHAR2, p_rows IN CLOB, p_count IN NUMBER) RETURN t_lines;

    -- Adds the rows that are new: all of them, or none. p_new is how many the teacher
    -- saw before pressing the button; another number means that something changed since.
    -- Does not commit.
    PROCEDURE add_new (p_kind IN VARCHAR2, p_rows IN CLOB, p_count IN NUMBER, p_new IN NUMBER, o_added OUT PLS_INTEGER);

    -- the jobs list_start, list_check and list_save of TODO_ACTION, called by stso_todo.ajax
    PROCEDURE teacher_ajax;

END stso_lists;
/

CREATE OR REPLACE PACKAGE BODY stso_lists AS

    TYPE t_words IS TABLE OF VARCHAR2(400) INDEX BY VARCHAR2(400);
    TYPE t_ids   IS TABLE OF NUMBER        INDEX BY VARCHAR2(400);

    -- What a brand says when the list has none. The column cannot be empty.
    c_no_brand  CONSTANT VARCHAR2(20) := 'Not known';

    c_broken    CONSTANT VARCHAR2(80) := 'The list did not arrive in one piece. Paste it again.';

    -- Only for comparing: "Siti Aisyah bte. Ali" and "SITI  AISYAH BTE ALI" are one student,
    -- "5 Bestari" and "5BESTARI" one class, "Double Bass" and "double-bass" one section.
    FUNCTION plain (p_text IN VARCHAR2) RETURN VARCHAR2 IS
        c_signs CONSTANT VARCHAR2(100) := ' .,;:''"`()/\@_-' || UNISTR('\2018\2019\201C\201D\2013\2014\00A0');
    BEGIN
        RETURN NVL(SUBSTRB(TRANSLATE(UPPER(p_text), '*' || c_signs, '*'), 1, 400), '?');
    END plain;

    -- Only for comparing: "Violin 01", "VIOLIN-1" and "violin1" are one instrument. "1-2" and "12" are two.
    FUNCTION plain_code (p_code IN VARCHAR2) RETURN VARCHAR2 IS
        v VARCHAR2(400) := REGEXP_REPLACE(UPPER(SUBSTRB(p_code, 1, 100)), '[ ._/-]+', '-');
    BEGIN
        v := REGEXP_REPLACE(v, '([^0-9])-', '\1');
        v := REGEXP_REPLACE(v, '-([^0-9]|$)', '\1');
        RETURN NVL(REGEXP_REPLACE(v, '(^|[^0-9])0+([0-9])', '\1\2'), '?');
    END plain_code;

    -- A cell as it is kept: clean text, and nothing for "-", "n/a" and "tiada".
    FUNCTION cell (p_text IN VARCHAR2) RETURN VARCHAR2 IS
        v VARCHAR2(1600) := stso_secure.plain_text(p_text, 400);
    BEGIN
        RETURN CASE WHEN UPPER(v) IN ('-', '--', UNISTR('\2013'), UNISTR('\2014'), 'N/A', 'NA', 'NIL', 'NONE', 'NULL', 'TIADA') THEN NULL ELSE v END;
    END cell;

    FUNCTION judge (p_kind IN VARCHAR2, p_rows IN CLOB, p_count IN NUMBER) RETURN t_lines IS
        v_lines     t_lines;
        v_one       t_line;
        v_empty     t_line;
        v_sections  t_ids;     -- its name -> its number
        v_there     t_words;   -- a student or a code -> what the database has, or {7} for row 7 of this list
        v_names     t_words;   -- a name -> the class
        v_serials   t_words;   -- a serial number -> the code, or {7}

        -- Sets v_one for one student
        PROCEDURE one_student (p_n IN PLS_INTEGER, p_name IN VARCHAR2, p_class IN VARCHAR2, p_section IN VARCHAR2) IS
            v_key VARCHAR2(810) := plain(p_name) || '|' || plain(p_class);
        BEGIN
            v_one.why := CASE
                WHEN p_name IS NULL THEN 'There is no name.'
                -- an IC or phone number, an email, a formula, a class, the numbers in front of the names
                WHEN REGEXP_LIKE(p_name, '[0-9]{4}|[^ ]@[^ ]+[.][A-Za-z]{2}|^[=+#0-9-]|^[0-9 .,/()-]+$') OR LENGTH(plain(p_name)) < 2 THEN 'This is not a name.'
                WHEN LENGTHB(p_name) > 80 THEN 'The name is too long.'
                WHEN p_class IS NULL THEN 'There is no class.'
                WHEN REGEXP_LIKE(p_class, '[0-9]{5}|@|^[=+#-]') THEN 'This is not a class.'
                WHEN LENGTHB(p_class) > 20 THEN 'The class is too long.'
                WHEN p_section IS NULL THEN 'There is no section.'
                WHEN NOT v_sections.EXISTS(plain(p_section)) THEN 'There is no section ' || SUBSTR(p_section, 1, 40) || '.'
            END;
            IF v_one.why IS NOT NULL THEN
                v_one.state := 'bad';
            ELSIF v_there.EXISTS(v_key) THEN
                v_one.state := 'there';
                v_one.why := CASE
                    WHEN v_there(v_key) LIKE '{%' THEN 'The same student is on line ' || v_there(v_key) || '.'
                    WHEN plain(v_there(v_key)) <> plain(p_section) THEN 'Is here in the section ' || v_there(v_key) || '.'
                END;
            ELSIF v_names.EXISTS(plain(p_name)) THEN
                v_one.state := 'look';
                v_one.why := 'Somebody with this name is in ' || v_names(plain(p_name)) || ' already.';
            ELSE
                v_one.state      := 'new';
                v_one.full_name  := p_name;
                v_one.class_name := p_class;
                v_one.section_id := v_sections(plain(p_section));
                v_there(v_key)   := '{' || p_n || '}';
            END IF;
        END one_student;

        -- Sets v_one for one instrument
        PROCEDURE one_instrument (p_n IN PLS_INTEGER, p_code IN VARCHAR2, p_section IN VARCHAR2, p_brand IN VARCHAR2, p_serial IN VARCHAR2,
                                  p_price IN VARCHAR2, p_condition IN VARCHAR2, p_remark IN VARCHAR2) IS
            v_key     VARCHAR2(400) := plain_code(p_code);
            v_serial  VARCHAR2(400) := SUBSTRB(UPPER(p_serial), 1, 400);
            v_is      VARCHAR2(400) := SUBSTRB(NVL(p_brand, c_no_brand), 1, 100) || CASE WHEN p_serial IS NOT NULL THEN ', ' || SUBSTRB(p_serial, 1, 100) END;
        BEGIN
            v_one.why := CASE
                WHEN p_code IS NULL THEN 'There is no code.'
                WHEN NOT REGEXP_LIKE(p_code, '^[A-Za-z0-9][A-Za-z0-9 ._/-]*$') THEN 'A code has only letters, numbers, spaces and - . / _'
                WHEN LENGTHB(p_code) > 20 THEN 'The code is too long.'
                WHEN p_section IS NULL THEN 'There is no section.'
                WHEN NOT v_sections.EXISTS(plain(p_section)) THEN 'There is no section ' || SUBSTR(p_section, 1, 40) || '.'
                WHEN LENGTHB(p_brand) > 40 THEN 'The brand is too long.'
                WHEN LENGTHB(p_serial) > 40 THEN 'The serial number is too long.'
                WHEN LENGTHB(p_remark) > 200 THEN 'The remark is too long.'
                WHEN p_price IS NULL THEN 'There is no price.'
                WHEN NOT REGEXP_LIKE(p_price, '^[0-9]{1,7}([.][0-9]{1,2})?$') THEN 'The price is not a number.'
                WHEN REGEXP_LIKE(p_price, '^[0.]+$') THEN 'The price is 0.'
                WHEN NVL(p_condition, 'Good') NOT IN ('Good', 'Fair', 'Damaged', 'Written Off') THEN 'The condition is not Good, Fair, Damaged or Written Off.'
            END;
            IF v_one.why IS NOT NULL THEN
                v_one.state := 'bad';
            ELSIF v_there.EXISTS(v_key) AND v_there(v_key) LIKE '{%' THEN
                v_one.state := 'bad';
                v_one.why := 'The same code is on line ' || v_there(v_key) || '.';
            ELSIF v_there.EXISTS(v_key) THEN
                v_one.state := 'there';
                v_one.why := CASE WHEN plain(v_there(v_key)) <> plain(v_is) THEN 'Is here as ' || v_there(v_key) || '.' END;
            ELSIF p_serial IS NOT NULL AND v_serials.EXISTS(v_serial) THEN
                v_one.state := 'bad';
                v_one.why := CASE
                    WHEN v_serials(v_serial) LIKE '{%' THEN 'The same serial number is on line ' || v_serials(v_serial) || '.'
                    ELSE 'The serial number belongs to ' || v_serials(v_serial) || '.'
                END;
            ELSE
                v_one.state           := 'new';
                v_one.instrument_code := p_code;
                v_one.section_id      := v_sections(plain(p_section));
                v_one.brand           := NVL(p_brand, c_no_brand);
                v_one.serial_no       := p_serial;
                v_one.price_rm        := TO_NUMBER(p_price, '9999999D99', 'NLS_NUMERIC_CHARACTERS=''.,''');
                v_one.condition_grade := NVL(p_condition, 'Good');
                v_one.remark          := p_remark;
                v_there(v_key)        := '{' || p_n || '}';
                IF p_serial IS NOT NULL THEN
                    v_serials(v_serial) := '{' || p_n || '}';
                END IF;
            END IF;
        END one_instrument;
    BEGIN
        IF p_kind IS NULL OR p_kind NOT IN ('students', 'instruments') THEN
            RAISE_APPLICATION_ERROR(-20901, 'Choose students or instruments first.');
        END IF;
        IF p_count > c_most THEN
            RAISE_APPLICATION_ERROR(-20902, 'That is too much at once. Paste at most ' || c_most || ' lines, and the rest afterwards.');
        END IF;

        FOR s IN (SELECT section_id, section_name FROM section) LOOP
            v_sections(plain(s.section_name)) := s.section_id;
        END LOOP;
        IF p_kind = 'students' THEN
            FOR m IN (SELECT m.full_name, m.class_name, s.section_name FROM member m JOIN section s ON s.section_id = m.section_id) LOOP
                v_there(plain(m.full_name) || '|' || plain(m.class_name)) := m.section_name;
                v_names(plain(m.full_name)) := m.class_name;
            END LOOP;
        ELSE
            FOR i IN (SELECT instrument_code, brand, serial_no FROM instrument) LOOP
                v_there(plain_code(i.instrument_code)) := i.brand || CASE WHEN i.serial_no IS NOT NULL THEN ', ' || i.serial_no END;
                IF i.serial_no IS NOT NULL THEN
                    v_serials(UPPER(i.serial_no)) := i.instrument_code;
                END IF;
            END LOOP;
        END IF;

        FOR r IN (SELECT f.n, f.c1, f.c2, f.c3, f.c4, f.c5, f.c6, f.c7
                    FROM JSON_TABLE(p_rows, '$[*]'
                             COLUMNS (n  FOR ORDINALITY,
                                      c1 VARCHAR2(4000) PATH '$[0]',
                                      c2 VARCHAR2(4000) PATH '$[1]',
                                      c3 VARCHAR2(4000) PATH '$[2]',
                                      c4 VARCHAR2(4000) PATH '$[3]',
                                      c5 VARCHAR2(4000) PATH '$[4]',
                                      c6 VARCHAR2(4000) PATH '$[5]',
                                      c7 VARCHAR2(4000) PATH '$[6]')) f
                   ORDER BY f.n) LOOP
            EXIT WHEN r.n > c_most;
            v_one := v_empty;
            IF p_kind = 'students' THEN
                one_student(r.n, cell(r.c1), cell(r.c2), cell(r.c3));
            ELSE
                one_instrument(r.n, cell(r.c1), cell(r.c2), cell(r.c3), cell(r.c4), cell(r.c5), cell(r.c6), cell(r.c7));
            END IF;
            v_lines(r.n) := v_one;
        END LOOP;
        -- A list that lost its end on the way must not look like a short one.
        IF v_lines.COUNT = 0 OR v_lines.COUNT <> NVL(p_count, 0) THEN
            RAISE_APPLICATION_ERROR(-20903, c_broken);
        END IF;
        RETURN v_lines;
    EXCEPTION
        WHEN OTHERS THEN
            IF SQLCODE BETWEEN -40699 AND -40400 THEN   -- no JSON: cut off in the middle of a row
                RAISE_APPLICATION_ERROR(-20903, c_broken);
            END IF;
            RAISE;
    END judge;

    PROCEDURE add_new (p_kind IN VARCHAR2, p_rows IN CLOB, p_count IN NUMBER, p_new IN NUMBER, o_added OUT PLS_INTEGER) IS
        v_lines  t_lines;
        v_n      PLS_INTEGER := 0;
    BEGIN
        o_added := 0;
        -- One list at a time. Somebody who saves the same list at this moment waits here,
        -- and then finds the rows of the first one in the table.
        FOR s IN (SELECT section_id FROM section ORDER BY section_id FOR UPDATE) LOOP
            NULL;
        END LOOP;
        v_lines := judge(p_kind, p_rows, p_count);
        FOR i IN 1 .. v_lines.COUNT LOOP
            IF v_lines(i).state = 'new' THEN
                v_n := v_n + 1;
            END IF;
        END LOOP;
        IF v_n <> NVL(p_new, -1) THEN
            RAISE_APPLICATION_ERROR(-20904, 'Something changed in the meantime, so nothing was added. Look at the list again.');
        END IF;
        IF v_n = 0 THEN
            RAISE_APPLICATION_ERROR(-20905, 'There is nothing new on this list.');
        END IF;
        FOR i IN 1 .. v_lines.COUNT LOOP
            IF v_lines(i).state = 'new' AND p_kind = 'students' THEN
                INSERT INTO member (full_name, class_name, section_id)
                VALUES (v_lines(i).full_name, v_lines(i).class_name, v_lines(i).section_id);
                o_added := o_added + 1;
            ELSIF v_lines(i).state = 'new' THEN
                INSERT INTO instrument (instrument_code, section_id, brand, serial_no, price_rm, condition_grade, remark)
                VALUES (v_lines(i).instrument_code, v_lines(i).section_id, v_lines(i).brand, v_lines(i).serial_no,
                        v_lines(i).price_rm, v_lines(i).condition_grade, v_lines(i).remark);
                o_added := o_added + 1;
            END IF;
        END LOOP;
    END add_new;

    -- ------------------------------------------------------------------
    -- teacher_ajax. x02 students or instruments, x03 x07 x08 x09 the rows (each a piece of
    -- the JSON array, cut between two rows and without the brackets), x06 how many rows,
    -- x04 how many new ones the teacher saw.
    -- ------------------------------------------------------------------
    PROCEDURE teacher_ajax IS
        v_user   VARCHAR2(255) := SYS_CONTEXT('APEX$SESSION', 'APP_USER');
        v_job    VARCHAR2(80)  := SUBSTR(apex_application.g_x01, 1, 20);
        v_kind   VARCHAR2(80)  := SUBSTR(apex_application.g_x02, 1, 20);
        v_count  NUMBER := TO_NUMBER(apex_application.g_x06 DEFAULT NULL ON CONVERSION ERROR);
        v_rows   CLOB;
        v_lines  t_lines;
        v_msg    VARCHAR2(400);
        v_n      PLS_INTEGER := 0;
        v_m      PLS_INTEGER := 0;

        PROCEDURE piece (p_text IN VARCHAR2) IS
        BEGIN
            IF p_text IS NOT NULL THEN
                v_rows := v_rows || CASE WHEN v_rows IS NULL THEN '[' ELSE ',' END || p_text;
            END IF;
        END piece;

        FUNCTION all_rows RETURN CLOB IS
        BEGIN
            v_rows := NULL;
            piece(apex_application.g_x03);
            piece(apex_application.g_x07);
            piece(apex_application.g_x08);
            piece(apex_application.g_x09);
            RETURN v_rows || ']';
        END all_rows;
    BEGIN
        -- the same guard as the other teacher_ajax procedures
        IF NVL(apex_application.g_flow_id, 0) <> 166554 OR NVL(apex_application.g_flow_step_id, 0) <> 1
           OR v_user IS NULL OR NOT apex_authentication.is_authenticated THEN
            RAISE_APPLICATION_ERROR(-20906, 'Teachers app sign-in required.');
        END IF;

        IF v_job = 'list_start' THEN
            SELECT COUNT(*) INTO v_n FROM member;
            SELECT COUNT(*) INTO v_m FROM instrument;
            apex_json.open_object;
            apex_json.write('ok', TRUE);
            apex_json.write('students', v_n);
            apex_json.write('instruments', v_m);
            apex_json.open_array('sections');
            FOR s IN (SELECT section_name FROM section ORDER BY section_name) LOOP
                apex_json.write(s.section_name);
            END LOOP;
            apex_json.close_array;
            apex_json.close_object;

        ELSIF v_job = 'list_check' THEN
            v_lines := judge(v_kind, all_rows, v_count);
            apex_json.open_object;
            apex_json.write('ok', TRUE);
            apex_json.open_array('rows');   -- only those that are not added
            FOR i IN 1 .. v_lines.COUNT LOOP
                IF v_lines(i).state = 'new' THEN
                    v_n := v_n + 1;
                ELSE
                    apex_json.open_object;
                    apex_json.write('n', i);
                    apex_json.write('state', v_lines(i).state);
                    apex_json.write('why', v_lines(i).why);
                    apex_json.close_object;
                END IF;
            END LOOP;
            apex_json.close_array;
            apex_json.write('new', v_n);
            apex_json.close_object;

        ELSIF v_job = 'list_save' THEN
            add_new(v_kind, all_rows, v_count, TO_NUMBER(apex_application.g_x04 DEFAULT NULL ON CONVERSION ERROR), v_n);
            COMMIT;
            v_msg := v_n || ' ' || CASE WHEN v_n = 1 THEN RTRIM(v_kind, 's') ELSE v_kind END || ' added.';
            apex_json.open_object;
            apex_json.write('ok', TRUE);
            apex_json.write('message', v_msg);
            apex_json.write('added', v_n);
            apex_json.close_object;

        ELSE
            RAISE_APPLICATION_ERROR(-20906, 'Unknown job.');
        END IF;
    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK;
            v_msg := stso_todo.friendly(SQLCODE, SQLERRM);
            apex_json.open_object;
            apex_json.write('ok', FALSE);
            apex_json.write('message', v_msg);
            apex_json.close_object;
    END teacher_ajax;

END stso_lists;
/
