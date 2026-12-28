# Student login: why it works this way

Status: **live since 27 December 2026** (release `208b8b6`). What was made stronger on 25 December is built and tested, not live yet. The exact rules, routes and tables are in [LOGIN_API.md](LOGIN_API.md): where the two differ, that one is right. How to put the rest live is in the [README](../README.md#putting-the-new-version-live).

## Goal

Every student signs in before they use the website. A teacher registers each student once, with the student's MOE (DELIMa) email, and the system makes a temporary password to hand over on paper. Students choose their own password the first time.

It replaces the form of the first website, where a student typed their name and class on every page, and the separate PIN of the committee. Committee members use the same login: their committee post gives them the extra pages.

Teachers have their own sign-in: [TEACHER_SIGN_IN.md](TEACHER_SIGN_IN.md).

## What students see

1. **Sign-in page**, the only one besides the privacy notice that opens without an account: MOE email (the part before `@moe-dl.edu.my` is enough), password with a **Show** button, and **Keep me signed in on this phone**. **Forgot your password?** says to ask an orchestra teacher.
2. **First sign-in** with the temporary password goes straight to **Choose your password**. The rules get their ticks while the student types.
3. **Wrong password:** "Email or password is wrong." It does not say which of the two.
4. **Too many wrong tries:** a countdown, and the button wakes up when it reaches zero.
5. **Signed in:** Home starts with the student's own instruments and dates. **Borrow** never asks who they are. **Committee** is in the menu only for members with a post.
6. **Display** in the header: change the password, sign out here or on every device, and when they last signed in.
7. When somebody else typed wrong passwords for their login, Home says so at the next sign-in.

## What teachers see

**Student logins** in the teachers' app lists every member, with a search and a filter for the class. Teachers never type or see a student's own password.

| Button | What it does |
|---|---|
| **Create login** | The teacher types the MOE email. The system makes a temporary password and shows it once, with a slip to print |
| **Paste emails from a list** | Fills in the MOE emails of many students from an Excel list, by name and class. It makes no login by itself. See [REAL_LISTS.md](REAL_LISTS.md#moe-emails-for-the-logins) |
| **Create logins for all filled rows** | The same for a whole class, with one slip for each student |
| **Reset password** | A new temporary password and a new slip. Signs the student out everywhere and ends a wait |
| **Unlock** | Ends a wait, the password stays |
| **Turn off login** | For students who leave. Their loans stay |

## Why these rules

| Rule | Why |
|---|---|
| At least 12 characters, no capitals or symbols required, no easy guesses | Length protects better than symbols, and three or four words are easier to remember. OWASP and NIST also advise length instead of symbols ([research](research/README.md)) |
| Temporary passwords last 7 days | They are printed on paper. A teacher can always make a new one |
| A wait after 5 wrong tries, longer the second time that day | Trying many passwords takes too long, and a student who mistyped can go on after a few minutes |
| An email without a login gets the same answer, the same wait and takes the same time | So nobody can find out who has a login |
| The password is kept as PBKDF2-HMAC-SHA256 with a salt of its own | A copy of the table does not give the passwords away. `13` measures the database and chooses the rounds, so that one check takes about 0.3 seconds. When a faster way becomes possible, older logins move up by themselves |
| Only a hash of the session is stored | A copy of the table opens no account |
| 30 days on a phone of one's own, 30 minutes without use on a shared computer | Students use their own phones and should not type a password every day. The school's computers are shared |
| Committee pages follow the post at every request | Taking the post away closes them at once |
| Teachers make the logins, not Google | It is not known if DELIMa accounts of students under 18 may sign in to outside websites. The school's ICT coordinator would have to allow it |

## Still to ask the school

1. Do all students, also new Form 1 students, have a working `@moe-dl.edu.my` address in the first week of school? A student without one cannot get a login.
2. Does every student have that ending, or do some have another MOE address?
3. Seven days for a temporary password: is that enough around the holidays?
