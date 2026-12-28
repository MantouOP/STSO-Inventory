-- =====================================================================
-- Stand-ins for the parts of APEX and ORDS that the scripts in sql/ call,
-- so that they can run on a plain Oracle Database in GitHub Actions
-- (tests/oracle/run.sh). Never run this on oracleapex.com: the real ones
-- are there.
--
--   stub_session         who is signed in to the teachers' app, and in which APEX session
--   apex_application     the values an Ajax request carries (g_x01 ... g_x09)
--   apex_authentication, apex_escape, owa_util
--   apex_json            the same overloads as the real one. Stricter: it
--                        refuses JSON that is not closed properly.
--   ords, user_ords_*    keeps the modules, routes and handlers in tables.
--                        Defining a module twice is an error here, because on
--                        oracleapex.com it can deadlock (AGENTS.md invariant 4).
--   stub_http            sends a form to a handler, or asks one, the way ORDS does
--   apex_applications    one line about app 166554, for 25_security_check.sql and 26_emails.sql,
--                        and the other views of APEX that 25 reads. The app is as README.md says
--   apex_mail, apex_util keeps an email in STUB_MAIL instead of sending it. Like the real one it
--                        refuses when it does not know the workspace. apex_mail_queue and
--                        apex_mail_log are what a test says about the way of an email.
--   v                    the address to sign out
-- =====================================================================

CREATE OR REPLACE PACKAGE stub_session AS
    PROCEDURE sign_in  (p_user IN VARCHAR2, p_session IN VARCHAR2 DEFAULT '1001', p_app IN VARCHAR2 DEFAULT '166554');
    PROCEDURE sign_out;
END stub_session;
/
CREATE OR REPLACE PACKAGE BODY stub_session AS
    PROCEDURE sign_in (p_user IN VARCHAR2, p_session IN VARCHAR2 DEFAULT '1001', p_app IN VARCHAR2 DEFAULT '166554') IS
    BEGIN
        DBMS_SESSION.SET_CONTEXT('APEX$SESSION', 'APP_USER', p_user);
        DBMS_SESSION.SET_CONTEXT('APEX$SESSION', 'APP_SESSION', p_session);
        DBMS_SESSION.SET_CONTEXT('APEX$SESSION', 'APP_ID', p_app);
    END sign_in;

    PROCEDURE sign_out IS
    BEGIN
        DBMS_SESSION.CLEAR_CONTEXT('APEX$SESSION', attribute => 'APP_USER');
        DBMS_SESSION.CLEAR_CONTEXT('APEX$SESSION', attribute => 'APP_SESSION');
        DBMS_SESSION.CLEAR_CONTEXT('APEX$SESSION', attribute => 'APP_ID');
    END sign_out;
END stub_session;
/

-- The built-in values of a page. Only the address to sign out is asked for.
CREATE OR REPLACE FUNCTION v (p_item IN VARCHAR2) RETURN VARCHAR2 IS
BEGIN
    RETURN CASE p_item WHEN 'LOGOUT_URL' THEN '/ords/apex_authentication.logout?p_app_id=166554' END;
END v;
/

CREATE OR REPLACE PACKAGE apex_application AS
    g_flow_id       NUMBER;
    g_flow_step_id  NUMBER;
    g_x01           VARCHAR2(32767);
    g_x02           VARCHAR2(32767);
    g_x03           VARCHAR2(32767);
    g_x04           VARCHAR2(32767);
    g_x05           VARCHAR2(32767);
    g_x06           VARCHAR2(32767);
    g_x07           VARCHAR2(32767);
    g_x08           VARCHAR2(32767);
    g_x09           VARCHAR2(32767);
END apex_application;
/

CREATE OR REPLACE PACKAGE apex_authentication AS
    FUNCTION is_authenticated RETURN BOOLEAN;
END apex_authentication;
/
CREATE OR REPLACE PACKAGE BODY apex_authentication AS
    FUNCTION is_authenticated RETURN BOOLEAN IS
    BEGIN
        RETURN SYS_CONTEXT('APEX$SESSION', 'APP_USER') IS NOT NULL;
    END is_authenticated;
END apex_authentication;
/

CREATE OR REPLACE PACKAGE apex_escape AS
    FUNCTION html (p_string IN VARCHAR2) RETURN VARCHAR2;
