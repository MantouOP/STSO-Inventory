-- Run by tests/oracle/run.sh when 15, 16, 18, 20, 22, 26 and 28 are not installed yet: the teachers'
-- page asks for their jobs anyway, and has to hear that they are not there.
SET SERVEROUTPUT ON SIZE UNLIMITED FORMAT WRAPPED
DECLARE
    v_ok PLS_INTEGER := 0;
    v_n  PLS_INTEGER := 0;
    v    CLOB;
BEGIN
    stub_session.sign_in('TAN.MEILING@STSO.EXAMPLE.COM');
    apex_application.g_flow_id := 166554;
    apex_application.g_flow_step_id := 1;
    FOR r IN (SELECT COLUMN_VALUE AS job FROM sys.odcivarchar2list('sign_list', 'sign_approve', 'sign_find', 'store_codes', 'club_now', 'asset_list', 'guard_state', 'guard_code', 'mail_list', 'list_start', 'list_save')) LOOP
        apex_application.g_x01 := r.job;
        apex_json.initialize_clob_output;
        stso_todo.ajax;
        v := apex_json.get_clob_output;
        apex_json.free_output;
        v_n := v_n + 1;
        IF v = '{"ok":false,"message":"Unknown job."}' THEN
            v_ok := v_ok + 1;
            DBMS_OUTPUT.PUT_LINE('PASS  ' || r.job || ' says that it is not installed');
        ELSE
            DBMS_OUTPUT.PUT_LINE('FAIL  ' || r.job || ' answers ' || DBMS_LOB.SUBSTR(v, 1000, 1));
        END IF;
    END LOOP;
    -- This one belongs to the list itself, so it is there without any of them.
    apex_application.g_x01 := 'uncollected';
    apex_application.g_x02 := '999999';
    apex_json.initialize_clob_output;
    stso_todo.ajax;
    v := apex_json.get_clob_output;
    apex_json.free_output;
    apex_application.g_x02 := NULL;
    v_n := v_n + 1;
    IF v = '{"ok":false,"message":"That request is not there any more. The list has been refreshed."}' THEN
        v_ok := v_ok + 1;
        DBMS_OUTPUT.PUT_LINE('PASS  uncollected is there');
    ELSE
        DBMS_OUTPUT.PUT_LINE('FAIL  uncollected answers ' || DBMS_LOB.SUBSTR(v, 1000, 1));
    END IF;
    DBMS_OUTPUT.PUT_LINE(CHR(10) || 'Result: ' || v_ok || ' passed, ' || (v_n - v_ok) || ' failed');
END;
/
