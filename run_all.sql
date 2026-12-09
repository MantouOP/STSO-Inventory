-- =====================================================================
-- STSO Inventory & Loan Database: full build
-- Runs every script in order on a clean (or existing) schema.
--
-- SQL Developer: open this file and press F5 (Run Script).
-- SQLcl / SQL*Plus: @run_all.sql
-- APEX or FreeSQL: run the files in sql/ one by one, in number order.
-- =====================================================================
SET SERVEROUTPUT ON
SET ECHO ON

@@sql/00_drop_all.sql
@@sql/01_create_tables.sql
@@sql/02_triggers.sql
@@sql/03_views.sql
@@sql/04_sample_data.sql
@@sql/05_daily_operations.sql
@@sql/06_queries.sql
@@sql/07_tests.sql