END apex_escape;
/
CREATE OR REPLACE PACKAGE BODY apex_escape AS
    FUNCTION html (p_string IN VARCHAR2) RETURN VARCHAR2 IS
    BEGIN
        RETURN REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(p_string,
                   '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;'), '''', '&#x27;'), '/', '&#x2F;');
    END html;
END apex_escape;
/

CREATE OR REPLACE PACKAGE owa_util AS
    g_mime VARCHAR2(200);
    PROCEDURE mime_header (ccontent_type IN VARCHAR2 DEFAULT 'text/html', bclose_header IN BOOLEAN DEFAULT TRUE,
                           ccharset IN VARCHAR2 DEFAULT 'MaGiC_KeY');
END owa_util;
/
CREATE OR REPLACE PACKAGE BODY owa_util AS
    PROCEDURE mime_header (ccontent_type IN VARCHAR2 DEFAULT 'text/html', bclose_header IN BOOLEAN DEFAULT TRUE,
                           ccharset IN VARCHAR2 DEFAULT 'MaGiC_KeY') IS
    BEGIN
        g_mime := ccontent_type;
    END mime_header;
END owa_util;
/

CREATE OR REPLACE PACKAGE apex_json AS
    PROCEDURE initialize_clob_output (p_dur IN PLS_INTEGER DEFAULT 10, p_cache IN BOOLEAN DEFAULT TRUE,
                                      p_indent IN PLS_INTEGER DEFAULT NULL);
    FUNCTION  get_clob_output RETURN CLOB;
    PROCEDURE free_output;

    PROCEDURE open_object (p_name IN VARCHAR2 DEFAULT NULL);
    PROCEDURE close_object;
    PROCEDURE open_array (p_name IN VARCHAR2 DEFAULT NULL);
    PROCEDURE close_array;

    PROCEDURE write (p_value IN VARCHAR2);
    PROCEDURE write (p_value IN CLOB);
    PROCEDURE write (p_value IN NUMBER);
    PROCEDURE write (p_value IN DATE, p_format IN VARCHAR2 DEFAULT 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
    PROCEDURE write (p_value IN BOOLEAN);
    PROCEDURE write (p_cursor IN OUT NOCOPY SYS_REFCURSOR);

    -- Without p_write_null an empty value is left out.
    PROCEDURE write (p_name IN VARCHAR2, p_value IN VARCHAR2, p_write_null IN BOOLEAN DEFAULT FALSE);
    PROCEDURE write (p_name IN VARCHAR2, p_value IN CLOB, p_write_null IN BOOLEAN DEFAULT FALSE);
    PROCEDURE write (p_name IN VARCHAR2, p_value IN NUMBER, p_write_null IN BOOLEAN DEFAULT FALSE);
    PROCEDURE write (p_name IN VARCHAR2, p_value IN DATE, p_format IN VARCHAR2 DEFAULT 'YYYY-MM-DD"T"HH24:MI:SS"Z"',
                     p_write_null IN BOOLEAN DEFAULT FALSE);
    PROCEDURE write (p_name IN VARCHAR2, p_value IN BOOLEAN, p_write_null IN BOOLEAN DEFAULT FALSE);
    -- One object for each row. Empty columns are left out.
    PROCEDURE write (p_name IN VARCHAR2, p_cursor IN OUT NOCOPY SYS_REFCURSOR);
END apex_json;
/
CREATE OR REPLACE PACKAGE BODY apex_json AS
    TYPE t_flags IS TABLE OF BOOLEAN INDEX BY PLS_INTEGER;
    g_out    CLOB;
    g_open   VARCHAR2(200);   -- what is open now: O for an object, A for an array
    g_comma  t_flags;         -- does this level have something in it already?

    PROCEDURE put (p IN VARCHAR2) IS
    BEGIN
        IF g_out IS NULL THEN
            DBMS_LOB.CREATETEMPORARY(g_out, TRUE);
        END IF;
        IF p IS NOT NULL THEN
            DBMS_LOB.WRITEAPPEND(g_out, LENGTH2(p), p);   -- a CLOB counts an emoji as two
        END IF;
    END put;

    FUNCTION escaped (p IN VARCHAR2) RETURN VARCHAR2 IS
        v VARCHAR2(32767) := REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(p,
                   '\', '\\'), '"', '\"'), '/', '\/'), CHR(10), '\n'), CHR(13), '\r'), CHR(9), '\t');
    BEGIN
        FOR i IN 0 .. 31 LOOP   -- the other control characters
            IF INSTR(v, CHR(i)) > 0 THEN
                v := REPLACE(v, CHR(i), '\u00' || TO_CHAR(i, 'FM0x'));
            END IF;
        END LOOP;
        RETURN v;
    END escaped;

    -- The comma before a value, and its name when there is one
    PROCEDURE next_value (p_name IN VARCHAR2) IS
        v_level PLS_INTEGER := NVL(LENGTH(g_open), 0);
        v_in    VARCHAR2(1) := SUBSTR(g_open, -1);
    BEGIN
        IF v_level = 0 THEN
            IF g_out IS NOT NULL AND DBMS_LOB.GETLENGTH(g_out) > 0 THEN
                RAISE_APPLICATION_ERROR(-20900, 'apex_json: a second value after the first one was closed');
            ELSIF p_name IS NOT NULL THEN
                RAISE_APPLICATION_ERROR(-20900, 'apex_json: "' || p_name || '" is not in an object');
            END IF;
            RETURN;
        END IF;
        IF v_in = 'O' AND p_name IS NULL THEN
            RAISE_APPLICATION_ERROR(-20900, 'apex_json: a value without a name in an object');
        ELSIF v_in = 'A' AND p_name IS NOT NULL THEN
            RAISE_APPLICATION_ERROR(-20900, 'apex_json: "' || p_name || '" in an array');
        END IF;
        IF g_comma.EXISTS(v_level) AND g_comma(v_level) THEN
            put(',');
        END IF;
        g_comma(v_level) := TRUE;
        IF p_name IS NOT NULL THEN
            put('"' || escaped(p_name) || '":');
        END IF;
    END next_value;

    PROCEDURE open_level (p_kind IN VARCHAR2, p_name IN VARCHAR2) IS
    BEGIN
        next_value(p_name);
        put(CASE p_kind WHEN 'O' THEN '{' ELSE '[' END);
        g_open := g_open || p_kind;
        g_comma(LENGTH(g_open)) := FALSE;
    END open_level;

    PROCEDURE close_level (p_kind IN VARCHAR2) IS
    BEGIN
        IF NVL(SUBSTR(g_open, -1), '-') <> p_kind THEN
            RAISE_APPLICATION_ERROR(-20900, 'apex_json: closes what is not open');
        END IF;
        put(CASE p_kind WHEN 'O' THEN '}' ELSE ']' END);
        g_open := SUBSTR(g_open, 1, LENGTH(g_open) - 1);
    END close_level;

    PROCEDURE initialize_clob_output (p_dur IN PLS_INTEGER DEFAULT 10, p_cache IN BOOLEAN DEFAULT TRUE,
                                      p_indent IN PLS_INTEGER DEFAULT NULL) IS
    BEGIN
        free_output;
    END initialize_clob_output;

    FUNCTION get_clob_output RETURN CLOB IS
    BEGIN
        IF g_open IS NOT NULL THEN
            RAISE_APPLICATION_ERROR(-20900, 'apex_json: not everything was closed');
        END IF;
        RETURN g_out;
    END get_clob_output;

    PROCEDURE free_output IS
    BEGIN
        g_out  := NULL;
        g_open := NULL;
        g_comma.DELETE;
    END free_output;

    PROCEDURE open_object (p_name IN VARCHAR2 DEFAULT NULL) IS BEGIN open_level('O', p_name); END open_object;
    PROCEDURE close_object IS BEGIN close_level('O'); END close_object;
    PROCEDURE open_array (p_name IN VARCHAR2 DEFAULT NULL) IS BEGIN open_level('A', p_name); END open_array;
    PROCEDURE close_array IS BEGIN close_level('A'); END close_array;

    -- p_text is finished JSON, or NULL for an empty value
    PROCEDURE value_of (p_name IN VARCHAR2, p_text IN VARCHAR2, p_write_null IN BOOLEAN) IS
    BEGIN
        IF p_text IS NULL AND NOT p_write_null THEN
            RETURN;
        END IF;
        next_value(p_name);
        put(NVL(p_text, 'null'));
    END value_of;

    FUNCTION text_json (p IN VARCHAR2) RETURN VARCHAR2 IS
    BEGIN
        RETURN CASE WHEN p IS NOT NULL THEN '"' || escaped(p) || '"' END;
    END text_json;

    FUNCTION number_json (p IN NUMBER) RETURN VARCHAR2 IS
        v VARCHAR2(60) := TO_CHAR(p, 'TM9', 'NLS_NUMERIC_CHARACTERS=''.,''');
    BEGIN
        RETURN CASE WHEN v LIKE '.%' THEN '0' || v WHEN v LIKE '-.%' THEN '-0' || SUBSTR(v, 2) ELSE v END;
    END number_json;

    FUNCTION boolean_json (p IN BOOLEAN) RETURN VARCHAR2 IS
    BEGIN
        RETURN CASE WHEN p THEN 'true' WHEN NOT p THEN 'false' END;
    END boolean_json;

    PROCEDURE clob_of (p_name IN VARCHAR2, p_value IN CLOB, p_write_null IN BOOLEAN) IS
        v_at PLS_INTEGER := 1;
    BEGIN
        IF p_value IS NULL OR DBMS_LOB.GETLENGTH(p_value) = 0 THEN
            value_of(p_name, NULL, p_write_null);
            RETURN;
        END IF;
        next_value(p_name);
        put('"');
        WHILE v_at <= DBMS_LOB.GETLENGTH(p_value) LOOP
            put(escaped(DBMS_LOB.SUBSTR(p_value, 4000, v_at)));
            v_at := v_at + 4000;
        END LOOP;
        put('"');
    END clob_of;

    PROCEDURE rows_of (p_name IN VARCHAR2, p_cursor IN OUT NOCOPY SYS_REFCURSOR) IS
        v_cur   INTEGER := DBMS_SQL.TO_CURSOR_NUMBER(p_cursor);
        v_n     INTEGER;
        v_cols  DBMS_SQL.DESC_TAB2;
        v_text  VARCHAR2(32767);
        v_num   NUMBER;
        v_date  DATE;
        v_clob  CLOB;
    BEGIN
        DBMS_SQL.DESCRIBE_COLUMNS2(v_cur, v_n, v_cols);
        FOR c IN 1 .. v_n LOOP
            CASE v_cols(c).col_type
                WHEN 2   THEN DBMS_SQL.DEFINE_COLUMN(v_cur, c, v_num);
                WHEN 12  THEN DBMS_SQL.DEFINE_COLUMN(v_cur, c, v_date);
                WHEN 112 THEN DBMS_SQL.DEFINE_COLUMN(v_cur, c, v_clob);
                ELSE DBMS_SQL.DEFINE_COLUMN(v_cur, c, v_text, 32767);
            END CASE;
        END LOOP;
        open_array(p_name);
        WHILE DBMS_SQL.FETCH_ROWS(v_cur) > 0 LOOP
            open_object;
            FOR c IN 1 .. v_n LOOP
                CASE v_cols(c).col_type
                    WHEN 2 THEN
                        DBMS_SQL.COLUMN_VALUE(v_cur, c, v_num);
                        value_of(v_cols(c).col_name, number_json(v_num), FALSE);
                    WHEN 12 THEN
                        DBMS_SQL.COLUMN_VALUE(v_cur, c, v_date);
                        value_of(v_cols(c).col_name, text_json(TO_CHAR(v_date, 'YYYY-MM-DD"T"HH24:MI:SS"Z"')), FALSE);
                    WHEN 112 THEN
                        DBMS_SQL.COLUMN_VALUE(v_cur, c, v_clob);
                        clob_of(v_cols(c).col_name, v_clob, FALSE);
                    ELSE
                        DBMS_SQL.COLUMN_VALUE(v_cur, c, v_text);
                        value_of(v_cols(c).col_name, text_json(v_text), FALSE);
                END CASE;
            END LOOP;
            close_object;
        END LOOP;
        close_array;
        DBMS_SQL.CLOSE_CURSOR(v_cur);
    END rows_of;

    PROCEDURE write (p_value IN VARCHAR2) IS BEGIN value_of(NULL, text_json(p_value), TRUE); END write;
    PROCEDURE write (p_value IN CLOB) IS BEGIN clob_of(NULL, p_value, TRUE); END write;
    PROCEDURE write (p_value IN NUMBER) IS BEGIN value_of(NULL, number_json(p_value), TRUE); END write;
    PROCEDURE write (p_value IN DATE, p_format IN VARCHAR2 DEFAULT 'YYYY-MM-DD"T"HH24:MI:SS"Z"') IS
    BEGIN value_of(NULL, text_json(TO_CHAR(p_value, p_format)), TRUE); END write;
    PROCEDURE write (p_value IN BOOLEAN) IS BEGIN value_of(NULL, boolean_json(p_value), TRUE); END write;
    PROCEDURE write (p_cursor IN OUT NOCOPY SYS_REFCURSOR) IS BEGIN rows_of(NULL, p_cursor); END write;

    PROCEDURE write (p_name IN VARCHAR2, p_value IN VARCHAR2, p_write_null IN BOOLEAN DEFAULT FALSE) IS
    BEGIN value_of(p_name, text_json(p_value), p_write_null); END write;
    PROCEDURE write (p_name IN VARCHAR2, p_value IN CLOB, p_write_null IN BOOLEAN DEFAULT FALSE) IS
    BEGIN clob_of(p_name, p_value, p_write_null); END write;
    PROCEDURE write (p_name IN VARCHAR2, p_value IN NUMBER, p_write_null IN BOOLEAN DEFAULT FALSE) IS
    BEGIN value_of(p_name, number_json(p_value), p_write_null); END write;
    PROCEDURE write (p_name IN VARCHAR2, p_value IN DATE, p_format IN VARCHAR2 DEFAULT 'YYYY-MM-DD"T"HH24:MI:SS"Z"',
                     p_write_null IN BOOLEAN DEFAULT FALSE) IS
    BEGIN value_of(p_name, text_json(TO_CHAR(p_value, p_format)), p_write_null); END write;
    PROCEDURE write (p_name IN VARCHAR2, p_value IN BOOLEAN, p_write_null IN BOOLEAN DEFAULT FALSE) IS
    BEGIN value_of(p_name, boolean_json(p_value), p_write_null); END write;
    PROCEDURE write (p_name IN VARCHAR2, p_cursor IN OUT NOCOPY SYS_REFCURSOR) IS
    BEGIN rows_of(p_name, p_cursor); END write;
