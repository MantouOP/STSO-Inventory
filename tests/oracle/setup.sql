-- Makes the empty schema that tests/oracle/run.sh builds in, on a throw-away
-- Oracle Database Free. Run by run.sh as SYSDBA. Never run this anywhere else.
WHENEVER SQLERROR EXIT FAILURE
SET VERIFY OFF
ALTER SESSION SET CONTAINER = FREEPDB1;

CREATE USER stso IDENTIFIED BY "&1" DEFAULT TABLESPACE users QUOTA UNLIMITED ON users;

-- What a workspace schema on oracleapex.com may do, no more.
GRANT CREATE SESSION, CREATE TABLE, CREATE VIEW, CREATE SEQUENCE,
      CREATE PROCEDURE, CREATE TRIGGER, CREATE TYPE, CREATE JOB TO stso;
GRANT EXECUTE ON sys.dbms_crypto TO stso;

-- APEX works in a session of its own user, and there USER is not our schema. tidy_tests.sql
-- connects as this one to see the same. It owns nothing.
CREATE USER stub_page IDENTIFIED BY "&1";
GRANT CREATE SESSION, EXECUTE ANY PROCEDURE, SELECT ANY TABLE, SELECT ANY SEQUENCE, INSERT ANY TABLE, DELETE ANY TABLE TO stub_page;

-- So that a test can read a script and run it with other switches, or with a mistake in it.
CREATE DIRECTORY stso_sql AS '/repo/sql';
CREATE DIRECTORY stso_install AS '/repo/install';
CREATE DIRECTORY stso_docs AS '/repo/docs';
GRANT READ ON DIRECTORY stso_sql TO stso;
GRANT READ ON DIRECTORY stso_install TO stso;
GRANT READ ON DIRECTORY stso_docs TO stso;

-- APEX keeps the signed-in user in this context. stubs.sql fills it.
CREATE CONTEXT apex$session USING stso.stub_session;
EXIT
