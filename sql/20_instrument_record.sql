-- =====================================================================
-- STSO Inventory & Loan Database
-- 20_instrument_record.sql  (the yearly record of the instruments and their worth)
--
-- The 8 tables know every instrument, its price and its condition. They do not
-- say who paid for it or in which year it came, and a school asks both about its
-- equipment. This script adds that, and the jobs of the Instrument record screen.
--
--   instrument_origin  who paid for an instrument, and the year it came. There is
--                      a line only for instruments that a teacher wrote about.
--   stso_assets        the jobs behind the screen (docs/INSTRUMENT_RECORD.md)
--
-- Outside the 8-table design, and optional: without this script Instrument record
-- says that it needs one more step. No ORDS calls.
--
-- Run after 10_teacher_todo.sql. Safe to re-run: what teachers wrote is kept.
-- Tests: 21_instrument_record_tests.sql.
--
-- Errors: -20701 ... -20705.
-- Dates are Malaysia time: CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24.
-- =====================================================================

DECLARE
    v_n PLS_INTEGER;
BEGIN
    SELECT COUNT(*) INTO v_n FROM user_objects WHERE object_name = 'INSTRUMENT_ORIGIN';
    IF v_n = 0 THEN
        -- came_in is only a year: for most instruments nobody knows the day.
        EXECUTE IMMEDIATE q'~
CREATE TABLE instrument_origin (
    instrument_code  VARCHAR2(20)  NOT NULL,
    paid_by          VARCHAR2(10),
    came_in          NUMBER(4),
    noted_on         DATE          NOT NULL,
    noted_by         VARCHAR2(80)  NOT NULL,
    CONSTRAINT pk_instrument_origin  PRIMARY KEY (instrument_code),
    CONSTRAINT ck_origin_paid_by     CHECK (paid_by IN ('STSO', 'PIBG', 'School', 'Government', 'Gift')),
    CONSTRAINT ck_origin_came_in     CHECK (came_in BETWEEN 1950 AND 2100),
    CONSTRAINT fk_instrument_origin  FOREIGN KEY (instrument_code) REFERENCES instrument (instrument_code) ON DELETE CASCADE
)~';
    END IF;
END;
/

CREATE OR REPLACE PACKAGE stso_assets AS

    -- Writes down who paid for these instruments (codes with commas) and the year they
    -- came. NULL leaves a value as it is, 'None' takes it away. o_count: how many.
    PROCEDURE note_origin (p_codes IN VARCHAR2, p_paid_by IN VARCHAR2, p_year IN VARCHAR2,
                           p_by IN VARCHAR2, o_count OUT PLS_INTEGER);

    -- the jobs asset_list and asset_note of TODO_ACTION, called by stso_todo.ajax
    PROCEDURE teacher_ajax;

END stso_assets;
/