END apex_json;
/

-- The two views the scripts read, as tables, and the handlers
CREATE TABLE user_ords_modules (
    id    NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name  VARCHAR2(255) NOT NULL UNIQUE,
    origins_allowed VARCHAR2(4000)
);
CREATE TABLE user_ords_templates (
    id            NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    module_id     NUMBER NOT NULL REFERENCES user_ords_modules (id),
    uri_template  VARCHAR2(600) NOT NULL,
    UNIQUE (module_id, uri_template)
);
CREATE TABLE user_ords_handlers (
    template_id  NUMBER NOT NULL REFERENCES user_ords_templates (id),
    method       VARCHAR2(10) NOT NULL,
    source_type  VARCHAR2(60) NOT NULL,
    source       CLOB NOT NULL,
    PRIMARY KEY (template_id, method)
);

CREATE OR REPLACE PACKAGE ords AS
    source_type_plsql           CONSTANT VARCHAR2(30) := 'plsql/block';
    source_type_collection_feed CONSTANT VARCHAR2(30) := 'json/collection';

    PROCEDURE define_module   (p_module_name IN VARCHAR2, p_base_path IN VARCHAR2, p_items_per_page IN NUMBER DEFAULT 25,
                               p_status IN VARCHAR2 DEFAULT 'PUBLISHED', p_comments IN VARCHAR2 DEFAULT NULL);
    PROCEDURE define_template (p_module_name IN VARCHAR2, p_pattern IN VARCHAR2);
    PROCEDURE define_handler  (p_module_name IN VARCHAR2, p_pattern IN VARCHAR2, p_method IN VARCHAR2 DEFAULT 'GET',
                               p_source_type IN VARCHAR2 DEFAULT 'json/collection', p_source IN CLOB,
                               p_items_per_page IN NUMBER DEFAULT NULL);
    PROCEDURE set_module_origins_allowed (p_module_name IN VARCHAR2, p_origins_allowed IN VARCHAR2);
