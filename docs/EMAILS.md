# Emails to students

Students get an email when something happens with their loan: the request has arrived, a teacher approved it, the instrument goes back soon. The emails look like the rest of STSO, with the case label of the instrument on top, and one button to **My Request**.

| Part | File |
|---|---|
| The words, the look, the outbox and the jobs `mail_*` | `sql/26_emails.sql`: package `stso_mail`, tables `mail_setting` and `mail_out` |
| **Emails** in the teachers' app | `apex/stso-mail.js`, loaded by `apex/stso-teachers.js` only when a teacher opens it |
| The pictures: the crest, and the seating plan in three colours | `web/assets/mail/`, 4 small PNG files. A mail program fetches them from the student website |
| Tests | `sql/27_email_tests.sql`, `tests/oracle/mail_tests.sql` (from the student's click to the mail server), `tests/oracle/emails.mjs`, `tests/emails.test.mjs` (every email on a phone, light and dark), `tests/e2e-emails.test.mjs` |
| What a teacher reads | [TEACHERS_GUIDE.md](TEACHERS_GUIDE.md#emails-to-students) |

**Nothing goes out until a teacher switches it on.** Without `sql/26` both apps work as before and say nothing about emails.

## Look at them now

`npm run demo`, then open <http://localhost:8081/tests/teachers/#emails>. It shows all ten, exactly as the database writes them.

## Which emails there are

| Email | When it goes out |
|---|---|
| Request received | When a student sends a request |
| Approved | When a teacher approves it: the fee, how to collect it, and whether a parent still has to sign |
| Not approved | When a teacher turns it down, with the reason |
| Not collected | When a teacher presses **Not collected**, because nobody came for anything on the request. If a part was collected, no email goes out: the loan goes on with that part |
| Receipt not accepted | When a teacher turns down a DuitNow receipt, with the reason |
| Goes back soon | A week before and a day before. If the last day is a Saturday or Sunday, it counts to the Friday before |
| Late | One day after the last day, then every week, four times in all |
| Returned | When everything of a request is back |
| First password | When a student has chosen their own password, also after a teacher's reset |
| New password | Every time a student changes it later, so that nobody else can do that unnoticed |

The first two also say how to change your mind: withdraw a request that still waits, or tell a teacher that you don't need the instrument any more. When a request is withdrawn, its line in the outbox goes too, and no email about it goes out any more.

One reminder covers everything a student has to bring back on that day. An instrument that came back in the meantime is left out. If nothing is left, the reminder doesn't go out.

The emails are in English, like the student website. Other clubs get none: STSO keeps no address of theirs.

## Putting it live

Steps 1 to 5 of [Putting the new version live](../README.md#putting-the-new-version-live) come first: the emails lead to the new website, and the pictures are there.

1. SQL Workshop > SQL Scripts: run `sql/26_emails.sql`. Its last lines say whether this database lets it have a job of its own.
   - `OK: emails that wait go out every hour`: reminders go out also on a day when nobody opens the app.
   - `NOTE: no job of its own here`: everything still works, but emails and reminders go out when somebody uses the website or the teachers' app.
2. App Builder > application 166554 > Shared Components > Static Application Files: `stso-mail.js`, and `stso-guard.js`, `stso-teachers.js` and `stso.css` if they are older. Keep `stso-mail.js` out of the File URLs.
3. In the teachers' app, open **All Records > Emails**. Choose an email and press **Send the test** to your own address. It takes up to 10 minutes. Look under Spam, too.
4. Then send a test to an address that ends in `@moe-dl.edu.my`, for example a teacher's own. This is the test that counts: students read their emails there.
5. When both have arrived, press **Switch emails on**. The screen says first how many students get a reminder at once.

### When a test does not arrive

| What the screen says | What to do |
|---|---|
| The hosting did not take the email | The sender address isn't one that this workspace may use. Under **Sender**, leave the name empty and try again. Then ask the workspace's administrator which address is allowed |
| **Not sent**, with words of the mail server | Do what the words say. "No such user" is a typing mistake in the student's address: correct it under **Student logins** |
| **Sent**, but nothing in the mailbox | It is under Spam, or the school's mail system holds it back. Ask the school's ICT coordinator to let emails from the sender address through |
| **On its way** for more than an hour | The hosting's own queue is slow or stopped. Try again the next day |

oracleapex.com is a free service, and its email limit is not published. If it turns out that it doesn't send at all, there are two ways on:

- **A mail service that takes emails over HTTPS**, called with `APEX_WEB_SERVICE`. Only `hand_over` and `ask_server` in `sql/26` change. It needs an account of the school or the orchestra, and its key belongs in APEX's **Web Credentials**, never in this repository.
- **An Oracle Cloud account of the orchestra's own**, with Oracle's Email Delivery. The database moves there, and nothing in `sql/26` changes. When Oracle [announced it](https://blogs.oracle.com/apex/post/free-oci-email-for-apex), 100 emails a day were free: look at the current price list first.

## The rules

| What | Rule |
|---|---|
| To whom | Only to the address that the student signs in with, and only after somebody has signed in with it. After a teacher changes an address, nothing goes out until somebody signs in with the new one. So a typing mistake never sends a student's loan to somebody else |
| What is never in one | A temporary password, an IC number, a person's phone number or home address, a signature, a receipt, or anything about another student |
| Links | Only to the student website. The email about a changed password has no button at all, and says so: that is how a student can tell a false one |
| An email never stops anything | A loan is saved also when its email fails, or when `stso_mail` is broken or gone |
| Once only | Each event has a key in the outbox. Pressing a button twice, or running the script again, sends nothing twice |
| When | Right after what it is about. What is left goes out with the next use of either app, and 7 minutes past every hour. Reminders start at 8 in the morning, Malaysia time |
| How many | 300 a day for everybody together, 8 a day for one student about loans and 8 about passwords, 20 tests a day |
| When it fails | 5 tries: again after 10 minutes, 1 hour, 4 hours and 12 hours. Then it shows as **Not sent**, with **Try again**. After three days an email is dropped, because it would only confuse |
| What is kept | Which email, about which loan, when, and what became of it: for one year. Not the address and not the text. The privacy notice for members (`#/privacy`) says so |
| Switched off | What was waiting is dropped. Emails about what happened while it was off are not sent later |

## Changing the words

The words are in the procedure `write_mail` of `sql/26_emails.sql`. Each sentence stands there once, and goes into the designed email and into its plain-text version.

1. Change them, commit and push. On GitHub, **Database tests** now fails: the practice page still shows the old words.
2. Take the new ones over: `gh run view <number> --log > run.log`, then `node tests/oracle/emails.mjs --write run.log`.
3. Look at every email that you changed (`npm run demo`), in light and in dark, and run `npm test`.
4. Run `26` again on the live database. The settings and the list of emails stay.

Keep them short, in plain English, and about one thing. The subject starts with `STSO:` and says what happened. No picture is needed to understand an email: many mail programs block pictures at first.

## How they are made

- One column, 600 px wide, tables and inline styles only, so that Gmail and Outlook show the same. Nothing is loaded except the pictures from `/assets/mail/`: no font, no script, no counting of who opened it.
- Colours are written as `background-color`, never as `background` in short. Some mail programs take the short form out, together with the style block, and white numbers would then stand on white (tested).
- `web/vercel.json` lets other websites show the pictures of that folder, because a mail program in the browser is another website. This is true for that folder only (tested).
- Each email has a plain-text version with the same words.
- The sender's name and address are in `mail_setting`, not in the code.

## Contract (APEX app 166554, page 1, Ajax process `TODO_ACTION`)

`stso_todo.ajax` passes every job that starts with `mail_` to `stso_mail.teacher_ajax`, after the second sign-in step. Every answer has `ok`, and `message` when there is something to say.

| `x01` | Inputs | Answer |
|---|---|---|
| `mail_list` | `x04` part of a student's name, or empty | `on`, `from_name`, `from_address`, `reply_to`, `me` (where a test goes when no address is typed), `reminders` (how many students would get one now), `last_daily` (the day the reminders last ran), `changed_on`, `changed_by`, `every_hour` (the hourly job runs), and `items`, newest first, at most 60 |
| `mail_look` | `x03` kind | `subject`, `text`, `html` of an example about somebody made up |
| `mail_test` | `x03` kind, `x04` address or empty | Sends that example, with `Test.` before its subject. Only to the teacher's own address or to one that ends in `@moe-dl.edu.my` |
| `mail_on`, `mail_off` | none | Switches the emails on or off |
| `mail_save` | `x03` sender address, `x04` sender name or empty, `x06` address for answers or empty | Saves the sender |
| `mail_again` | `x02` mail_id | Puts an email that failed back in the queue |

A line of `items`: `mail_id`, `kind`, `name`, `class_name`, `loan_id`, `for_date` (`YYYY-MM-DD`, only for reminders), `made_on` (`YYYY-MM-DD HH24:MI`), `state`, `problem`. A value that is empty can be missing.

- `kind`: `received`, `approved`, `declined`, `lapsed` (not collected), `receipt`, `due`, `late`, `returned`, `welcome`, `password`, and `test`, which has no name.
- `state`: `waiting`, `given` (the hosting has it), `sent` (the mail server took it), `failed`, `dropped` (not needed any more, for example because the emails were switched off).

`mail_list` and `mail_look` only read. The others are written into the activity log. The student website learns from `me.emails` whether emails are on ([LOGIN_API.md](LOGIN_API.md)).

## Taking it away again

**Switch emails off** is enough. To remove it from the database altogether: `BEGIN DBMS_SCHEDULER.DROP_JOB('STSO_MAIL_JOB', force => TRUE); END;`, then `DROP TRIGGER trg_mail_loan`, `DROP TRIGGER trg_mail_proof`, `DROP PACKAGE stso_mail`, `DROP TABLE mail_out PURGE` and `DROP TABLE mail_setting PURGE`. Both apps go on without it.
