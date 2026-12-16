# Open-source inventory, checkout, booking and library projects: what makes them production grade

Method note (applies to all sections): star, fork and activity numbers were read from the GitHub search API on 2026-12-16. File contents come from `raw.githubusercontent.com` at each repo's default branch on the same day. Issue rankings come from GitHub issue search sorted by reactions. In this session the docs sites (koha-community.org, snipe-it.readme.io and others) and github.com HTML pages could not be reached, so official-docs facts come from files inside the repos. Where a web search was used instead, the source is named.

## 1. Which projects are relevant, and how active are they (as of 2026-12-16)?

### Takeaway
The best-maintained projects in this space are Snipe-IT (asset checkout, about 15.4k stars), InvenTree, Homebox and Grocy (8k–10k stars each), Shelf.nu (about 3.1k stars, the closest match to our booking and custody model), Part-DB, LibreBooking, leihs and Koha (whose GitHub repo is only a mirror). All of them had commits in the last week. There is no production-grade open-source project for school instrument or band inventory: the GitHub hits are student or hobby repos with 0–16 stars that are mostly abandoned.

### Cited Findings
- **Snipe-IT** (`grokability/snipe-it`): 15,391 stars, 4,123 forks, last push 2026-12-16, PHP/Laravel, AGPL-3.0. GitHub reports 914 open issues and PRs combined. — [GitHub repo](https://github.com/grokability/snipe-it)
- Snipe-IT's SECURITY.md lists only the **8.x** line as supported; 7.x and older are unsupported. — [SECURITY.md](https://github.com/grokability/snipe-it/blob/master/SECURITY.md)
- **Grocy** (`grocy/grocy`): 9,769 stars, last push 2026-12-13, MIT, PHP with JS assets. — [GitHub repo](https://github.com/grocy/grocy)
- **InvenTree** (`inventree/InvenTree`): 8,206 stars, 1,702 forks, last push 2026-12-16, Python/Django backend with a React frontend, MIT. — [GitHub repo](https://github.com/inventree/InvenTree)
- **Homebox** (`sysadminsmedia/homebox`): 8,133 stars, last push 2026-12-16, Go plus Nuxt/Vue, AGPL-3.0. It is a community fork; the original `hay-kot/homebox` (3,002 stars) is archived and its last push was 2024-06-11. — [sysadminsmedia/homebox](https://github.com/sysadminsmedia/homebox); [hay-kot/homebox](https://github.com/hay-kot/homebox)
- **GLPI** (`glpi-project/glpi`): 6,760 stars, last push 2026-12-16, GPL-3.0. An IT asset and helpdesk suite, included only for scale. — [GitHub repo](https://github.com/glpi-project/glpi)
- **Shelf.nu** (`Shelf-nu/shelf.nu`): 3,069 stars, last push 2026-12-16, TypeScript, license shown as NOASSERTION by GitHub. Its topics include `equipment-rental` and `equipment-scheduling`. It is a pnpm/Turborepo monorepo with `apps/webapp` (React Router 7, formerly Remix), `apps/companion` (an Expo mobile app) and `apps/docs`. — [GitHub repo](https://github.com/Shelf-nu/shelf.nu); [package.json](https://github.com/Shelf-nu/shelf.nu/blob/main/package.json)
- **Part-DB** (`Part-DB/Part-DB-server`): 1,887 stars, last push 2026-12-15, PHP/Symfony, AGPL-3.0. — [GitHub repo](https://github.com/Part-DB/Part-DB-server)
- **LibreBooking** (`LibreBooking/librebooking`): 866 stars, last push 2026-12-16, PHP. It describes itself as "an open-source resource scheduling solution". A separate `LibreBooking/docker` repo has 35 stars. — [GitHub repo](https://github.com/LibreBooking/librebooking)
- **Koha** (`Koha-Community/Koha`): 602 stars, last push 2026-12-16, Perl, GPL-3.0. A workflow (`close-pr.yml`) auto-closes GitHub PRs with this comment: "this repo is merely a clone of https://git.koha-community.org/Koha-community/Koha and we use Bugzilla ... to submit patches". The comment points contributors to `koha-testing-docker`. — [close-pr.yml](https://github.com/Koha-Community/Koha/blob/main/.github/workflows/close-pr.yml)
- **leihs** (`leihs/leihs`): 245 stars, last push 2026-12-16, GPL-3.0. It is the ZHdK university "equipment booking and inventory management system" for booking, lending and procurement: people reserve items and pick them up at a reservation desk. It runs a live demo whose data "is deleted and reset every 24 hours", and its behaviour scenarios are published as a human-readable spec. — [leihs README](https://github.com/leihs/leihs/blob/master/README.md)
- **School, band and instrument projects found on GitHub** (none production grade):
  - `Ruecktenwald/instrument_inventory_app`: 2 stars, last push 2022-11. "Check in/ check out instrument inventory with qr codes". — [repo](https://github.com/Ruecktenwald/instrument_inventory_app)
  - `RamseyNjire/music_app`: 1 star, last push 2021. "A music inventory app for bands". — [repo](https://github.com/RamseyNjire/music_app)
  - `stevehvaughn/banddb-frontend`: 0 stars, last push 2021. Inventory for band directors that tracks condition, brand, model and serial number. — [repo](https://github.com/stevehvaughn/banddb-frontend)
  - `cbess/inventory-checkin`: 16 stars, last push 2022. A tablet-kiosk check-in/out tool. — [repo](https://github.com/cbess/inventory-checkin)
  - `lyle/gear`: 11 stars, last push 2013. — [repo](https://github.com/lyle/gear)
  - `dwmorrin/gas-eco`: 9 stars, archived, Google Apps Script equipment checkout. — [repo](https://github.com/dwmorrin/gas-eco)
  - `calblueprint/oakland-bloom`: 9 stars, last push 2026-12-08, equipment checkout for an NGO. — [repo](https://github.com/calblueprint/oakland-bloom)
  - `jlord/lending-library`: 76 stars, last push 2019, a fork-and-go tool-library site. — [repo](https://github.com/jlord/lending-library)
- A web search also surfaced commercial band and fine-arts tools (BoosterHub, Cut Time "fine arts inventory") and the UAL `ual-cci/checkout` project. These were not examined. — [ual-cci/checkout (found via web search)](https://github.com/ual-cci/checkout); [Cut Time](https://gocuttime.com/features/fine-arts-inventory); [BoosterHub blog](https://www.boosterhub.com/blog/what-is-the-best-way-to-track-instruments-uniforms-and-music-in-a-marching-band)

### Inferences
- Nobody has built a polished open-source instrument-loan system, so STSO-Inventory should take its patterns from general checkout systems (Snipe-IT, Shelf, leihs) and from library circulation (Koha).
- Shelf.nu is the closest analogue for features and UX: bookings with a reserve, check-out and check-in lifecycle, custody, kits, QR labels, self-service roles and a mobile companion app. It also uses AI agents the way our team does, with `AGENTS.md`, `CLAUDE.md` and `.claude/rules`.
- leihs's "public demo reset every 24h" plus a human-readable scenario spec is a cheap practice we could copy, for example a demo APEX workspace with seeded data.

### Gaps
- `rubyforgood/circulate` (Chicago Tool Library) and Lend Engine did not appear in GitHub search under those names. I could not confirm whether they were renamed, made private or removed, so they are not covered.
- LibreBooking's license was not captured.
- Release counts and dates could not be read because the GitHub repo/releases API was blocked for unattached repos.

## 2. Data model: items, history and audit log, check-outs, reservations, kits, custom fields, locations, maintenance and condition

### Takeaway
Mature systems keep four things apart: (a) the current state of an item, (b) live loans and reservations, (c) an append-only history of loans, and (d) a general audit or activity log. Koha does (c) by moving a returned loan row from `issues` to an identical `old_issues` table. Shelf does (d) with one typed `ActivityEvent` table that stores an actor snapshot and per-field from/to values. Shelf also freezes the originally planned period so late returns can still be measured after a due date moves.

### Cited Findings
**Koha (library circulation)**
- `issues` holds current loans: `borrowernumber`, `issuer_id` (the staff member who checked it out), `itemnumber`, `booking_id` (the booking this checkout fulfils), `date_due`, `branchcode`, `returndate` ("will be NULL until moved to old_issues"), `checkin_library`, `lastreneweddate`, `renewals_count`, `unseen_renewals`, `auto_renew`, `issuedate`, `onsite_checkout`, `note`, `notedate`, `noteseen`. — [kohastructure.sql](https://github.com/Koha-Community/Koha/blob/main/installer/data/mysql/kohastructure.sql)
- `old_issues` has the same columns but nullable foreign keys. Completed loans move there, so the live table stays small and the history survives deletion of the patron or item. — [kohastructure.sql](https://github.com/Koha-Community/Koha/blob/main/installer/data/mysql/kohastructure.sql)
- `reserves` holds holds and waitlists. Columns include `priority` ("where in the queue the patron sits"), `found` (a one-letter status code), `waitingdate`, `expirationdate`, `patron_expiration_date`, `cancellationdate`, `cancellation_reason` (an authorised value), `suspend`, `lowestPriority`, `reservenotes` and `item_group_id`. — [kohastructure.sql](https://github.com/Koha-Community/Koha/blob/main/installer/data/mysql/kohastructure.sql)
- `action_logs` is the general audit table: `timestamp`, `user` (the staff member), `module`, `action` (e.g. ADDED, MODIFY, DELETED), `object`, `info`, `interface` (the context), `script` ("the name of the cron script that caused this change"), `trace` (an optional stack trace) and `diff` ("Stores a diff of the changed object"). — [kohastructure.sql](https://github.com/Koha-Community/Koha/blob/main/installer/data/mysql/kohastructure.sql)

**Shelf.nu (closest analogue)**
- The Prisma schema has more than 100 models and enums. Among them: `Asset`, `AssetStatus` (AVAILABLE / IN_CUSTODY / CHECKED_OUT), `Booking`, `BookingAsset`, `BookingNote`, `BookingModelRequest`, `PartialBookingCheckin`, `PartialBookingCheckout`, `BookingSettings`, `Custody`, `Kit`, `KitCustody`, `AssetKit`, `Location`, `AssetLocation`, `CustomField`, `AssetCustomFieldValue`, `AssetReminder`, `Qr`, `Barcode`, `PrintBatch`, `ReportFound`, `ProblemReport`, `AuditSession`, `AuditAsset`, `AuditScan`, `AssetImport`, `Invite`, `RoleChangeLog`, `ActivityEvent`, `WorkingHours` and `WorkingHoursOverride`. — [schema.prisma](https://github.com/Shelf-nu/shelf.nu/blob/main/packages/database/prisma/schema.prisma)
- `BookingStatus` has DRAFT, RESERVED, ONGOING, OVERDUE, COMPLETE, ARCHIVED and CANCELLED. `Booking` holds `from`/`to` (the live period), `creatorId`, `custodianUserId` or `custodianTeamMemberId`, `activeSchedulerReference` (the scheduled job id), `autoArchivedAt` and `archivedWithoutCheckin`. — [schema.prisma](https://github.com/Shelf-nu/shelf.nu/blob/main/packages/database/prisma/schema.prisma)
- `Booking.originalFrom` and `originalTo` store "the period the booking was PLANNED for". They are frozen once the booking starts, and "Booking Compliance measures returns against these, so overwriting one after the booking starts erases the deadline the custodian agreed to." An agent rule file enforces this: `booking-planned-period-is-frozen.md`. — [schema.prisma](https://github.com/Shelf-nu/shelf.nu/blob/main/packages/database/prisma/schema.prisma); [.claude/rules](https://github.com/Shelf-nu/shelf.nu/tree/main/.claude/rules)
- `BookingModelRequest` holds "Unfulfilled model-level requests (intent rows). Converted into concrete `bookingAssets` at scan-to-assign time", which lets someone book "a type of asset" without naming a specific unit. Users had asked for this in issue #1769. — [schema.prisma](https://github.com/Shelf-nu/shelf.nu/blob/main/packages/database/prisma/schema.prisma); [issue #1769](https://github.com/Shelf-nu/shelf.nu/issues/1769)
- "Expired" (RESERVED with an end date in the past and no check-out) and "Pending approval" (RESERVED, `approvedAt IS NULL`, and the workspace requires approval) are **derived filters, not stored statuses**. They are defined in `booking/constants.ts`. — [constants.ts](https://github.com/Shelf-nu/shelf.nu/blob/main/apps/webapp/app/modules/booking/constants.ts)
- `ActivityEvent` is the audit table. Its fields are `organizationId`, `occurredAt`, `actorUserId` and `actorSnapshot`, which is JSON "robust against user deletion / rename for historical reports". It also has an `action` enum, `entityType`, `entityId` and sparse cross-reference ids (`assetId`, `bookingId`, `kitId`, `locationId`, `teamMemberId`, …) stored as "Plain FKs (no relation blocks)" to keep the table independent of cascade deletes. Finally there are `field`, `fromValue`, `toValue` ("One event per changed field") and `meta`, with indexes tuned for reports. — [schema.prisma](https://github.com/Shelf-nu/shelf.nu/blob/main/packages/database/prisma/schema.prisma)
- `ActivityAction` covers ASSET_CREATED, ASSET_LOCATION_CHANGED, ASSET_STATUS_CHANGED, ASSET_CUSTOM_FIELD_CHANGED, ASSET_OUT_OF_SERVICE, ASSET_BACK_IN_SERVICE, ASSET_PROBLEM_REPORTED / RESOLVED / REOPENED, CUSTODY_ASSIGNED, CUSTODY_RELEASED and more. Problem-report text "is never copied into the event". — [schema.prisma](https://github.com/Shelf-nu/shelf.nu/blob/main/packages/database/prisma/schema.prisma)
- `Custody` (a long-term holder, separate from a dated booking) tracks `kitCustodyId` for custody inherited from a kit, plus `quantity` and `locationId`. Partial unique indexes that Prisma cannot express "live in raw SQL ... see migrations". A rule file says `custody-and-bookings-never-overlap.md`. — [schema.prisma](https://github.com/Shelf-nu/shelf.nu/blob/main/packages/database/prisma/schema.prisma); [.claude/rules](https://github.com/Shelf-nu/shelf.nu/tree/main/.claude/rules)
- `AssetReminder` supports one-off and recurring reminders: `recurrenceUnit` and `recurrenceInterval`, `recurrenceTimezone` (an IANA zone so "every month at 09:00" stays wall-clock-stable across DST) and `recurrenceEndsAt`. The worker advances `alertDateTime` in place. — [schema.prisma](https://github.com/Shelf-nu/shelf.nu/blob/main/packages/database/prisma/schema.prisma)

**Snipe-IT**
- History lives in `action_logs` (model `Actionlog`), which is polymorphic. Columns include `item_type`, `target_type`, `action_type`, `note`, `action_source`, `remote_ip`, `user_agent`, `action_date` and `log_meta`, a text field holding the changed-field diff. — [Actionlog.php](https://github.com/grokability/snipe-it/blob/master/app/Models/Actionlog.php)
- Acceptance of a checkout (with an EULA signature) has its own table, `checkout_acceptances`, which has evolved through migrations: created `2018_07_28`, EULA added `2022_03_09`, note `2024_03_18`, `alert_on_response_id` `2025_06_05`, qty `2025_08_12`, and `2026_08_24_..._clean_stale_pending_acceptances`. — [GitHub code search, snipe-it database/migrations](https://github.com/grokability/snipe-it/tree/master/database/migrations)
- Users ask for what Snipe-IT's model lacks: reservations (#5081, 61 👍), parent/child locations and quantities (#4546, 53 👍), custom fields for non-asset types (#4261, 115 👍, 210 comments), and kits that include accessories and consumables (#8762). — [#5081](https://github.com/grokability/snipe-it/issues/5081); [#4546](https://github.com/grokability/snipe-it/issues/4546); [#4261](https://github.com/grokability/snipe-it/issues/4261); [#8762](https://github.com/grokability/snipe-it/issues/8762)

**Grocy and Homebox**
- Grocy's journals support undo. Code search finds `undone_timestamp` in `services/StockService.php`, `ChoresService.php` and `BatteriesService.php` and in the journal views, which suggests entries are marked undone rather than deleted. — [GitHub code search, grocy](https://github.com/grocy/grocy/blob/master/services/StockService.php)
- Homebox's most-requested open items are "Maintenance Plans (automated maintenance scheduling)" (#172, 37 👍) and "Reminder about lent objects" (#74). Lending and maintenance are its weak spots. — [#172](https://github.com/sysadminsmedia/homebox/issues/172); [#74](https://github.com/sysadminsmedia/homebox/issues/74)

### Inferences
- For STSO (Oracle):
  - Keep a live `LOANS` table plus a `LOAN_HISTORY` (or status-based) archive, as Koha does.
  - Add one append-only `ACTIVITY_EVENTS` table written by a single PL/SQL `record_event` procedure, modelled on Shelf's `use-record-event` rule. Give it columns `actor_id`, `actor_snapshot` (JSON/CLOB), `action`, `entity_type`, `entity_id`, `field`, `from_value`, `to_value`, `meta` and `occurred_at`. Do not give it FK cascades, so history survives deletions.
  - Store `original_due_date` separately from `due_date` so extensions do not hide late returns.
  - Derive "overdue", "expired request" and "pending approval" in views rather than duplicating them as stored statuses. Shelf does store OVERDUE, but sets it from a scheduled job.
  - Model "request an instrument *type*" (for example "any viola 15-inch") as an intent row that is converted into a specific instrument at hand-out, as Shelf's `BookingModelRequest` does. This fits the borrow-wizard flow.
  - Condition and maintenance: Shelf's problem reports and out-of-service events, and Homebox's top request for maintenance plans, show that a condition/repair log is expected. For an orchestra it should be a first-class table (repair, assessment, out-of-service window).

### Gaps
- InvenTree's stock tracking history model (`StockItemTracking`) was not inspected in detail.
- leihs's reservation and contract schema was not inspected.
- Koha's newer `bookings` table columns were not extracted. Only the `booking_id` FK on `issues` was confirmed.

## 3. Auth and accounts: roles, invites, SSO, password policy, 2FA, sessions, rate limiting and lockout

### Takeaway
Every mature project makes the following configurable rather than hard-coded:
- failed-login lockout (Snipe-IT defaults to 5 attempts; Koha and InvenTree have equivalent settings)
- short-lived, single-use password reset links and a cleanup job for them
- optional or enforced TOTP 2FA
- separate API throttles
- a small set of named roles explained in plain language

Koha's `ForcePasswordResetWhenSetByStaff` and InvenTree's "admin-created users start unverified, and the welcome-email reset verifies them" are the direct precedents for STSO's teacher-issued temporary passwords.

### Cited Findings
**Snipe-IT `.env.example` defaults**
- `LOGIN_MAX_ATTEMPTS=5` and `LOGIN_LOCKOUT_DURATION=60` (units not stated in the file); `LOGIN_AUTOCOMPLETE=false`. — [.env.example](https://github.com/grokability/snipe-it/blob/master/.env.example)
- Password reset settings: `RESET_PASSWORD_LINK_EXPIRES=15`, `PASSWORD_RESET_MAX_ATTEMPTS_PER_MIN=50`, `PASSWORD_CONFIRM_TIMEOUT=10800`, `INVITE_PASSWORD_LINK_EXPIRES=1500`. — [.env.example](https://github.com/grokability/snipe-it/blob/master/.env.example)
- Session and API settings: `SESSION_LIFETIME=12000`, `COOKIE_NAME=snipeit_session`, `API_THROTTLE_PER_MINUTE=120`, `API_TOKEN_EXPIRATION_YEARS=15`. — [.env.example](https://github.com/grokability/snipe-it/blob/master/.env.example)
- Other options: `REQUIRE_SAML=false`, LDAP settings, and `APP_LOCKED`. — [.env.example](https://github.com/grokability/snipe-it/blob/master/.env.example)
- The scheduler runs `auth:clear-resets` every fifteen minutes and `saml:clear_expired_nonces` weekly. — [app/Console/Kernel.php](https://github.com/grokability/snipe-it/blob/master/app/Console/Kernel.php)
- 2FA can be Disabled, Selective (users can turn it on or off if permitted, with per-user admin override) or Required for all users. It uses TOTP via Google2FA. — [Snipe-IT docs: Two-Factor Authentication](https://snipe-it.readme.io/docs/two-factor-authentication) (via web search); the Google2FA detail comes from [a third-party mirror](https://www.mintlify.com/grokability/snipe-it/admin/security)
- A category can require acceptance, in which case the user is emailed an EULA to accept for the checked-out asset. — [Snipe-IT docs: General Settings](https://snipe-it.readme.io/docs/general-settings) (via web search)

**Koha**
- Preference `FailedLoginAttempts`: "Block a patron's account if it reaches [N] failed login attempts." — [patrons.pref](https://github.com/Koha-Community/Koha/blob/main/koha-tmpl/intranet-tmpl/prog/en/modules/admin/preferences/patrons.pref)
- Preference `ForcePasswordResetWhenSetByStaff` can "Force/Don't force a staff created patron account to reset its password after its first OPAC login." — [patrons.pref](https://github.com/Koha-Community/Koha/blob/main/koha-tmpl/intranet-tmpl/prog/en/modules/admin/preferences/patrons.pref)
- Preferences `minPasswordLength` ("Login passwords for staff and patrons must be at least N characters long") and `RequireStrongPassword` (Require / Don't require). — [patrons.pref](https://github.com/Koha-Community/Koha/blob/main/koha-tmpl/intranet-tmpl/prog/en/modules/admin/preferences/patrons.pref)
- Preference `timeout`: "Inactivity timeout in seconds to automatically log out users" (accepts `1d`). Preference `StaffLoginRestrictLibraryByIP`. — [admin.pref](https://github.com/Koha-Community/Koha/blob/main/koha-tmpl/intranet-tmpl/prog/en/modules/admin/preferences/admin.pref)
- `borrowers` columns: `login_attempts` ("number of failed login attempts"), `password_expiration_date`, `secret` ("Secret for 2FA"), `auth_method enum('password','two-factor')` and `lastseen`. Table `borrower_password_recovery` holds `uuid` and `valid_until` ("a time limit on the password recovery attempt"). — [kohastructure.sql](https://github.com/Koha-Community/Koha/blob/main/installer/data/mysql/kohastructure.sql)
- A nightly `cleanup_database.pl --confirm --sessions ...` purges sessions. — [crontab.example](https://github.com/Koha-Community/Koha/blob/main/misc/cronjobs/crontab.example)
- Koha has Cypress tests for auth, including `t/cypress/integration/Auth/csrf.ts`. — [GitHub code search](https://github.com/Koha-Community/Koha/tree/main/t/cypress/integration)

**InvenTree**
- MFA supports TOTP plus static backup tokens and can be made mandatory in global settings. "Users created by an administrator start with an unverified address; completing the password reset from their welcome email verifies it, after which they can set up MFA on first login." — [docs/settings/MFA.md](https://github.com/inventree/InvenTree/blob/master/docs/docs/settings/MFA.md)
- While MFA is enforced, basic auth against the API is refused, tokens cannot be issued until MFA is set up, and "Enabling enforcement ends all existing user sessions immediately." — [MFA.md](https://github.com/inventree/InvenTree/blob/master/docs/docs/settings/MFA.md)
- Config settings: `INVENTREE_LOGIN_ATTEMPTS` ("Count of allowed login attempts before blocking user"), `INVENTREE_THROTTLE_ANON` (e.g. '20/minute'), `INVENTREE_THROTTLE_USER`, `INVENTREE_SESSION_COOKIE_SECURE` and `INVENTREE_COOKIE_SAMESITE`. The server refuses to start without `INVENTREE_SITE_URL` or `INVENTREE_ALLOWED_HOSTS`, and the docs warn that `*` allows Host-header spoofing. — [docs/start/config.md](https://github.com/inventree/InvenTree/blob/master/docs/docs/start/config.md)
- Permissions are View / Change / Add / Delete per *role*, assigned through *groups*. The docs list "Dangerous User Flags" (Staff, Superuser) separately. — [docs/settings/permissions.md](https://github.com/inventree/InvenTree/blob/master/docs/docs/settings/permissions.md)
- The docs include a threat model page with sections "Assumed Trust", "Possible Attack Vectors" and "Secure Development Cycle". — [threat_model.md](https://github.com/inventree/InvenTree/blob/master/docs/docs/concepts/threat_model.md)

**Shelf.nu**
- There are five roles (Owner, Administrator, Manager, Self service, Base), each described in plain language. For example, Self service "Books equipment and takes custody for themselves", while Base "Requests bookings for themselves. Cannot take custody."
- The roles doc contains a generated permission matrix (entity × action) and a "Reach" table. Permission checks go through `userHasPermission`, `requirePermission` and `requireMobilePermission`, and reach through `ROLE_POLICIES` and `resolveRoleAccess`. — [apps/docs/roles-and-permissions.md](https://github.com/Shelf-nu/shelf.nu/blob/main/apps/docs/roles-and-permissions.md)
- The table is regenerated by the `docs:roles` script (`tsx scripts/render-roles-doc.ts`). — [apps/webapp/package.json](https://github.com/Shelf-nu/shelf.nu/blob/main/apps/webapp/package.json)
- The `Invite` model has `inviteeEmail`, `inviteCode`, `roles[]`, `inviteMessage`, `status` (InviteStatuses) and `expiresAt`. Role changes are logged in `RoleChangeLog`. SSO is modelled by `SsoDetails`, and SCIM by `ScimToken` and `UserScimExternalId`. — [schema.prisma](https://github.com/Shelf-nu/shelf.nu/blob/main/packages/database/prisma/schema.prisma)
- The SSO docs cover Google Workspace, Microsoft Entra, Okta and Shibboleth. — [apps/docs/sso](https://github.com/Shelf-nu/shelf.nu/tree/main/apps/docs/sso)
- Rate limiting uses `hono-rate-limiter` (`apps/webapp/server/rate-limit.ts`) and also covers the `resend-otp` auth route. Limiter telemetry is throttled to one log per bucket per minute, with a hard cap of 5,000 tracked buckets "so the throttle cannot itself become the leak". — [rate-limit.ts](https://github.com/Shelf-nu/shelf.nu/blob/main/apps/webapp/server/rate-limit.ts); [package.json deps incl. input-otp](https://github.com/Shelf-nu/shelf.nu/blob/main/apps/webapp/package.json)

**Homebox and Part-DB**
- Homebox's most-reacted issue ever was "Add OIDC SSO Support" (#6, 107 reactions, now closed). "User/Account Management" (#439, 25 reactions) is still open. — [#6](https://github.com/sysadminsmedia/homebox/issues/6); [#439](https://github.com/sysadminsmedia/homebox/issues/439)
- Part-DB documents SAML SSO (`docs/installation/saml_sso.md`) and an optional OAuth2 server whose secret must be generated with `bin/console partdb:oauth:generate-secret`. — [docs/configuration.md](https://github.com/Part-DB/Part-DB-server/blob/master/docs/configuration.md)

### Inferences
- The STSO login design (teacher-registered accounts, temporary passwords, MOE-email restriction, temporary lockout with a timer) matches mainstream practice. Gaps compared with these projects:
  - **Force a password change on first login** after a teacher-set password (Koha `ForcePasswordResetWhenSetByStaff`).
  - Give reset and temporary credentials **short, single-use expiries** plus a **cleanup job**: Snipe-IT uses a 15-minute reset link and clears resets every 15 minutes; Koha's `borrower_password_recovery` has `valid_until`.
  - Purge **expired sessions** on a schedule and apply an inactivity timeout (Koha `timeout` with `cleanup_database.pl --sessions`).
  - Keep lockout thresholds in a **settings table**, not in code. Every project exposes them as config.
  - Rate-limit by **IP as well as by account** so attackers cannot lock out every student by spraying usernames. Shelf and InvenTree rate-limit per IP and per user.
  - **Log role changes** (Shelf `RoleChangeLog`) and **log login events** in the activity log.
- Copy Shelf's **plain-language role table** for STSO's roles (student, committee, teacher, admin). Better still, generate it from the same data the PL/SQL permission checks use, so docs and code cannot drift.
- Optional TOTP 2FA for **teachers only** (Snipe-IT's "Selective" mode) is a reasonable later step. Students on MOE email probably do not need it.

### Gaps
- Not verified: Koha's lockout reset mechanism (whether a lock clears after a password reset or needs staff), the units of Snipe-IT's lockout duration, and Snipe-IT's minimum password length and complexity settings.
- Whether Part-DB has 2FA (TOTP or WebAuthn) was not checked.
- Not researched: whether oracleapex.com allows `DBMS_SCHEDULER` jobs for session and token cleanup.

## 4. Notifications: overdue and due-soon reminders, job scheduling, templates and digests

### Takeaway
Every system runs reminders as **scheduled background jobs**, never in request handlers. Koha keeps a strict nightly order (renew, check in, fines, overdue notices), then an advance-notice job, then an hourly `process_message_queue.pl` that sends from a `message_queue` table with status and retry columns. Shelf uses a Postgres-backed job queue (pg-boss) with per-booking scheduled jobs: checkout reminder, check-in reminder, overdue handler, overdue reminder and auto-archive.

### Cited Findings
- Koha's `crontab.example` runs a nightly chain at 01:05: `expire_recalls.pl`, `overdue_recalls.pl`, `automatic_renewals.pl -c`, `automatic_checkin.pl`, `fines.pl`, `overdue_notices.pl -t`. Its comment reads "Sequence is important - renew what can be renewed, check things in if set to, charge fines for the rest, print fine amount into overdue notices". — [crontab.example](https://github.com/Koha-Community/Koha/blob/main/misc/cronjobs/crontab.example)
- `advance_notices.pl -c` runs daily at 01:10 to send due-soon notices. `process_message_queue.pl` runs hourly at :15. `holds/build_holds_queue.pl` runs hourly. `holds/cancel_expired_holds.pl` and `holds/auto_unsuspend_holds.pl` run daily. — [crontab.example](https://github.com/Koha-Community/Koha/blob/main/misc/cronjobs/crontab.example)
- Koha's `message_queue` table has `letter_id`, `letter_code`, `message_transport_type`, a `status` enum ('sent','pending','failed','deleted','printed','converted'), `time_queued`, `to_address`, `failure_code`, `send_attempts` and `retry_after` ("do not try to send this message again before this time"). — [kohastructure.sql](https://github.com/Koha-Community/Koha/blob/main/installer/data/mysql/kohastructure.sql)
- Snipe-IT runs `snipeit:expected-checkin`, `snipeit:expiring-alerts`, `snipeit:inventory-alerts` and `snipeit:upcoming-audits` daily, but only when `alerts_enabled` is on. — [app/Console/Kernel.php](https://github.com/grokability/snipe-it/blob/master/app/Console/Kernel.php)
- "Webhooks for events (checkin, checkout, expiration, ...)" is an open Snipe-IT request (#6405, 19 reactions). — [#6405](https://github.com/grokability/snipe-it/issues/6405)
- Shelf's booking worker registers handlers for `checkoutReminder`, `checkinReminder`, `overdueHandler`, `overdueReminder`, `autoArchiveHandler` and `autoArchiveExpiredHandler` on `QueueNames.bookingQueue`, and sends emails with subjects such as CHECKOUT_REMINDER, OVERDUE and OVERDUE_REMINDER. — [worker.server.ts](https://github.com/Shelf-nu/shelf.nu/blob/main/apps/webapp/app/modules/booking/worker.server.ts)
- Shelf's stack includes `pg-boss` for jobs, `@react-email/components` for templates, `nodemailer` and `expo-server-sdk` for push. — [apps/webapp/package.json](https://github.com/Shelf-nu/shelf.nu/blob/main/apps/webapp/package.json)
- `Booking.activeSchedulerReference` stores the scheduled job id so the job can be cancelled or rescheduled when dates change. — [schema.prisma](https://github.com/Shelf-nu/shelf.nu/blob/main/packages/database/prisma/schema.prisma)
- LibreBooking's `Jobs/` folder has `sendreminders.php` (start and end reminders via `ReminderStartEmail` and `ReminderEndEmail`), `sendmissedcheckin.php`, `sendseriesend.php`, `sendwaitlist.php`, `autorelease.php`, `deleteolddata.php` and `sessioncleanup.php`.
  - Each job calls `JobCop::EnsureCommandLine()` so it cannot be triggered over the web.
  - Each job exits early if `EMAIL_ENABLED` is false.
  — [Jobs/sendreminders.php](https://github.com/LibreBooking/librebooking/blob/main/Jobs/sendreminders.php)
- Homebox users want "Reminder about lent objects" (#74). LibreBooking's "Automatic users notifications" (#223) was requested and is now closed. — [Homebox #74](https://github.com/sysadminsmedia/homebox/issues/74); [LibreBooking #223](https://github.com/LibreBooking/librebooking/issues/223)

### Inferences
- STSO equivalent:
  - Create a `NOTIFICATION_QUEUE` table copying Koha's `message_queue` columns: status, attempts, `retry_after`, `failure_code`, template code.
  - Have PL/SQL procedures enqueue due-soon, overdue and approval messages in a fixed nightly order: mark overdue, then enqueue overdue notices, then enqueue due-soon notices.
  - Have a separate sender drain the queue with `APEX_MAIL`.
  - A queue plus status lets teachers see which reminders were sent or failed, and makes a retry safe.
- Store templates as rows (Koha "letters") with placeholders so teachers can edit the wording without code changes.
- A weekly **teacher digest** ("5 overdue, 3 pending approvals") costs little and covers what Snipe-IT's daily alert commands do.
- If the hosted APEX service cannot schedule jobs, a GitHub Actions cron that calls a protected ORDS endpoint could act as the scheduler, the way Snipe-IT relies on an external cron calling `schedule:run`. This needs verification.

### Gaps
- Koha email template ("letters" / Notices & Slips) and digest options were not extracted because koha-community.org could not be reached. Advance notices have digest options in the Koha manual, but this was not verified here.
- Shelf's exact reminder lead times (hours before start or end) were not extracted.

## 5. Import, export, labels and QR codes, and public API design

### Takeaway
Production systems all ship CSV import with column mapping, printable QR or barcode labels, and a versioned REST API with personal tokens and throttling. Users repeatedly ask for bulk edit, export and print, and a "found it" public page when a QR code is scanned by someone who is not logged in.

### Cited Findings
- The Snipe-IT API lives under `/api/v1`. It authenticates with Laravel Passport personal access tokens (Bearer), shown only once at creation and expiring after 15 years by default. The official docs warn the token should never be used in client-side JavaScript. Hardware checkout is `POST /api/v1/hardware/{id}/checkout`, targeting a user, asset or location, with an optional expected check-in date. — [Snipe-IT API overview](https://snipe-it.readme.io/reference/api-overview); [generating API tokens](https://snipe-it.readme.io/reference/generating-api-tokens) (via web search); mirror: [mintlify API auth](https://www.mintlify.com/grokability/snipe-it/api/authentication)
- Snipe-IT's API throttle defaults to `API_THROTTLE_PER_MINUTE=120`. — [.env.example](https://github.com/grokability/snipe-it/blob/master/.env.example)
- Shelf models imports as `AssetImport` (with `AssetImportStatus` and `AssetImportPhase`) and labels as `Qr`, `Barcode` (`BarcodeType`) and `PrintBatch`. `ReportFound` lets a finder report an asset. — [schema.prisma](https://github.com/Shelf-nu/shelf.nu/blob/main/packages/database/prisma/schema.prisma)
- Shelf's docs include `asset-import.md`, `import-column-mapping.md`, `labels-export.md`, `barcode-types-development-guide.md` and `scanner-drawer-development.md`. — [apps/docs](https://github.com/Shelf-nu/shelf.nu/tree/main/apps/docs)
- Shelf's dependencies include `@bwip-js/browser` and `qrcode-generator` for generating codes, `zxing-wasm` and `react-webcam` for camera scanning, and `csv-parse`, `chardet` and `iconv-lite` for robust CSV encoding detection. — [apps/webapp/package.json](https://github.com/Shelf-nu/shelf.nu/blob/main/apps/webapp/package.json)
- InvenTree CI regenerates the OpenAPI schema (`invoke dev.schema` → `schema.yml`), diffs it in the job summary, and has a `schema-push` job that commits schema changes. It also runs the `inventree-python` client tests against the server. A separate `import_export.yaml` workflow exists. — [qc_checks.yaml](https://github.com/inventree/InvenTree/blob/master/.github/workflows/qc_checks.yaml)
- Homebox requests: "Lost item page if a QR code is scanned but user is not signed in" (#13), "Better Labeling/Tagging" (#436, 18 reactions), and a label-generator bug (#1535). — [#13](https://github.com/sysadminsmedia/homebox/issues/13); [#436](https://github.com/sysadminsmedia/homebox/issues/436)
- Grocy's "Import/Export/Backup" request (#129) has 54 reactions. Part-DB users ask for "Export and print functions for all tables" (#618). — [Grocy #129](https://github.com/grocy/grocy/issues/129); [Part-DB #618](https://github.com/Part-DB/Part-DB-server/issues/618)

### Inferences
- STSO quick wins:
  - **CSV export** on every teacher list (APEX interactive reports already offer this, so expose and document it).
  - A **CSV import with a column-mapping preview** for new instruments and student rosters. Import is the main way to onboard a new school year.
  - **QR labels per instrument** that open a public "this instrument belongs to the orchestra, return to …" page when scanned without a login. This answers Homebox #13 and Shelf `ReportFound`.
- API design: keep ORDS endpoints under a version prefix (for example `/v1/`) and publish an OpenAPI description. ORDS can serve OpenAPI metadata, but this was not verified here. Never ship long-lived teacher tokens to the static site, following the Snipe-IT warning.

### Gaps
- The Snipe-IT CSV importer and label-generation docs were not reached.
- InvenTree's label and report plugin system was not inspected.

## 6. Testing, CI and code review (including rules for AI-agent contributions)

### Takeaway
Every active project runs GitHub Actions on each PR with lint, typecheck or static analysis, unit and integration tests against a real database (often a matrix of databases), end-to-end browser tests (Playwright or Cypress), security scanning (CodeQL or zizmor) and stale-issue bots. The closest small-team analogue to STSO's no-build JS is LibreBooking: `eslint --max-warnings 0`, `stylelint`, `prettier --check`, `node --test tests/Web/*.cjs`, `commitlint`, and Playwright in Docker. Projects now take explicit positions on AI-written code: Shelf and Snipe-IT ship agent instructions, and InvenTree flags PRs that carry AI attribution.

### Cited Findings
**Snipe-IT**
- Workflows: `tests-mysql.yml`, `tests-postgres.yml`, `tests-sqlite.yml`, `static-analysis.yml`, `SA-codeql.yml`, `ethicalcheck.yml`, `docker-ubuntu.yml`, `docker-alpine.yml`, `crowdin-upload.yml`, `dockerhub-description.yml`, `stale.yml`. — [.github/workflows](https://github.com/grokability/snipe-it/tree/master/.github/workflows)
- `tests-mysql.yml` starts a `mysql:5.7` service with a health check, runs a PHP version matrix and `php artisan test --parallel` (Pest), and uploads Laravel logs as artifacts. — [tests-mysql.yml](https://github.com/grokability/snipe-it/blob/master/.github/workflows/tests-mysql.yml)
- `static-analysis.yml` runs PHPStan and PHPMD with a result cache. — [static-analysis.yml](https://github.com/grokability/snipe-it/blob/master/.github/workflows/static-analysis.yml)
- CONTRIBUTING links an "AI Usage Policy". It also says the repo "ships with generated instructions from Laravel Boost: `AGENTS.md` and `CLAUDE.md` provide always-on guidance in addition to path-scoped rules in the `.ai/rules` directory". — [CONTRIBUTING.md](https://github.com/grokability/snipe-it/blob/master/CONTRIBUTING.md)

**Shelf.nu**
- Workflows: `test.yml`, `build.yml`, `deploy.yml`, `docs-build.yml`, `docs-deploy.yml`, `pr-readiness.yml`, `react-doctor.yml`, `ghcr_cleanup.yml`. — [.github/workflows](https://github.com/Shelf-nu/shelf.nu/tree/main/.github/workflows)
- `test.yml` has these jobs: ESLint, TypeScript, Vitest sharded 4 ways (`--shard=N/4`) with a gate job "All shards passed", package and companion tests, and "PR review tooling" tests. — [test.yml](https://github.com/Shelf-nu/shelf.nu/blob/main/.github/workflows/test.yml)
- `pr-readiness.yml` runs on `review_requested`. If the PR has unresolved review threads, it removes the review requests, comments to the author and sets a failed `PR readiness` status. It runs from the base branch via `pull_request_target` and "never checks out or runs PR code". Actions are pinned to commit SHAs. — [pr-readiness.yml](https://github.com/Shelf-nu/shelf.nu/blob/main/.github/workflows/pr-readiness.yml)
- CONTRIBUTING rules:
  - one change per PR
  - Conventional Commits enforced by a `commitlint` commit-msg hook (via lefthook)
  - `pnpm webapp:validate` before pushing
  - "CI is green"
  - "CodeRabbit reviewed every commit"
  - a review request signals that the PR is ready
  - the rules in `CLAUDE.md` and `.claude/rules/` "apply to human and AI-written code alike"
  — [CONTRIBUTING.md](https://github.com/Shelf-nu/shelf.nu/blob/main/CONTRIBUTING.md)
- `.claude/rules/` holds 46 short rule files. Examples:
  - process and security: `pin-actions-to-commit-shas.md`, `role-checks-go-through-permissions.md`, `org-scope-user-supplied-ids.md`, `api-payload-contracts-need-a-test-on-both-sides.md`, `data-fixes-ship-in-the-release.md`, `no-customer-data-in-public.md`, `follow-the-pr-process.md`, `self-improve-rules.md`
  - domain: `use-record-event.md`, `custody-and-bookings-never-overlap.md`
  - accessibility and UX: `use-auto-focus-hook.md`, `dialogs-answer-the-opening-that-asked.md`
  — [.claude/rules](https://github.com/Shelf-nu/shelf.nu/tree/main/.claude/rules)
- Shelf runs a Claude-powered **security reviewer** in a lefthook pre-commit hook on security-sensitive staged files. It looks for "cross-org IDORs, missing `requirePermission` gates, open redirects, missing Zod validation, audit-trail gaps". It is read-only, and the headless variant has no Bash or web tools so prompt injection in the diff has no exfiltration channel. — [apps/docs/security-review-agent.md](https://github.com/Shelf-nu/shelf.nu/blob/main/apps/docs/security-review-agent.md)
- Shelf's AGENTS.md describes:
  - co-located Vitest unit tests
  - running "only the affected tests" locally (`vitest --changed main`) and the full suite in CI
  - always using `--run`, because watch mode "consumes excessive memory"
  - factories in `test/factories`, shared mocks in `test/mocks`, and minimal mocking
  — [AGENTS.md](https://github.com/Shelf-nu/shelf.nu/blob/main/AGENTS.md)
- Shelf's dev dependencies include `@playwright/test`, `eslint-plugin-jsx-a11y`, `msw`, `@testing-library/*` and `react-doctor`. — [apps/webapp/package.json](https://github.com/Shelf-nu/shelf.nu/blob/main/apps/webapp/package.json)

**InvenTree**
- `qc_checks.yaml` jobs:
  - `paths-filter` (skips irrelevant jobs)
  - Style [prek], Style [Typecheck], Style [Documentation] (mkdocs build)
  - "Tests - API Schema Documentation"
  - "Tests - inventree-python"
  - DB tests on SQLite, PostgreSQL (with coverage) and MySQL
  - "Tests - Performance" (codspeed)
  - "Security [Zizmor]" (a GitHub Actions security linter)
  — [qc_checks.yaml](https://github.com/inventree/InvenTree/blob/master/.github/workflows/qc_checks.yaml)
- `migration_tests.yaml` runs `invoke dev.test --check --migrations` on SQLite, MySQL and PostgreSQL, so every schema migration is tested on every supported database. — [migration_tests.yaml](https://github.com/inventree/InvenTree/blob/master/.github/workflows/migration_tests.yaml)
- Other workflows: `scorecard.yaml` (OpenSSF Scorecard), `backport.yaml`, `check_translations.yaml`, `frontend.yaml`, `import_export.yaml`. The frontend uses `@playwright/test` and `@flakiness/playwright`, with Istanbul and Codecov coverage. — [.github/workflows](https://github.com/inventree/InvenTree/tree/master/.github/workflows); [src/frontend/package.json](https://github.com/inventree/InvenTree/blob/master/src/frontend/package.json)
- `slop_detect.yaml` uses `peakoss/anti-slop`. Its blocked terms include "Generated with [Claude Code]", "Co-Authored-By: Claude" and 🤖, and it blocks source branches `claude/*`, labelling matching PRs `warn:slop`. — [slop_detect.yaml](https://github.com/inventree/InvenTree/blob/master/.github/workflows/slop_detect.yaml)

**Homebox, LibreBooking, Part-DB, Koha and Grocy**
- Homebox workflows: `partial-backend.yaml`, `partial-frontend.yaml`, `e2e-partial.yaml`, `pull-requests.yaml`, `issue-gatekeeper.yml` (enforces internal issue templates), `upgrade-test.yaml` and several Docker publish workflows. The upgrade test starts the latest stable image, creates data, builds `main`, copies the data across and verifies it with Playwright, but it is currently commented out. — [upgrade-test.yaml](https://github.com/sysadminsmedia/homebox/blob/main/.github/workflows/upgrade-test.yaml); [issue-gatekeeper.yml](https://github.com/sysadminsmedia/homebox/blob/main/.github/workflows/issue-gatekeeper.yml)
- Homebox frontend scripts: `lint:ci` = `eslint ... --max-warnings 1`, and `test:ci` = Vitest. — [frontend/package.json](https://github.com/sysadminsmedia/homebox/blob/main/frontend/package.json)
- LibreBooking workflows: `phpunit.yml`, `integration-tests.yml`, `lint-and-analyse-php.yml`, `e2e.yml`, `release.yml`, `release-dry-run.yml`, `docs.yml`, `first-interaction.yml`, `stale.yml`. — [.github/workflows](https://github.com/LibreBooking/librebooking/tree/main/.github/workflows)
- LibreBooking's `e2e.yml` runs Playwright inside Docker on every PR with a 30-minute timeout and concurrency cancel, and uploads the Playwright report and failure artifacts. — [e2e.yml](https://github.com/LibreBooking/librebooking/blob/main/.github/workflows/e2e.yml)
- LibreBooking's package.json scripts: `lint:js` = `eslint --max-warnings 0 Web/scripts/`, `lint:css` = `stylelint`, `lint:format` = `prettier --check`, `test:js` = `node --test tests/Web/*.cjs`, `lint:commits` = `commitlint`. — [package.json](https://github.com/LibreBooking/librebooking/blob/main/package.json)
- LibreBooking still has open issues to "Improve code quality and the CI" (#538), "Investigate adding testing using Playwright" (#1130) and "replace synchronous AJAX call in reservation.js" (#1259). — [#538](https://github.com/LibreBooking/librebooking/issues/538); [#1130](https://github.com/LibreBooking/librebooking/issues/1130); [#1259](https://github.com/LibreBooking/librebooking/issues/1259)
- Part-DB workflows: `tests.yml`, `static_analysis.yml`, `javascript_analysis.yml`, `assets_artifact_build.yml`, `docker_build.yml`, `docker_frankenphp.yml`. — [.github/workflows](https://github.com/Part-DB/Part-DB-server/tree/master/.github/workflows)
- Koha has 81 files under `t/cypress/integration` (e.g. `Auth/csrf.ts`, `i18n_spec.ts`). Patches go through Bugzilla sign-off, and `koha-testing-docker` provides the full dev and test environment. — [GitHub code search](https://github.com/Koha-Community/Koha/tree/main/t/cypress/integration); [close-pr.yml](https://github.com/Koha-Community/Koha/blob/main/.github/workflows/close-pr.yml)
- Code search found no workflow files in `grocy/grocy`. — [GitHub code search](https://github.com/grocy/grocy)

### Inferences
- A minimal production-grade CI for STSO, copying LibreBooking and Shelf:
  1. `eslint --max-warnings 0` + `stylelint` + `prettier --check` on `web/` and the APEX JS/CSS.
  2. `node --test` for the existing Node tests.
  3. Playwright smoke tests against a Vercel preview URL, including `@axe-core/playwright` scans of the key pages. None of the surveyed projects showed axe in CI, so this would be ahead of them.
  4. A SQL-test job. The hosted APEX instance is not reachable from CI, so either run the SQL PASS/FAIL scripts against an Oracle Database Free container in Actions (unverified for our scripts) or keep them as a manual, documented pre-merge step.
  5. `commitlint` for Conventional Commits.
  6. Pin actions to SHAs and set `permissions: {}` by default (Shelf rule, InvenTree zizmor).
- For AI-agent development:
  - Extend AGENTS.md with **short path-scoped rule files**, as Shelf's `.claude/rules` and Snipe-IT's `.ai/rules` do. Each rule should state one invariant, such as "every state change calls `record_event`", "never trust a user-supplied id without scope", or "ORDS handlers must check the session". Add a `self-improve-rules` habit: when review finds a repeat bug, write a rule.
  - A read-only security-review agent on auth and ORDS-handler diffs (Shelf pattern) suits our risk profile, since it targets exactly the missing permission checks and IDOR bugs.
  - InvenTree's slop detection shows some upstream maintainers reject AI-attributed PRs. This does not affect our own repo, but it matters if the team contributes upstream.
- InvenTree's `migration_tests` and Homebox's upgrade test suggest a **re-runnable migration test** for STSO: run every SQL script in order on an empty schema, then on a copy of the previous release's schema, and check that the tests still pass.

### Gaps
- No surveyed project was confirmed to run axe-core or other automated accessibility tests in CI. Shelf relies on `eslint-plugin-jsx-a11y` and a written guideline.
- No visual regression tooling (Percy, Chromatic, Playwright screenshots) was found in the manifests examined.
- Code-review rules beyond Shelf (CODEOWNERS, required reviewers) were not checked because repo settings are not public.

## 7. Release, deploy, migrations, backups and monitoring

### Takeaway
Mature projects version their releases (Snipe-IT 8.x; LibreBooking runs semantic-release from Conventional Commits every month) and deploy through a staging step (Shelf: `dev` branch to Fly staging, `main` to production). They also ship a documented backup command with a retention policy (Snipe-IT, Part-DB, InvenTree) and offer Sentry error tracking, with a PII toggle in InvenTree. STSO has none of these, so these are the highest-value operational gaps.

### Cited Findings
- Shelf `deploy.yml`:
  - on push to `dev` or `main`, it builds a Docker image, then runs `flyctl deploy` with `COMMIT_SHA` as a build arg
  - `dev` goes to the `-staging` app and `main` to production
  - schema changes go through `pnpm db:prepare-migration` and `pnpm db:deploy-migration` (Prisma), and a rule `data-fixes-ship-in-the-release.md` requires data fixes to ship with the release
  — [deploy.yml](https://github.com/Shelf-nu/shelf.nu/blob/main/.github/workflows/deploy.yml); [AGENTS.md](https://github.com/Shelf-nu/shelf.nu/blob/main/AGENTS.md); [.claude/rules](https://github.com/Shelf-nu/shelf.nu/tree/main/.claude/rules)
- Shelf observability dependencies: `@sentry/react-router`, `pino` and `pino-pretty` (structured logs), `posthog-node` (product analytics) and `react-microsoft-clarity`. — [apps/webapp/package.json](https://github.com/Shelf-nu/shelf.nu/blob/main/apps/webapp/package.json)
- LibreBooking `release.yml` runs on a monthly cron (`0 17 3 * *`) and on demand, uses a protected `environment: release`, and runs `python-semantic-release` with `releaserc.toml`. A separate `release-dry-run.yml` exists. — [release.yml](https://github.com/LibreBooking/librebooking/blob/main/.github/workflows/release.yml)
- InvenTree `release.yaml` runs on release published. It pushes to a `stable` branch, builds the frontend, creates an SBOM (`anchore/sbom-action`), writes SHA and tag version files, and creates build attestations. — [release.yaml](https://github.com/inventree/InvenTree/blob/master/.github/workflows/release.yaml)
- InvenTree's Sentry settings are `INVENTREE_SENTRY_ENABLED`, `INVENTREE_SENTRY_DSN`, `INVENTREE_SENTRY_SAMPLE_RATE` and `INVENTREE_SENTRY_SEND_PII` ("Include personally-identifiable information ... in reported events"). Backups go to `INVENTREE_BACKUP_DIR`. — [docs/start/config.md](https://github.com/inventree/InvenTree/blob/master/docs/docs/start/config.md)
- Snipe-IT backups:
  - the scheduler runs `snipeit:backup` weekly and `backup:clean` daily
  - `.env.example` sets the retention: `ALL_BACKUP_KEEP_DAYS=7`, `DAILY_BACKUP_KEEP_DAYS=16`, `WEEKLY_BACKUP_KEEP_WEEKS=8`, `MONTHLY_BACKUP_KEEP_MONTHS=4`, `YEARLY_BACKUP_KEEP_YEARS=2`, `BACKUP_PURGE_OLDEST_AT_MEGS=5000`, with backup notification mail settings and S3 support
  — [Kernel.php](https://github.com/grokability/snipe-it/blob/master/app/Console/Kernel.php); [.env.example](https://github.com/grokability/snipe-it/blob/master/.env.example)
- Part-DB's `php bin/console partdb:backup --full /path/partdb_backup.zip` bundles config, attachments and the database dump. "If the database could not be dumped, the backup command aborts with an error and no backup file is written." The docs also list what a manual backup must include. — [docs/usage/backup_restore.md](https://github.com/Part-DB/Part-DB-server/blob/master/docs/usage/backup_restore.md)
- Security reporting: Snipe-IT takes reports through GitHub Security Advisories or email and publishes a supported-versions table. — [SECURITY.md](https://github.com/grokability/snipe-it/blob/master/SECURITY.md)
- Homebox publishes binaries and Docker images, including hardened and rootless variants, through separate workflows. — [.github/workflows](https://github.com/sysadminsmedia/homebox/tree/main/.github/workflows)

### Inferences
- STSO should:
  1. Tag releases (`vYYYY.MM.N` or semver) and keep a `CHANGELOG.md` generated from Conventional Commits (LibreBooking model).
  2. Treat Vercel preview deploys as "staging" for `web/`, and use a **separate APEX workspace or schema as staging** for SQL. Run SQL scripts there first, then in production (Shelf's two-environment flow).
  3. Number migrations and make them idempotent, and record applied versions in a `SCHEMA_VERSION` table. Prisma, Django and Laravel all keep an applied-migrations table.
  4. Add a **scheduled backup** (a weekly export of all tables to JSON or CSV through a protected ORDS endpoint or APEX data export, stored outside oracleapex.com) with a written restore runbook and a periodic restore test. Use Snipe-IT's retention numbers as a starting policy and Part-DB's "fail loudly, never write a partial backup" rule.
  5. Add front-end error tracking (Sentry browser SDK free tier, or a tiny ORDS `client_errors` endpoint) with **PII scrubbing off by default**, following InvenTree's `SEND_PII` flag, because users are students.
  6. Add a `SECURITY.md` explaining how to report issues.

### Gaps
- Not researched: whether oracleapex.com offers Data Pump export, scheduled jobs or outbound HTTP for off-site backups. This needs a separate check because it decides how backups can be done.
- Snipe-IT's upgrade script and migration command flow was not extracted.

## 8. Documentation: user, admin, contributor and in-app help

### Takeaway
The strongest projects keep docs **in the repo**, build them in CI, and generate the parts that drift from code: Shelf's roles matrix, InvenTree's settings, tags and filters and its API schema. They also separate user and admin guides from developer docs, and add a threat model and accessibility guidelines.

### Cited Findings
- Shelf `apps/docs` has 43 Markdown pages. Among them:
  - setup and deployment: `local-development.md`, `supabase-setup.md`, `deployment.md`, `docker.md`, `upgrading/supabase-api-keys.md`
  - roles, auth and accessibility: `roles-and-permissions.md`, `accessibility.md`, `sso/*`
  - data and engineering: `asset-import.md`, `import-column-mapping.md`, `labels-export.md`, `handling-errors.md`, `booking-conflict-queries.md`, `database-triggers.md`
  - process and agents: `pr-review.md`, `security-review-agent.md`, `watchdog.md`, `contributing.md`, `code-of-conduct.md`
  
  `docs-build.yml` and `docs-deploy.yml` build and publish them. — [apps/docs](https://github.com/Shelf-nu/shelf.nu/tree/main/apps/docs); [.github/workflows](https://github.com/Shelf-nu/shelf.nu/tree/main/.github/workflows)
- Shelf's agent and contributor guidance is `AGENTS.md` (about 12 KB, with sections on Key Commands, Testing Approach, Implementation Guidelines, Git Practices and Environment Reminders) plus `CLAUDE.md` (about 45 KB). — [AGENTS.md](https://github.com/Shelf-nu/shelf.nu/blob/main/AGENTS.md); [CLAUDE.md](https://github.com/Shelf-nu/shelf.nu/blob/main/CLAUDE.md)
- InvenTree's docs are MkDocs in `docs/`. CI builds them as "Style [Documentation]" and exports `inventree_settings.json`, `inventree_tags.yml` and `inventree_filters.yml` into the docs. The docs include a threat model, MFA, permissions and error codes. — [qc_checks.yaml](https://github.com/inventree/InvenTree/blob/master/.github/workflows/qc_checks.yaml); [docs/docs](https://github.com/inventree/InvenTree/tree/master/docs/docs)
- Snipe-IT's user, admin and API docs live on readme.io (snipe-it.readme.io), with a contributing overview and an AI usage policy. — [CONTRIBUTING.md](https://github.com/grokability/snipe-it/blob/master/CONTRIBUTING.md)
- Part-DB's docs are in `docs/` (Jekyll front matter), with `installation/*`, `upgrade/*`, `usage/backup_restore.md`, `usage/console_commands.md` and `configuration.md`. — [docs](https://github.com/Part-DB/Part-DB-server/tree/master/docs)
- Part-DB lets an admin configure `ERROR_PAGE_ADMIN_EMAIL` ("shown on the error page, who should be contacted") and toggle solution hints on error pages. — [docs/configuration.md](https://github.com/Part-DB/Part-DB-server/blob/master/docs/configuration.md)
- leihs keeps a `Roles.md` describing the demo login users, a wiki and a public scenario spec. — [leihs README](https://github.com/leihs/leihs/blob/master/README.md)

### Inferences
- STSO should split `docs/` into:
  - `user/` (students: how to borrow, return and reset a password)
  - `teacher/` (admin guide: register students, issue temporary passwords, approve, handle overdue, export, back up)
  - `dev/` (architecture, how to run SQL scripts, testing, releasing)
  - `security/` (threat model in InvenTree's format: assumed trust, attack vectors)
- In-app help: add a contact line on error pages (Part-DB pattern) and short contextual help in the borrow wizard. Generate the roles and permissions table from PL/SQL metadata, as Shelf does.

### Gaps
- No in-app help system (tours, contextual help) was examined in any project.

## 9. UI: component libraries, design systems, mobile and accessibility statements

### Takeaway
The projects split into a legacy jQuery/Bootstrap group (Snipe-IT: Bootstrap 3.4 + AdminLTE 2.4; Grocy: Bootstrap 4; Part-DB: Bootstrap 5 + Hotwire) and a modern headless-primitives group: Shelf (Tailwind + Radix + cva, shadcn-style), Homebox (shadcn-nuxt + reka-ui + Tailwind, plus a PWA) and InvenTree (React 19 + Mantine 9). Shelf is the only project with a written accessibility standard (WCAG 2.1 AA) backed by contrast-guaranteed status badges. Mobile is handled with responsive web, PWAs and camera scanning; Shelf alone has a native companion app.

### Cited Findings
- Snipe-IT front-end packages: `admin-lte ^2.4.18`, `bootstrap ^3.4.1`, `jquery ^3.7.1`, `bootstrap-table` and `jquery-ui`. It also lists `playwright`. — [package.json](https://github.com/grokability/snipe-it/blob/master/package.json)
- Grocy: `bootstrap ^4.5.2`, `jquery ^3.6.0`, DataTables, `@zxing/library` and `bwip-js` for barcodes. — [package.json](https://github.com/grocy/grocy/blob/master/package.json)
- Part-DB: `bootstrap ^5.1.3`, `@hotwired/turbo ^8`, Stimulus, DataTables (bs5), `tom-select`, `barcode-detector` and `@part-db/html5-qrcode`. — [package.json](https://github.com/Part-DB/Part-DB-server/blob/master/package.json)
- InvenTree frontend: `react ^19.3.1`, `@mantine/core ^9.9.1` plus Mantine charts, dates, modals, notifications and spotlight (a command palette), `mantine-datatable`, `@tabler/icons-react`, `@lingui/*` for i18n, `html5-qrcode`, and `@sentry/react`. — [src/frontend/package.json](https://github.com/inventree/InvenTree/blob/master/src/frontend/package.json)
- Homebox frontend: `nuxt 4.7.1`, `shadcn-nuxt 2.2.0`, `reka-ui 2.7.0`, `tailwindcss ^3.4.19`, `lucide-vue-next`, `vue-sonner` (toasts), `vaul-vue` (drawers), `@vite-pwa/nuxt` (PWA), `barcode-detector`, `@zxing/library`, `vue-i18n`. — [frontend/package.json](https://github.com/sysadminsmedia/homebox/blob/main/frontend/package.json)
- Shelf webapp:
  - `tailwindcss ^3.4.19` with `class-variance-authority`, `tailwind-merge` and `tailwindcss-animate`, plus Radix primitives (alert-dialog, dropdown-menu, popover, select, tabs, toast, tooltip…)
  - `cmdk` (command palette), `lucide-react`, `@tremor/react` and `recharts`, FullCalendar (including resource-timeline), `react-day-picker`, `framer-motion`
  - `eslint-plugin-jsx-a11y`
  — [apps/webapp/package.json](https://github.com/Shelf-nu/shelf.nu/blob/main/apps/webapp/package.json)
- Shelf's `accessibility.md` states: "We aim to meet WCAG 2.1 Level AA standards for all user-facing features". It requires 4.5:1 and 3:1 contrast. The `<Badge>` component darkens any status colour automatically, with tested ratios of 6.69:1 for IN_CUSTODY, 8.59:1 for CHECKED_OUT and 6.02:1 for AVAILABLE. Helpers `getContrastRatio`, `meetsWCAG_AA` and `getAccessibleTextColor` live in `app/utils/color-contrast.ts`. — [apps/docs/accessibility.md](https://github.com/Shelf-nu/shelf.nu/blob/main/apps/docs/accessibility.md)
- Shelf has a role-based **simple vs advanced asset index**: Self service and Base users default to `SIMPLE`, and Owner, Administrator and Manager to `ADVANCED`. — [roles-and-permissions.md](https://github.com/Shelf-nu/shelf.nu/blob/main/apps/docs/roles-and-permissions.md)
- Shelf ships `apps/companion`, an Expo mobile app with iOS and Android builds and e2e tests. — [root package.json](https://github.com/Shelf-nu/shelf.nu/blob/main/package.json)
- Homebox has an open bug "Dark theme: Input field borders have very low contrast, making forms difficult to use" (#1673). — [#1673](https://github.com/sysadminsmedia/homebox/issues/1673)
- Shelf has an open request for i18n (#2493) and one for multiple languages (#1443). InvenTree (Lingui) and Homebox (vue-i18n) ship i18n, and Koha has a Cypress `i18n_spec.ts`. — [Shelf #2493](https://github.com/Shelf-nu/shelf.nu/issues/2493); [Shelf #1443](https://github.com/Shelf-nu/shelf.nu/issues/1443)

### Inferences
- With no build step, STSO cannot adopt React or Vue component libraries directly. What it can copy is the **design-system discipline** of Shelf and shadcn:
  - a small set of CSS custom-property tokens (colour, spacing, radius, type scale)
  - a handful of documented components (button, badge, card, dialog, toast, table, empty state, skeleton)
  - variants defined in one place, the way `cva` does it
- Status badges for loan states should use contrast-checked colours plus text, never colour alone. Shelf's measured ratios are a good bar.
- Add a two-level UI by role: a simple view for students and an advanced table view for teachers (Shelf's SIMPLE vs ADVANCED index).
- Make the student site an installable **PWA** (Homebox's `@vite-pwa/nuxt` shows the expectation). Use the browser `BarcodeDetector` API with a ZXing fallback for QR scanning at hand-out, as Homebox and Part-DB do.
- Publish an accessibility statement (WCAG 2.1 AA target, known issues, contact), following Shelf's `accessibility.md`.
- Test dark mode and contrast in CI with axe to avoid Homebox's #1673.

### Gaps
- No public accessibility conformance statement (VPAT or WCAG report) was found for Snipe-IT, InvenTree, Homebox, Koha or LibreBooking. Koha's docs site, which may have one, could not be reached.
- I did not look at screenshots or live demos, so visual quality was not compared.

## 10. What issue trackers show users struggle with: top UX complaints and most-requested features

### Takeaway
Across projects, the most-reacted requests cluster around:
- reservations and self-service requests (Snipe-IT #5081 and #5994)
- flexible custom fields and kits (Snipe-IT #4261 and #8762, Shelf #1283)
- hierarchical locations (Snipe-IT #4546, Shelf #1327, Grocy #481)
- SSO and user management (Homebox #6 and #439)
- bulk edit and import/export/backup (Grocy #129 and #1020, Snipe-IT #3054)
- lending and maintenance reminders (Homebox #74 and #172)
- QR "lost item" pages (Homebox #13)
- booking a *type* rather than a specific unit (Shelf #1769)
- i18n (Shelf #2493)

Booking race conditions (LibreBooking #147) are the classic correctness bug.

### Cited Findings
- Snipe-IT top open issues by reactions:
  - #4261 Custom Fields for Non-Assets (115 👍, 144 total, 210 comments)
  - #5081 Reservations / schedule requests (61)
  - #4546 Parent and Child locations, and quantities (53)
  - #12554 Sale of Assets (51)
  - #5673 license subscriptions (50)
  - #5994 Self-Service asset checkout model (40 reactions, 58 comments, labelled "in development")
  - #8762 Predefined Kit should include accessories/consumables (35)
  - #1538 Checkout Consumable to Asset (34 reactions, 98 comments)
  - #663 HelpDesk/Ticket system
  - #6405 Webhooks for events
  — [#4261](https://github.com/grokability/snipe-it/issues/4261); [#5081](https://github.com/grokability/snipe-it/issues/5081); [#4546](https://github.com/grokability/snipe-it/issues/4546); [#5994](https://github.com/grokability/snipe-it/issues/5994); [#8762](https://github.com/grokability/snipe-it/issues/8762); [#1538](https://github.com/grokability/snipe-it/issues/1538)
- Snipe-IT closed but heavily discussed: #3054 "Bulk edit custom fields" (86 comments) and #7351 "Bulk checkout of accessories" (open, 23 comments). — [#3054](https://github.com/grokability/snipe-it/issues/3054); [#7351](https://github.com/grokability/snipe-it/issues/7351)
- Shelf top issues (low absolute counts): #912 consumable asset type with quantity, #561 multiple images per asset, #1209 bulk asset photo, #1769 book a type of asset without specifying the asset, #2493 i18n, #1327 hierarchical locations, #1283 flexible kit management, #1893 "Tiered Equipment Access Based on User Fields and Asset Tags", #486 public asset page. — [Shelf issues](https://github.com/Shelf-nu/shelf.nu/issues/912); [#1769](https://github.com/Shelf-nu/shelf.nu/issues/1769); [#1893](https://github.com/Shelf-nu/shelf.nu/issues/1893)
- Homebox all-time: #6 OIDC SSO (107 reactions, closed), #172 maintenance plans (37), #439 user/account management (25), #251 merge locations and items into one entity (18, closed), #436 better labelling (18), #18 quick actions and bulk quick actions (16, closed), #74 lent-object reminders (10), #13 lost-item page. — [#6](https://github.com/sysadminsmedia/homebox/issues/6); [#172](https://github.com/sysadminsmedia/homebox/issues/172); [#18](https://github.com/sysadminsmedia/homebox/issues/18)
- Grocy: #129 Import/Export/Backup (54 total reactions), #404 OCR receipts (37), #481 sublocations (20), #1020 bulk edit/delete master data (17), #1988 "Inventory Reconcile" workflow by location (14), #1022 minimum and desired stock. — [#129](https://github.com/grocy/grocy/issues/129); [#1020](https://github.com/grocy/grocy/issues/1020); [#1988](https://github.com/grocy/grocy/issues/1988)
- Part-DB: #324 pre-assigned common parameters (12), #572 take photos for parts (7), #1347 show free storage locations (7), #618 export and print for all tables (5). — [#618](https://github.com/Part-DB/Part-DB-server/issues/618); [#572](https://github.com/Part-DB/Part-DB-server/issues/572)
- InvenTree: #12064 repair orders, #7466 permissions refactor, #2038 webhook sender, #6262 websockets for notifications. — [#12064](https://github.com/inventree/InvenTree/issues/12064); [#7466](https://github.com/inventree/InvenTree/issues/7466)
- LibreBooking: #147 "Double bookings - Race condition" (closed), #495 "New install, cannot register admin" (closed), #223 automatic user notifications (closed), #92 upcoming dashboard enhancement. — [#147](https://github.com/LibreBooking/librebooking/issues/147); [#495](https://github.com/LibreBooking/librebooking/issues/495)

### Inferences
- Priorities for STSO implied by other projects' pain:
  1. Reservations and requests plus approval, with a waitlist when an instrument type is out (Snipe-IT's most-wanted missing feature).
  2. Prevent double-loans and double-bookings with **database constraints** (unique index on active loan per instrument, `SELECT ... FOR UPDATE` in PL/SQL), not just UI checks (LibreBooking #147).
  3. Kits/sets for instrument accessories (case, bow, rosin, mouthpiece) and consumables, with Snipe-IT #8762 and #1538 as the warning.
  4. Bulk actions for teachers (bulk check-in at term end, bulk reminders, bulk edit).
  5. Condition and repair tracking with maintenance reminders.
  6. Term-start roster import and year-end export and backup.
  7. Public QR "return this instrument" page.
  8. A "stocktake" or reconcile-by-location workflow for annual audits (Grocy #1988, Shelf `AuditSession`).
- Onboarding failures such as LibreBooking #495 ("cannot register admin") suggest testing the first-run path (first teacher account, first student) end to end.

### Gaps
- Reaction counts are low for Shelf, LibreBooking and InvenTree, so their rankings are weak signals.
- Koha's issue tracker (Bugzilla) could not be reached, so library-specific UX complaints (holds, notices) are not covered.
- I did not read issue comment threads, only titles and counts. The UX complaints are inferred from feature requests and a few explicit UI bugs (Homebox #1673, LibreBooking #1259).