END ords;
/
CREATE OR REPLACE PACKAGE BODY ords AS
    PROCEDURE define_module (p_module_name IN VARCHAR2, p_base_path IN VARCHAR2, p_items_per_page IN NUMBER DEFAULT 25,
                             p_status IN VARCHAR2 DEFAULT 'PUBLISHED', p_comments IN VARCHAR2 DEFAULT NULL) IS
    BEGIN
        INSERT INTO user_ords_modules (name) VALUES (p_module_name);
    END define_module;

    PROCEDURE define_template (p_module_name IN VARCHAR2, p_pattern IN VARCHAR2) IS
    BEGIN
        INSERT INTO user_ords_templates (module_id, uri_template)
        SELECT id, p_pattern FROM user_ords_modules WHERE name = p_module_name;
        IF SQL%ROWCOUNT <> 1 THEN
            RAISE_APPLICATION_ERROR(-20901, 'ords: no module ' || p_module_name);
        END IF;
    END define_template;

    PROCEDURE define_handler (p_module_name IN VARCHAR2, p_pattern IN VARCHAR2, p_method IN VARCHAR2 DEFAULT 'GET',
                              p_source_type IN VARCHAR2 DEFAULT 'json/collection', p_source IN CLOB,
                              p_items_per_page IN NUMBER DEFAULT NULL) IS
        v_id NUMBER;
    BEGIN
        SELECT MAX(t.id) INTO v_id
          FROM user_ords_templates t
          JOIN user_ords_modules m ON m.id = t.module_id
         WHERE m.name = p_module_name
           AND t.uri_template = p_pattern;
        IF v_id IS NULL THEN
            RAISE_APPLICATION_ERROR(-20901, 'ords: no route ' || p_pattern);
        END IF;
        DELETE FROM user_ords_handlers WHERE template_id = v_id AND method = p_method;
        INSERT INTO user_ords_handlers (template_id, method, source_type, source)
        VALUES (v_id, p_method, p_source_type, p_source);
    END define_handler;

    PROCEDURE set_module_origins_allowed (p_module_name IN VARCHAR2, p_origins_allowed IN VARCHAR2) IS
    BEGIN
        UPDATE user_ords_modules SET origins_allowed = p_origins_allowed WHERE name = p_module_name;
        IF SQL%ROWCOUNT <> 1 THEN
            RAISE_APPLICATION_ERROR(-20901, 'ords: no module ' || p_module_name);
        END IF;
    END set_module_origins_allowed;
