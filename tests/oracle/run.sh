#!/usr/bin/env bash
# Builds the whole database on a real, throw-away Oracle Database Free and runs
# every SQL test. GitHub does this by itself (.github/workflows/oracle.yml). On a
# computer with Docker:   bash tests/oracle/run.sh
#
# APEX and ORDS are stand-ins (stubs.sql), so this proves the SQL and PL/SQL, not
# the pages on oracleapex.com. Nothing here can reach the live database.
set -euo pipefail
cd "$(dirname "$0")/../.."

IMAGE=${ORACLE_IMAGE:-gvenzl/oracle-free:23-slim-faststart}
BOX=stso-oracle-test
LOGS=$(mktemp -d)
PASS="T$(openssl rand -hex 12)"   # a new one every time, only for this container
bad=0
n=0

docker rm -f "$BOX" >/dev/null 2>&1 || true
echo "Starting $IMAGE ..."
docker run -d --name "$BOX" -e ORACLE_RANDOM_PASSWORD=true -v "$PWD:/repo:ro" "$IMAGE" >/dev/null
trap 'docker rm -f "$BOX" >/dev/null 2>&1 || true' EXIT
for i in $(seq 1 120); do
  docker exec "$BOX" healthcheck.sh >/dev/null 2>&1 && break
  if [ "$i" = 120 ]; then docker logs "$BOX" 2>&1 | tail -40; echo "Oracle did not start."; exit 1; fi
  sleep 2
done
echo "Oracle is up after ${SECONDS}s."
docker exec "$BOX" sqlplus -S -L "/ as sysdba" @/repo/tests/oracle/setup.sql "$PASS"

# run <script> <what for> [tests] [user]: one script in a new session, then a look at what
# is broken. The script has to commit its own work. When a script that builds something
# fails, the rest makes no sense and is left out.
run() {
  local log start=$SECONDS verdict
  n=$((n + 1))
  log="$LOGS/$(printf '%02d' "$n")-$(basename "$1" .sql).log"
  docker exec -i -w /repo -e NLS_LANG=.AL32UTF8 "$BOX" sqlplus -S -L /nolog >"$log" 2>&1 <<SQL || true
WHENEVER OSERROR EXIT FAILURE ROLLBACK
WHENEVER SQLERROR EXIT FAILURE ROLLBACK
SET DEFINE OFF
SET SQLBLANKLINES ON
SET EXITCOMMIT OFF
SET TAB OFF
SET LINESIZE 32767
SET PAGESIZE 50000
SET LONG 100000
SET SERVEROUTPUT ON SIZE UNLIMITED FORMAT WRAPPED
CONNECT ${4:-stso}/"$PASS"@//localhost/FREEPDB1
@$1
@tests/oracle/check.sql
PROMPT Reached the end.
EXIT
SQL
  # A script that stopped half way never got to check.sql, which names what does not compile.
  grep -q '^Reached the end\.' "$log" \
    || printf 'SET LINESIZE 32767\nCONNECT stso/"%s"@//localhost/FREEPDB1\n@tests/oracle/check.sql\nEXIT\n' "$PASS" \
      | docker exec -i -w /repo -e NLS_LANG=.AL32UTF8 "$BOX" sqlplus -S -L /nolog >>"$log" 2>&1 || true
  verdict=$(grep -E '^Result: ' "$log" | tail -1 || true)
  if grep -qE '^(FAIL|ORA-|PLS-|SP2-|Warning: )' "$log" || ! grep -q '^Reached the end\.' "$log" \
     || { [ "${3:-}" = tests ] && ! grep -qE '^Result: [1-9][0-9]* passed, 0 failed' "$log"; }; then
    bad=$((bad + 1))
    echo "::error title=$1::$2 went wrong. ${verdict}"
    grep -nE -A6 '^(FAIL|ORA-|PLS-|SP2-|Warning: |ERROR at)' "$log" | cut -c1-1800 | head -120 || true
    echo "... and the end of it:"
    tail -15 "$log" | cut -c1-600
    [ "${3:-}" = tests ] || finish
  else
    printf 'ok   %-38s %4ss  %s %s\n' "$1" "$((SECONDS - start))" "$2" "${verdict:+($verdict)}"
  fi
  last=$log
}

