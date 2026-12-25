-- =====================================================================
-- STSO Inventory & Loan Database
-- 24_close_old_routes.sql  (closes the routes of the website before the student login)
--
-- The website in web/ signs every student in and only uses auth/* and me/*
-- (13_student_login.sql, 15_loan_signature.sql). The version before it used the ten
-- routes of 09_rest_api.sql and 12_payment_proofs.sql, which nothing needs any more.
-- This closes them: they answer 410 ("gone") and ask to refresh the page.
--
-- RUN THIS ONLY WHEN the new website is live and students have signed in on it. It
-- refuses while nobody has. A week after the switch is a good moment.
--
-- It also ends every committee session and deletes the committee PINs, which the new
-- website has no use for.
--
-- The routes are kept, only what they answer changes (AGENTS.md: deleting routes on
-- oracleapex.com can deadlock). Running 09 or 12 again leaves them closed.
-- To open them again: set c_close to FALSE below, run this file, then 09, then 12, and
-- give the committee new PINs.
--
-- ORDS calls, so not in the test scripts. Safe to re-run.
-- =====================================================================

DECLARE
    c_close  CONSTANT BOOLEAN := TRUE;

    -- 09 and 12 look for the words in the first comment before they change a route.
    c_closed CONSTANT VARCHAR2(1000) := q'[
BEGIN
    -- closed by 24_close_old_routes.sql
    :status_code := 410;
    OWA_UTIL.MIME_HEADER('application/json', TRUE);
    APEX_JSON.OPEN_OBJECT;
    APEX_JSON.WRITE('ok', FALSE);
    APEX_JSON.WRITE('message', 'This page is out of date. Refresh it, then sign in with your school email.');
    APEX_JSON.CLOSE_OBJECT;
END;]';
    c_waiting CONSTANT VARCHAR2(1000) := REPLACE(c_closed, 'closed by 24_close_old_routes.sql', 'open again when 09 and 12 were run');

    v_n PLS_INTEGER;

    PROCEDURE set_route (p_method IN VARCHAR2, p_route IN VARCHAR2) IS
        v_found PLS_INTEGER;
    BEGIN
        SELECT COUNT(*) INTO v_found
          FROM user_ords_templates t
          JOIN user_ords_modules m ON m.id = t.module_id
         WHERE m.name = 'stso.api' AND t.uri_template = p_route;
        IF v_found = 0 THEN
            ORDS.DEFINE_TEMPLATE(p_module_name => 'stso.api', p_pattern => p_route);
        END IF;
        ORDS.DEFINE_HANDLER(
            p_module_name => 'stso.api',
            p_pattern     => p_route,
            p_method      => p_method,
            p_source_type => ORDS.source_type_plsql,
            p_source      => CASE WHEN c_close THEN c_closed ELSE c_waiting END);
    END set_route;
BEGIN
    IF c_close THEN
        SELECT COUNT(*) INTO v_n FROM member_account WHERE must_change = 'N';
        IF v_n = 0 THEN
            RAISE_APPLICATION_ERROR(-20840, 'Nobody has signed in on the new website yet, so the old routes stay open. '
                                         || 'Put the new website live and give the students their logins first (README.md).');
        END IF;
    END IF;

    set_route('GET',  'summary');
    set_route('GET',  'stock');
    set_route('GET',  'instruments');
    set_route('GET',  'loans');
    set_route('POST', 'request');
    set_route('POST', 'status');
    set_route('POST', 'payment-proof');
    set_route('POST', 'committee/login');
    set_route('POST', 'committee/logout');
    set_route('POST', 'committee/data');

    IF c_close THEN
        DELETE FROM committee_session;
        DELETE FROM committee_access;
    END IF;
    COMMIT;
    DBMS_OUTPUT.PUT_LINE(CASE WHEN c_close THEN 'The ten old routes are closed. ' || v_n || ' students use the new website already.'
                              ELSE 'Now run 09_rest_api.sql and then 12_payment_proofs.sql.' END);
END;
/

-- Which websites may call the routes from a browser. A page that somebody else puts on the
-- internet can then not use a visitor's browser to ask our database anything. Add the new
-- address here, with a comma between, before the website moves. NULL lets every website in.
DECLARE
    c_websites CONSTANT VARCHAR2(400) := 'https://stso-inventory.vercel.app';
BEGIN
    ORDS.SET_MODULE_ORIGINS_ALLOWED(p_module_name => 'stso.api', p_origins_allowed => c_websites);
    COMMIT;
    DBMS_OUTPUT.PUT_LINE('Only ' || c_websites || ' may call the routes from a browser. Open it and sign in to check.');
EXCEPTION
    WHEN OTHERS THEN   -- the routes above are closed either way
        ROLLBACK;
        DBMS_OUTPUT.PUT_LINE('Could not set which websites may call the routes: ' || SQLERRM);
        DBMS_OUTPUT.PUT_LINE('Set it by hand: SQL Workshop > RESTful Services > stso.api > Origins Allowed: ' || c_websites);
END;
/