END ords;
/

-- What 25_security_check.sql reads about the teachers' app. On oracleapex.com these are
-- views of APEX. The settings here are the ones that README.md asks for, in the words of
-- APEX 26.2. The files of the app are not here: settings_tests.sql puts them in.
CREATE TABLE apex_applications (
    application_id                NUMBER,
    application_name              VARCHAR2(255),
    authorization_scheme          VARCHAR2(255),
    rejoin_existing_sessions      VARCHAR2(255),
    deep_linking                  VARCHAR2(255),
    maximum_session_life_seconds  NUMBER,
    maximum_session_idle_seconds  NUMBER,
    browser_cache                 VARCHAR2(255),
    browser_frame                 VARCHAR2(255),
    session_state_protection      VARCHAR2(255),
    workspace_id                  NUMBER,
    authorize_public_pages        VARCHAR2(255),
    html_escaping_mode            VARCHAR2(255),
    runtime_api_usage             VARCHAR2(255),
    css_file_urls                 VARCHAR2(4000),
    javascript_file_urls          VARCHAR2(4000)
);
INSERT INTO apex_applications
VALUES (166554, 'STSO Inventory', 'Second sign-in step', 'Disabled', 'Disabled', 28800, 3600, 'Disabled', 'Deny', 'Enabled', 4200,
        'No', 'Extended', NULL, '#APP_FILES#stso#MIN#.css', '#APP_FILES#stso-theme.js' || CHR(13) || CHR(10) || '#APP_FILES#stso-teachers.js');
