-- Run by tests/oracle/run.sh after sql/00_drop_all.sql: nothing of STSO may be
-- left, only the stand-ins of stubs.sql.
SET SERVEROUTPUT ON SIZE UNLIMITED FORMAT WRAPPED
DECLARE
    v_n PLS_INTEGER := 0;
BEGIN
    FOR r IN (SELECT object_type, object_name FROM user_objects
               WHERE object_name NOT LIKE 'APEX\_%' ESCAPE '\' AND object_name NOT LIKE 'STUB\_%' ESCAPE '\'
                 AND object_name NOT IN ('OWA_UTIL', 'ORDS', 'V') AND object_name NOT LIKE 'USER\_ORDS\_%' ESCAPE '\'
                 AND object_type NOT IN ('INDEX', 'SEQUENCE', 'LOB')
              UNION ALL
              SELECT 'INDEX', index_name FROM user_indexes WHERE table_name NOT LIKE 'USER\_ORDS\_%' ESCAPE '\' AND table_name NOT LIKE 'STUB\_%' ESCAPE '\' AND table_name NOT LIKE 'APEX\_%' ESCAPE '\'
              UNION ALL
              SELECT 'RECYCLE BIN', original_name FROM user_recyclebin) LOOP
        v_n := v_n + 1;
        DBMS_OUTPUT.PUT_LINE('FAIL  00_drop_all.sql leaves ' || LOWER(r.object_type) || ' ' || r.object_name);
    END LOOP;
    IF v_n = 0 THEN
        DBMS_OUTPUT.PUT_LINE('PASS  00_drop_all.sql removes everything');
    END IF;
    DBMS_OUTPUT.PUT_LINE(CHR(10) || 'Result: ' || CASE v_n WHEN 0 THEN 1 ELSE 0 END || ' passed, ' || v_n || ' failed');
END;
/