# The complete output, folded away on GitHub, and the verdict
finish() {
  if [ -n "${GITHUB_ACTIONS:-}" ]; then
    # The emails stay whole: tests/oracle/emails.mjs --write reads them from here.
    for log in "$LOGS"/*.log; do
      echo "::group::$(basename "$log")"; awk '{ print (/^JSON mail_look / ? $0 : substr($0, 1, 2000)) }' "$log"; echo '::endgroup::'
    done
  else
    echo "The complete output is in $LOGS"
  fi
  if [ "$bad" -gt 0 ]; then echo "$bad of the steps above went wrong."; exit 1; fi
  echo "All of it works, in ${SECONDS}s."
  exit 0
}

run tests/oracle/stubs.sql           "Stand-ins for APEX and ORDS"
run run_all.sql                      "The graded design, 00 to 07" tests
run sql/09_rest_api.sql              "The website's routes"
run sql/10_teacher_todo.sql          "The teachers' page"
run sql/10_committee_tests.sql       "Committee tests" tests
run sql/12_payment_proofs.sql        "DuitNow receipts"
run sql/13_student_login.sql         "Student logins"
run sql/14_login_tests.sql           "Login tests" tests
run tests/oracle/before_tests.sql    "The page without 15, 16, 18, 20, 22, 26 and 28" tests
run sql/15_loan_signature.sql        "Signatures"
run sql/16_store_checks.sql          "Damage and stock checks"
run sql/17_sign_and_store_tests.sql  "Signature and stock check tests" tests
run sql/18_club_loans.sql            "Loans to clubs"
run sql/19_club_tests.sql            "Club loan tests" tests
run sql/17_sign_and_store_tests.sql  "Signature and stock check tests, with 18" tests
run sql/20_instrument_record.sql     "The instrument record"
run sql/21_instrument_record_tests.sql "Instrument record tests" tests
run sql/28_real_lists.sql            "Students and instruments from a list"
run sql/29_real_lists_tests.sql      "List tests" tests
run tests/oracle/zt.sql              "Pressing buttons and sending forms"
run tests/oracle/ajax_tests.sql      "Every button and every form" tests
answers=$last
run sql/22_teacher_sign_in.sql       "The teachers' second sign-in step"
run sql/23_teacher_sign_in_tests.sql "Second sign-in step tests" tests
run tests/oracle/guard_tests.sql     "The second step, button by button" tests
guard_answers=$last
run tests/oracle/tidy_tests.sql      "Old lines of the logs, in a session like APEX's" tests stub_page
run sql/26_emails.sql                "Emails to students"
run sql/27_email_tests.sql           "Email tests" tests
run tests/oracle/mail_tests.sql      "Emails, from the click to the mailbox" tests
mail_answers=$last
run sql/25_security_check.sql        "The security check, before 24"
run tests/oracle/settings_tests.sql  "It names every setting that is wrong" tests
run tests/oracle/install_tests.sql   "Step 2 in one file, its errors, and the way back" tests
run sql/22_teacher_sign_in.sql       "The second sign-in step after the way back"
run sql/24_close_old_routes.sql      "The old routes closed"

echo "The migrations again, as when a new version comes out:"
for f in 09_rest_api 10_teacher_todo 12_payment_proofs 13_student_login 15_loan_signature 16_store_checks 18_club_loans 20_instrument_record \
         22_teacher_sign_in 24_close_old_routes 26_emails 28_real_lists; do
  run "sql/$f.sql" "Again"
done
run tests/oracle/rerun_tests.sql     "Nothing was lost" tests
run tests/oracle/attack_tests.sql    "Playing the attacker" tests
run sql/25_security_check.sql        "The security check"
run tests/oracle/samples_tests.sql   "The made-up rows out" tests

run sql/00_drop_all.sql              "Removing everything"
run tests/oracle/leftover_tests.sql  "Nothing is left" tests

echo "From the start again, with the production-size data of 11, and without the right to have a job:"
docker exec -i "$BOX" sqlplus -S -L "/ as sysdba" <<< $'ALTER SESSION SET CONTAINER = FREEPDB1;\nREVOKE CREATE JOB FROM stso;\nEXIT'
run run_all.sql                      "The graded design, 00 to 07" tests
run sql/09_rest_api.sql              "With more data"
run sql/11_prod_seed_data.sql        "With more data"
run install/database.sql             "Step 2 in one file, on a new database"
run sql/22_teacher_sign_in.sql       "With more data"
run sql/07_tests.sql                 "Tests" tests
run sql/10_committee_tests.sql       "Committee tests" tests
run sql/14_login_tests.sql           "Login tests" tests
run sql/17_sign_and_store_tests.sql  "Signature and stock check tests" tests
run sql/19_club_tests.sql            "Club loan tests" tests
run sql/21_instrument_record_tests.sql "Instrument record tests" tests
run sql/23_teacher_sign_in_tests.sql "Second sign-in step tests" tests
run sql/27_email_tests.sql           "Email tests" tests
run sql/29_real_lists_tests.sql      "List tests" tests
run sql/25_security_check.sql        "The security check"
run tests/oracle/samples_tests.sql   "The made-up rows out" tests
run sql/25_security_check.sql        "The security check, on what is left"
run tests/oracle/wrong_list_tests.sql "A list that was wrong goes out again" tests

if command -v node >/dev/null; then
  node tests/oracle/shapes.mjs "$answers" "$guard_answers" "$mail_answers" || bad=$((bad + 1))
  node tests/oracle/emails.mjs "$mail_answers" || bad=$((bad + 1))
fi
finish
