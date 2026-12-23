-- Run by tests/oracle/run.sh after every script: Oracle only prints a warning for
-- a package, trigger or view that does not compile, so look for them here.
SET SERVEROUTPUT ON SIZE UNLIMITED FORMAT WRAPPED
DECLARE
    v_n PLS_INTEGER := 0;
BEGIN
    DBMS_UTILITY.COMPILE_SCHEMA(USER, compile_all => FALSE);
    FOR r IN (SELECT object_type, object_name FROM user_objects WHERE status <> 'VALID' ORDER BY 1, 2) LOOP
        v_n := v_n + 1;
        DBMS_OUTPUT.PUT_LINE('FAIL  ' || LOWER(r.object_type) || ' ' || r.object_name || ' does not compile');
        FOR e IN (SELECT line, position, text FROM user_errors
                   WHERE name = r.object_name AND type = r.object_type AND attribute = 'ERROR' ORDER BY sequence) LOOP
            DBMS_OUTPUT.PUT_LINE('      line ' || e.line || ', column ' || e.position || ': ' || e.text);
        END LOOP;
    END LOOP;
    IF v_n = 0 THEN
        DBMS_OUTPUT.PUT_LINE('Everything compiles.');
    END IF;
END;
/