CREATE TABLE apex_application_authorization (
    application_id             NUMBER,
    authorization_scheme_name  VARCHAR2(255),
    scheme_type                VARCHAR2(255),
    attribute_01               VARCHAR2(4000),   -- empty in 26.2, where the code stands in the next one
    attributes                 CLOB,
    error_message              VARCHAR2(4000),
    caching                    VARCHAR2(255)
);
INSERT INTO apex_application_authorization
VALUES (166554, 'Second sign-in step', 'PL/SQL Function Returning Boolean', NULL, '{"plsql_function_body":"RETURN stso_guard.page_allowed(:APP_PAGE_ID);"}',
        'Open the first page and type your sign-in code.', 'Once per page view');
CREATE TABLE apex_application_static_files (application_id NUMBER, file_name VARCHAR2(255), file_content BLOB);
CREATE TABLE apex_application_page_regions (application_id NUMBER, page_id NUMBER, region_name VARCHAR2(255), html_dom_id VARCHAR2(255), region_source CLOB);
INSERT INTO apex_application_page_regions VALUES (166554, 1, 'To do', 'todo', 'RETURN stso_todo.render;');
CREATE TABLE apex_application_page_proc (application_id NUMBER, page_id NUMBER, process_name VARCHAR2(255), process_point_code VARCHAR2(255), process_source CLOB);
INSERT INTO apex_application_page_proc VALUES (166554, 1, 'TODO_ACTION', 'ON_DEMAND', 'stso_todo.ajax;');
CREATE TABLE apex_application_page_items (application_id NUMBER, page_id NUMBER, item_name VARCHAR2(255), is_required VARCHAR2(255));
INSERT INTO apex_application_page_items VALUES (166554, 5, 'P5_FULL_NAME', 'Yes');
INSERT INTO apex_application_page_items VALUES (166554, 5, 'P5_IC_NO', 'No');
INSERT INTO apex_application_page_items VALUES (166554, 5, 'P5_PHONE_NO', 'No');
CREATE TABLE apex_application_pages (application_id NUMBER, page_id NUMBER, page_requires_authentication VARCHAR2(255));
INSERT INTO apex_application_pages VALUES (166554, 1, 'Yes');
INSERT INTO apex_application_pages VALUES (166554, 5, 'Yes');
INSERT INTO apex_application_pages VALUES (166554, 9999, 'No');
CREATE TABLE apex_workspace_apex_users (user_name VARCHAR2(255), is_admin VARCHAR2(255), is_application_developer VARCHAR2(255));
INSERT INTO apex_workspace_apex_users VALUES ('ZT_MAKER', 'Yes', 'Yes');
INSERT INTO apex_workspace_apex_users VALUES ('ZT_SECOND', 'No', 'Yes');
INSERT INTO apex_workspace_apex_users VALUES ('ZT_TEACHER', 'No', 'No');
COMMIT;

