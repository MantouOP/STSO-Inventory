-- =====================================================================
-- What ajax_tests.sql, guard_tests.sql and attack_tests.sql share: pressing a
-- button of the teachers' page, sending a form of the website, and looking at the
-- answer. run.sh runs this first; attack_tests.sql, the last one, drops it.
-- APEX and ORDS are stand-ins (stubs.sql). Never run this on oracleapex.com.
-- =====================================================================
CREATE OR REPLACE PACKAGE zt AS
    g_pass  PLS_INTEGER := 0;
    g_fail  PLS_INTEGER := 0;
    g_seen  CLOB;               -- everything that any browser got
    g_quiet BOOLEAN := FALSE;   -- thousands of answers: check each, but do not collect them
    j       CLOB;               -- the last answer

    -- shared by the parts below
    loan    NUMBER;
    code    VARCHAR2(20);
    code2   VARCHAR2(20);
    tok     VARCHAR2(64);
    chk     NUMBER;
    ink     CONSTANT VARCHAR2(200) := 'M10 120L40 60L80 150L120 70L160 140L220 90L300 130';
    ink2    CONSTANT VARCHAR2(200) := 'M20 200L60 40L90 180L140 60L200 170L260 80';   -- the teacher

    PROCEDURE part (p_name IN VARCHAR2);
    PROCEDURE yes  (p_name IN VARCHAR2, p_true IN BOOLEAN);
    PROCEDURE same (p_name IN VARCHAR2, p_is IN VARCHAR2, p_want IN VARCHAR2);

    -- One value of the last answer, for example $.items[0].loan_id
    FUNCTION  val  (p_path IN VARCHAR2) RETURN VARCHAR2;
    -- A button of the teachers' page: x01 to x09
    PROCEDURE ajax (p1 IN VARCHAR2, p2 IN VARCHAR2 DEFAULT NULL, p3 IN VARCHAR2 DEFAULT NULL, p4 IN VARCHAR2 DEFAULT NULL,
                    p5 IN VARCHAR2 DEFAULT NULL, p6 IN VARCHAR2 DEFAULT NULL, p7 IN VARCHAR2 DEFAULT NULL,
                    p8 IN VARCHAR2 DEFAULT NULL, p9 IN VARCHAR2 DEFAULT NULL);
    -- One field of the next form, and sending it
    PROCEDURE field (p_name IN VARCHAR2, p_value IN VARCHAR2);
    PROCEDURE post  (p_route IN VARCHAR2, p_status IN PLS_INTEGER);
    PROCEDURE show  (p_name IN VARCHAR2);
    -- Sends the form and only gives the status
    FUNCTION  send  (p_route IN VARCHAR2) RETURN PLS_INTEGER;
    -- The member or teacher whose IC number, phone number or address is in this text, or NULL
    FUNCTION  private_in (p_text IN CLOB) RETURN VARCHAR2;
    -- A login for a member, made by the teacher and used by the student: tok
    PROCEDURE student (p_member IN NUMBER, p_email IN VARCHAR2);