CREATE OR REPLACE PACKAGE BODY stso_assets AS

    PROCEDURE note_origin (p_codes IN VARCHAR2, p_paid_by IN VARCHAR2, p_year IN VARCHAR2,
                           p_by IN VARCHAR2, o_count OUT PLS_INTEGER) IS
        v_today  DATE        := TRUNC(CAST(SYS_EXTRACT_UTC(SYSTIMESTAMP) AS DATE) + 8/24);
        v_last   PLS_INTEGER := EXTRACT(YEAR FROM v_today);
        v_year   NUMBER;
        v_asked  VARCHAR2(40);
        v_code   instrument.instrument_code%TYPE;
    BEGIN
        o_count := 0;
        IF p_paid_by IS NULL AND p_year IS NULL THEN
            RAISE_APPLICATION_ERROR(-20701, 'Choose who paid, or type the year.');
        END IF;
        IF p_paid_by NOT IN ('STSO', 'PIBG', 'School', 'Government', 'Gift', 'None') THEN
            RAISE_APPLICATION_ERROR(-20702, 'Choose who paid from the list.');
        END IF;
        IF p_year <> 'None' THEN
            v_year := CASE WHEN REGEXP_LIKE(p_year, '^[0-9]{4}$') THEN TO_NUMBER(p_year) END;
            IF v_year IS NULL OR v_year NOT BETWEEN 1950 AND v_last THEN
                RAISE_APPLICATION_ERROR(-20703, 'Type the year with four digits, from 1950 to ' || v_last || '.');
            END IF;
        END IF;

        LOOP
            v_asked := TRIM(SUBSTR(REGEXP_SUBSTR(p_codes, '[^,]+', 1, o_count + 1), 1, 40));
            EXIT WHEN v_asked IS NULL;
            BEGIN
                -- The lock lets two teachers who write about the same instrument take turns.
                SELECT instrument_code INTO v_code FROM instrument
                 WHERE UPPER(instrument_code) = UPPER(v_asked) FOR UPDATE;
            EXCEPTION
                WHEN NO_DATA_FOUND THEN
                    RAISE_APPLICATION_ERROR(-20704, v_asked || ' is not in the instrument list. Nothing was saved.');
            END;
            MERGE INTO instrument_origin o
            USING (SELECT v_code AS code FROM dual) n ON (o.instrument_code = n.code)
             WHEN MATCHED THEN UPDATE
              SET o.paid_by  = CASE WHEN p_paid_by IS NULL THEN o.paid_by ELSE NULLIF(p_paid_by, 'None') END,
                  o.came_in  = CASE WHEN p_year IS NULL THEN o.came_in ELSE v_year END,
                  o.noted_on = v_today,
                  o.noted_by = p_by
             WHEN NOT MATCHED THEN INSERT (instrument_code, paid_by, came_in, noted_on, noted_by)
             VALUES (n.code, NULLIF(p_paid_by, 'None'), v_year, v_today, p_by);
            o_count := o_count + 1;
        END LOOP;
        IF o_count = 0 THEN
            RAISE_APPLICATION_ERROR(-20705, 'Tick the instruments first.');
        END IF;
        DELETE FROM instrument_origin WHERE paid_by IS NULL AND came_in IS NULL;
    END note_origin;

    -- ------------------------------------------------------------------
    -- teacher_ajax
    -- ------------------------------------------------------------------
    PROCEDURE teacher_ajax IS
        v_user     VARCHAR2(255) := SYS_CONTEXT('APEX$SESSION', 'APP_USER');
        v_job      VARCHAR2(80)  := SUBSTR(apex_application.g_x01, 1, 20);
        v_teacher  NUMBER;
        v_by       teacher.full_name%TYPE;
        v_msg      VARCHAR2(400);
        v_n        PLS_INTEGER;
        v_cur      SYS_REFCURSOR;
    BEGIN
        -- the same guard as the other teacher_ajax procedures
        IF NVL(apex_application.g_flow_id, 0) <> 166554 OR NVL(apex_application.g_flow_step_id, 0) <> 1
           OR v_user IS NULL OR NOT apex_authentication.is_authenticated THEN
            RAISE_APPLICATION_ERROR(-20705, 'Teachers app sign-in required.');
        END IF;

        IF v_job = 'asset_list' THEN
            apex_json.open_object;
            apex_json.write('ok', TRUE);
            OPEN v_cur FOR
                SELECT i.instrument_code AS "code", s.section_name AS "section", i.brand AS "brand",
                       i.serial_no AS "serial_no", i.price_rm AS "price_rm", i.condition_grade AS "condition",
                       i.remark AS "remark", o.paid_by AS "paid_by", o.came_in AS "came_in"
                  FROM instrument i
                  JOIN section s ON s.section_id = i.section_id
                  LEFT JOIN instrument_origin o ON o.instrument_code = i.instrument_code
                 ORDER BY s.section_name, LENGTH(i.instrument_code), i.instrument_code;
            apex_json.write('items', v_cur);
            apex_json.close_object;

        ELSIF v_job = 'asset_note' THEN
            -- The teacher's name goes on every record, as on the To do list.
            v_teacher := stso_todo.current_teacher;
            IF v_teacher IS NULL THEN
                v_teacher := TO_NUMBER(apex_application.g_x05 DEFAULT NULL ON CONVERSION ERROR);
            END IF;
            SELECT MAX(full_name) INTO v_by FROM teacher WHERE teacher_id = v_teacher;
            IF v_by IS NULL THEN
                RAISE_APPLICATION_ERROR(-20101, 'Choose which teacher you are first.');
            END IF;
            note_origin(apex_application.g_x03, SUBSTR(apex_application.g_x04, 1, 20),
                        SUBSTR(TRIM(apex_application.g_x06), 1, 20), v_by, v_n);
            COMMIT;
            v_msg := 'Saved for ' || CASE WHEN v_n = 1 THEN TRIM(REPLACE(apex_application.g_x03, ',')) ELSE v_n || ' instruments' END || '.';
            apex_json.open_object;
            apex_json.write('ok', TRUE);
            apex_json.write('message', v_msg);
            apex_json.close_object;

        ELSE
            RAISE_APPLICATION_ERROR(-20705, 'Unknown job.');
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

END stso_assets;
/