CREATE TABLE stub_mail (
    mail_id    NUMBER GENERATED ALWAYS AS IDENTITY,
    workspace  NUMBER,
    mail_to    VARCHAR2(4000),
    mail_from  VARCHAR2(4000),
    reply_to   VARCHAR2(4000),
    subject    VARCHAR2(4000),
    body       CLOB,
    html       CLOB
);
CREATE TABLE apex_mail_queue (id NUMBER, mail_send_error VARCHAR2(4000));
CREATE TABLE apex_mail_log   (mail_id NUMBER, mail_send_error VARCHAR2(4000));

CREATE OR REPLACE PACKAGE apex_util AS
    g_workspace NUMBER;
    PROCEDURE set_security_group_id (p_security_group_id IN NUMBER);
    FUNCTION  get_email (p_username IN VARCHAR2) RETURN VARCHAR2;
END apex_util;
/
CREATE OR REPLACE PACKAGE BODY apex_util AS
    PROCEDURE set_security_group_id (p_security_group_id IN NUMBER) IS
    BEGIN
        g_workspace := p_security_group_id;
    END set_security_group_id;

    FUNCTION get_email (p_username IN VARCHAR2) RETURN VARCHAR2 IS
    BEGIN
        RETURN CASE WHEN p_username LIKE '%@%' THEN LOWER(p_username) END;
    END get_email;
END apex_util;
/

CREATE OR REPLACE PACKAGE apex_mail AS
    g_refuse VARCHAR2(400);   -- what the next emails meet instead of being taken, or NULL
    FUNCTION send (p_to IN VARCHAR2, p_from IN VARCHAR2, p_body IN VARCHAR2, p_body_html IN VARCHAR2 DEFAULT NULL, p_subj IN VARCHAR2 DEFAULT NULL,
                   p_cc IN VARCHAR2 DEFAULT NULL, p_bcc IN VARCHAR2 DEFAULT NULL, p_replyto IN VARCHAR2 DEFAULT NULL) RETURN NUMBER;
    FUNCTION send (p_to IN VARCHAR2, p_from IN VARCHAR2, p_body IN CLOB, p_body_html IN CLOB DEFAULT NULL, p_subj IN VARCHAR2 DEFAULT NULL,
                   p_cc IN VARCHAR2 DEFAULT NULL, p_bcc IN VARCHAR2 DEFAULT NULL, p_replyto IN VARCHAR2 DEFAULT NULL) RETURN NUMBER;
END apex_mail;
/
CREATE OR REPLACE PACKAGE BODY apex_mail AS
    FUNCTION send (p_to IN VARCHAR2, p_from IN VARCHAR2, p_body IN CLOB, p_body_html IN CLOB DEFAULT NULL, p_subj IN VARCHAR2 DEFAULT NULL,
                   p_cc IN VARCHAR2 DEFAULT NULL, p_bcc IN VARCHAR2 DEFAULT NULL, p_replyto IN VARCHAR2 DEFAULT NULL) RETURN NUMBER IS
        v_id NUMBER;
    BEGIN
        IF SYS_CONTEXT('APEX$SESSION', 'APP_SESSION') IS NULL AND apex_util.g_workspace IS NULL THEN
            RAISE_APPLICATION_ERROR(-20001, 'This procedure must be invoked from within an application session.');
        ELSIF g_refuse IS NOT NULL THEN
            RAISE_APPLICATION_ERROR(-20022, g_refuse);
        ELSIF p_to IS NULL OR p_from IS NULL OR p_body IS NULL OR p_cc IS NOT NULL OR p_bcc IS NOT NULL THEN
            RAISE_APPLICATION_ERROR(-20901, 'apex_mail: to, from and body are needed, and nobody else gets a copy');
        ELSIF REGEXP_LIKE(p_to || p_from || p_subj || p_replyto, '[[:cntrl:]]') THEN
            RAISE_APPLICATION_ERROR(-20901, 'apex_mail: a new line in the head of an email');
        END IF;
        INSERT INTO stub_mail (workspace, mail_to, mail_from, reply_to, subject, body, html)
        VALUES (CASE WHEN SYS_CONTEXT('APEX$SESSION', 'APP_SESSION') IS NULL THEN apex_util.g_workspace ELSE 4200 END,
                p_to, p_from, p_replyto, p_subj, p_body, p_body_html)
        RETURNING mail_id INTO v_id;
        INSERT INTO apex_mail_queue (id) VALUES (v_id);
        RETURN v_id;
    END send;

    FUNCTION send (p_to IN VARCHAR2, p_from IN VARCHAR2, p_body IN VARCHAR2, p_body_html IN VARCHAR2 DEFAULT NULL, p_subj IN VARCHAR2 DEFAULT NULL,
                   p_cc IN VARCHAR2 DEFAULT NULL, p_bcc IN VARCHAR2 DEFAULT NULL, p_replyto IN VARCHAR2 DEFAULT NULL) RETURN NUMBER IS
    BEGIN
        RETURN send(p_to => p_to, p_from => p_from, p_body => TO_CLOB(p_body), p_body_html => TO_CLOB(p_body_html), p_subj => p_subj,
                    p_cc => p_cc, p_bcc => p_bcc, p_replyto => p_replyto);
    END send;