END zt;
/
CREATE OR REPLACE PACKAGE BODY zt AS
    PROCEDURE part (p_name IN VARCHAR2) IS
    BEGIN
        DBMS_OUTPUT.PUT_LINE(CHR(10) || '--- ' || p_name || ' ---');
    END part;

    PROCEDURE yes (p_name IN VARCHAR2, p_true IN BOOLEAN) IS
    BEGIN
        IF p_true THEN
            g_pass := g_pass + 1;
            DBMS_OUTPUT.PUT_LINE('PASS  ' || p_name);
        ELSE
            g_fail := g_fail + 1;
            DBMS_OUTPUT.PUT_LINE('FAIL  ' || p_name || '  Last answer: ' || DBMS_LOB.SUBSTR(j, 1500, 1));
        END IF;
    END yes;

    PROCEDURE same (p_name IN VARCHAR2, p_is IN VARCHAR2, p_want IN VARCHAR2) IS
    BEGIN
        IF p_is = p_want OR (p_is IS NULL AND p_want IS NULL) THEN
            yes(p_name, TRUE);
        ELSE
            yes(p_name || '  (got "' || p_is || '", wanted "' || p_want || '")', FALSE);
        END IF;
    END same;

    FUNCTION val (p_path IN VARCHAR2) RETURN VARCHAR2 IS
        v VARCHAR2(4000);
    BEGIN
        EXECUTE IMMEDIATE 'SELECT JSON_VALUE(:j, ''' || p_path || ''' RETURNING '
                          || CASE WHEN p_path LIKE '%.size()' THEN 'NUMBER' ELSE 'VARCHAR2(4000)' END || ') FROM dual' INTO v USING j;
        RETURN v;
    END val;

    PROCEDURE keep IS
        v_json PLS_INTEGER;
    BEGIN
        SELECT COUNT(*) INTO v_json FROM dual WHERE j IS JSON (STRICT WITH UNIQUE KEYS);
        IF v_json = 0 THEN
            RAISE_APPLICATION_ERROR(-20999, 'not JSON: ' || DBMS_LOB.SUBSTR(j, 1000, 1));
        END IF;
        IF NOT g_quiet THEN
            g_seen := g_seen || j;
        END IF;
    END keep;

    PROCEDURE ajax (p1 IN VARCHAR2, p2 IN VARCHAR2 DEFAULT NULL, p3 IN VARCHAR2 DEFAULT NULL, p4 IN VARCHAR2 DEFAULT NULL,
                    p5 IN VARCHAR2 DEFAULT NULL, p6 IN VARCHAR2 DEFAULT NULL, p7 IN VARCHAR2 DEFAULT NULL,
                    p8 IN VARCHAR2 DEFAULT NULL, p9 IN VARCHAR2 DEFAULT NULL) IS
    BEGIN
        apex_application.g_x01 := p1;
        apex_application.g_x02 := p2;
        apex_application.g_x03 := p3;
        apex_application.g_x04 := p4;
        apex_application.g_x05 := p5;
        apex_application.g_x06 := p6;
        apex_application.g_x07 := p7;
        apex_application.g_x08 := p8;
        apex_application.g_x09 := p9;
        apex_json.initialize_clob_output;
        stso_todo.ajax;
        j := apex_json.get_clob_output;
        apex_json.free_output;
        keep;
    END ajax;

    PROCEDURE field (p_name IN VARCHAR2, p_value IN VARCHAR2) IS
    BEGIN
        stub_http.g_form(p_name) := p_value;
    END field;

    PROCEDURE post (p_route IN VARCHAR2, p_status IN PLS_INTEGER) IS
    BEGIN
        stub_http.post(p_route);
        j := stub_http.g_body;
        keep;
        same('POST ' || p_route || ' answers ' || p_status, stub_http.g_status, p_status);
        same('  and says ok = ' || CASE WHEN p_status < 300 THEN 'true' ELSE 'false' END,
             val('$.ok'), CASE WHEN p_status < 300 THEN 'true' ELSE 'false' END);
    END post;

    FUNCTION send (p_route IN VARCHAR2) RETURN PLS_INTEGER IS
    BEGIN
        stub_http.post(p_route);
        j := stub_http.g_body;
        keep;
        RETURN stub_http.g_status;
    END send;

    FUNCTION private_in (p_text IN CLOB) RETURN VARCHAR2 IS
    BEGIN
        FOR r IN (SELECT full_name, ic_no, phone_no, address FROM member
                  UNION ALL SELECT full_name, NULL, phone_no, NULL FROM teacher) LOOP
            IF INSTR(p_text, r.ic_no) > 0 OR INSTR(p_text, REPLACE(r.ic_no, '-')) > 0
               OR INSTR(p_text, r.phone_no) > 0 OR INSTR(p_text, r.address) > 0 THEN
                RETURN r.full_name;
            END IF;
        END LOOP;
        RETURN NULL;
    END private_in;

    PROCEDURE show (p_name IN VARCHAR2) IS
    BEGIN
        DBMS_OUTPUT.PUT_LINE('JSON ' || p_name || ' ' || DBMS_LOB.SUBSTR(j, 32000, 1));
    END show;

    PROCEDURE student (p_member IN NUMBER, p_email IN VARCHAR2) IS
        v_temp VARCHAR2(20);
    BEGIN
        ajax('login_create', p_member, p_email);
        v_temp := val('$.slip.temp_password');
        same('a login for member ' || p_member, val('$.slip.email'), p_email);
        field('email', UPPER(p_email));
        field('password', LOWER(v_temp));
        field('remember', '1');
        post('auth/login', 200);
        tok := val('$.token');
        field('token', tok);
        post('me/data', 403);
        field('token', tok);
        field('old', v_temp);
        field('new', 'cello strings 9');
        post('auth/change-password', 200);
        tok := val('$.token');
    END student;
END zt;
/