END apex_mail;
/

CREATE OR REPLACE PACKAGE stub_http AS
    TYPE t_form IS TABLE OF VARCHAR2(32767) INDEX BY VARCHAR2(60);
    g_form    t_form;        -- the fields of the next form
    g_status  PLS_INTEGER;   -- the answer
    g_body    CLOB;

    PROCEDURE post (p_route IN VARCHAR2);        -- then g_form is empty again
    PROCEDURE get  (p_route IN VARCHAR2);        -- a GET route that is PL/SQL
    FUNCTION  get_rows (p_route IN VARCHAR2) RETURN CLOB;
END stub_http;
/
CREATE OR REPLACE PACKAGE BODY stub_http AS
    FUNCTION source_of (p_route IN VARCHAR2, p_method IN VARCHAR2) RETURN VARCHAR2 IS
        v CLOB;
    BEGIN
        SELECT h.source INTO v
          FROM user_ords_handlers h
          JOIN user_ords_templates t ON t.id = h.template_id
         WHERE t.uri_template = p_route
           AND h.method = p_method;
        RETURN DBMS_LOB.SUBSTR(v, 32767, 1);
    EXCEPTION
        WHEN NO_DATA_FOUND THEN
            RAISE_APPLICATION_ERROR(-20901, 'no ' || p_method || ' handler for ' || p_route);
    END source_of;

    PROCEDURE send (p_route IN VARCHAR2, p_method IN VARCHAR2) IS
        c_name    CONSTANT VARCHAR2(30) := ':[a-z_][a-z0-9_]*';
        e_no_bind EXCEPTION;
        PRAGMA EXCEPTION_INIT(e_no_bind, -1006);
        v_src     VARCHAR2(32767) := source_of(p_route, p_method);
        v_cur     INTEGER := DBMS_SQL.OPEN_CURSOR;
        v_name    VARCHAR2(60);
        v_n       INTEGER;
        v_number  NUMBER;          -- empty, like a field that was not sent
        v_text    VARCHAR2(1);
        v_answers BOOLEAN := FALSE;
    BEGIN
        DBMS_SQL.PARSE(v_cur, v_src, DBMS_SQL.NATIVE);
        FOR i IN 1 .. REGEXP_COUNT(v_src, c_name, 1, 'i') LOOP
            v_name := LOWER(SUBSTR(REGEXP_SUBSTR(v_src, c_name, 1, i, 'i'), 2));
            BEGIN
                IF v_name = 'status_code' THEN
                    DBMS_SQL.BIND_VARIABLE(v_cur, v_name, v_number);
                    v_answers := TRUE;
                ELSIF g_form.EXISTS(v_name) THEN
                    DBMS_SQL.BIND_VARIABLE(v_cur, v_name, g_form(v_name), 32767);
                ELSE
                    DBMS_SQL.BIND_VARIABLE(v_cur, v_name, v_text, 32767);
                END IF;
            EXCEPTION
                WHEN e_no_bind THEN NULL;   -- the :MI in 'HH24:MI' is not a field
            END;
        END LOOP;
        owa_util.g_mime := NULL;
        g_status := NULL;
        apex_json.initialize_clob_output;
        v_n := DBMS_SQL.EXECUTE(v_cur);
        IF v_answers THEN
            DBMS_SQL.VARIABLE_VALUE(v_cur, 'status_code', g_status);
        END IF;
        g_status := NVL(g_status, 200);   -- as ORDS does
        DBMS_SQL.CLOSE_CURSOR(v_cur);
        g_body := apex_json.get_clob_output;
        apex_json.free_output;
        g_form.DELETE;
        IF NVL(owa_util.g_mime, '-') <> 'application/json' THEN
            RAISE_APPLICATION_ERROR(-20902, p_route || ' does not say that its answer is JSON');
        END IF;
    END send;

    PROCEDURE post (p_route IN VARCHAR2) IS BEGIN send(p_route, 'POST'); END post;
    PROCEDURE get  (p_route IN VARCHAR2) IS BEGIN send(p_route, 'GET'); END get;

    FUNCTION get_rows (p_route IN VARCHAR2) RETURN CLOB IS
        v_rows SYS_REFCURSOR;
        v_out  CLOB;
    BEGIN
        apex_json.initialize_clob_output;
        OPEN v_rows FOR source_of(p_route, 'GET');
        apex_json.write(v_rows);
        v_out := apex_json.get_clob_output;
        apex_json.free_output;
        RETURN v_out;
    END get_rows;
END stub_http;
/
