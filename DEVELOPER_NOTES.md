# KSAMJG TECHNOLOGIES PRIVATE LIMITED — Developer Notes / KT

Employee management, attendance, payroll, work-done, reports and backup web app, plus the public
company website. Live at **https://ksamjg.vidhainilam.com**.
Designed, developed & maintained by **Vidhai Nilam** (vidhainilam.com).

> **This repository is public.** Never commit passwords, `backend/.env`, databases (`*.db`, `*.sql`),
> `backups/`, `backend/uploads/` or temporary login lists. Ask the project owner for server access and
> live credentials.
>
> **Working rules agreed with the owner:** suggest a change before editing; new code must not change
> existing UI or flows; never `git push` or touch the live server without the owner's OK for that
> specific release.

---

## 1. Tech stack

| Layer | Tech |
|---|---|
| Frontend | Angular 22 (standalone components, signals, `@if/@for`), SCSS, Prettier, Vitest (`ng test`), Playwright (E2E) |
| Backend | Python 3, FastAPI, SQLAlchemy 2, Pydantic, JWT (python-jose), passlib |
| Database | **PostgreSQL** (local and live) through the pure-Python driver `pg8000`. Fallback: SQLite `backend/ksamjg.db` when `DATABASE_URL` is not set |
| Hosting | Hostinger VPS · Caddy (HTTPS, static site, `/api` proxy) · systemd `ksamjg-api` (uvicorn :8130) · systemd timer `ksamjg-backup` |
| App install | PWA: `manifest.webmanifest` + service worker `ksamjg-sw.js` ("📲 Install app" button) |

Why `pg8000`: it is pure Python, so it installs on machines where native database DLLs are blocked
(this is the case on the owner's Windows PC with App Control).

## 2. Folder structure

```
start.bat                Windows double-click launcher for LOCAL development only (see §3)
DEVELOPER_NOTES.md       this file
deploy/
  README.md              server layout + deploy / rollback steps
  ksamjg-backup.service  nightly database backup job (systemd)
  ksamjg-backup.timer    runs it at 02:00
backend/
  requirements.txt
  .env                   PRIVATE (git-ignored): DATABASE_URL, SECRET_KEY, CORS_ORIGINS, UPLOAD_DIR, BACKUP_DIR
  app/
    main.py              FastAPI app, CORS, routers, startup (create tables, upgrade_schema, seed)
    database.py          engine/session (pool_pre_ping on PostgreSQL) + upgrade_schema() (old SQLite steps)
    models.py            all tables (§5) + PERMISSIONS list
    schemas.py           Pydantic request/response models
    auth.py              JWT, password hashing, current_user, require(*perms)
    pagination.py        page/size/sort helper for list endpoints
    seed.py              first-run roles + superadmin (development only)
    backup_dump.py       builds a full .sql dump (PostgreSQL or SQLite)
    nightly_backup.py    `python -m app.nightly_backup` → BACKUP_DIR, keeps 30 days
    routers/             auth, users, roles, masters (stations, shifts, designations), employees,
                         attendance, salary (+advances), worklog, reports, me (staff), enquiries,
                         settings (website contact/social), pages (Terms & FAQ), backup
  tools/                 one-off admin scripts (run from backend/, see §5)
  uploads/               Aadhaar / ID-card photos (git-ignored)
frontend/
  public/                logos, favicons, manifest.webmanifest, ksamjg-sw.js, robots.txt, sitemap.xml
                         (sw.js / ngsw-worker.js / service-worker.js / safety-worker.js = old "kill-switch"
                          workers that remove stale caches – keep them)
  e2e/                   Playwright tests (mobile, tablet, desktop) + serve-api.mjs (test API on a DB copy)
  src/index.html         SEO meta, JSON-LD (KSAMJG + Vidhai Nilam as separate organisations), GA tag, splash
  src/main.ts            bootstrap, install-prompt capture, service-worker registration (not on localhost)
  src/styles.scss        global theme (light / white / dark), tables, popups, mobile layout
  src/app/
    core/api.ts          HttpClient wrapper, types, file download
    core/auth.ts         session, guards (authGuard, pwGuard, permGuard), interceptors
    core/backup.ts       Backup service: download now, daily auto-save to a chosen folder
    core/install.ts      "Install app" (Android/desktop prompt, iPhone "Add to Home Screen" help)
    shared/              data-table, pick (searchable dropdown), toast, doc-viewer, range-picker,
                         export / report-exports (CSV, Excel, PDF, Word), fmt helpers, month-sheet
    pages/               home (public site), legal (Terms/FAQ), login, shell (menu/layout), dashboard,
                         attendance, my-attendance, work-done, salary (payroll), reports, backup,
                         profile, details/* (Masters: stations, shifts, designations, employees,
                         users, roles, enquiries, website + Terms/FAQ editor)
    app.routes.ts        routes + guards
```

## 3. Run locally (Windows)

### Why `start.bat`?
`start.bat` is **only a convenience for running the project on a developer's Windows PC**. Double-click
it and it opens two windows (backend on :8000 and frontend on :4200) and then the browser. It loads the
database settings from `backend/.env`. **It is never used on the live server** – the server runs the API
with systemd and serves the built site with Caddy (see `deploy/README.md`). You can always run the same
two commands by hand instead (below).

### First-time setup
1. Install **Python 3.12+**, **Node.js 22+**, **PostgreSQL 17+**.
2. Create the local database (in `psql` as the `postgres` admin user):
   ```sql
   CREATE ROLE ksamjg LOGIN PASSWORD '<choose-a-local-password>';
   CREATE DATABASE ksamjg OWNER ksamjg;
   ```
3. Create `backend/.env` (never commit it):
   ```
   DATABASE_URL=postgresql+pg8000://ksamjg:<local-password>@127.0.0.1:5432/ksamjg
   ```
4. Install packages:
   ```bash
   cd backend
   python -m venv .venv                      # Windows has `py` if `python` is missing
   .venv/Scripts/pip install -r requirements.txt
   cd ../frontend
   npm install
   ```
   On first start the tables are created automatically, with a `superadmin` development login
   (`backend/app/seed.py`). To copy an existing SQLite database into PostgreSQL use
   `python -m tools.sqlite_to_pg` (§5).

### Every day
Double-click `start.bat`, **or** run in two terminals:
```bash
# terminal 1 – API on http://127.0.0.1:8000
cd backend
.venv/Scripts/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload --env-file .env

# terminal 2 – website on http://localhost:4200 (forwards /api to :8000)
cd frontend
npx ng serve --host 0.0.0.0
```
- Phone on the same Wi-Fi: `http://<pc-ip>:4200` (needs `--host 0.0.0.0`, as above).
- **`npx ng serve` vs `ng serve`:** `ng` is installed inside the project (`node_modules`), not globally.
  `npx` runs that project copy, so it always matches the project's Angular version. Plain `ng serve` only
  works after `npm install -g @angular/cli`. `npm start` does the same as `npx ng serve`.
- On Windows `--reload` sometimes stops reacting; just stop (Ctrl+C) and start the backend again.

### Quality checks (before asking to push)
```bash
cd frontend
npx prettier --write "src/**/*.{ts,html,scss,json}" "e2e/**/*.{ts,mjs}"
npm test                      # unit tests (Vitest)
npx ng build                  # production build → dist/frontend/browser
npm run e2e                   # Playwright: mobile, tablet, desktop; starts its own servers (:8011 API, :4310 site)
# E2E on PostgreSQL (throwaway DB filled from a copy of the local data):
E2E_PG_URL=postgresql+pg8000://ksamjg:<pw>@127.0.0.1:5432/ksamjg_e2e npm run e2e
```

## 4. Roles & permissions

- Permissions (JSON list on `roles.permissions`): `attendance`, `employees`, `stations`, `shifts`,
  `designations`, `salary`, `worklog`, `reports`, `users`, `roles`, `backup`.
- `roles.is_super` — locked Super Admin role, hidden from everyone else.
- `roles.read_only` — view-only: GETs allowed for the granted permissions, every write returns **403**
  (enforced in `auth.require()`; the UI hides add/edit/delete).
- Salary is visible only with the `salary` permission. Staff (no permissions, linked to an employee via
  `users.employee_id`) use `/api/me/*`, which never returns money.
- Non-super roles hide (deactivate) records instead of deleting them.
- Current setup: **Administrator** (S. Vijayakumar – full create/read/update/hide, salary, backup),
  **Viewer (All)** (Arjun – CEO, Jagan – Manager: view everything incl. salary, backup download),
  **Employee/staff** (own dashboard, own attendance, own profile).

## 5. Database (PostgreSQL)

Connection: `DATABASE_URL` in `backend/.env`. Live: role `ksamjg`, database `ksamjg` on the server's
127.0.0.1:5432. **The live database is the source of truth — never overwrite it with a local copy.**

| Table | Key columns | Notes |
|---|---|---|
| roles | name, permissions JSON, is_super, read_only | |
| users | username, password_hash, role_id, employee_id?, must_change_password, is_active, enquiries_seen_at | temp password → forced change at first login |
| stations | name, code (optional, unique), is_active | |
| shifts | shift_type (A/B/C/G/DS), details, start/end time | |
| designations | name, code, in_payroll | |
| employees | emp_code, name, designation_id, dob, joining_date, id_no, notes, gender, blood_group, salary_type (daily/monthly), per_day_salary, monthly_salary, in_payroll, status, aadhaar_file, pan_file (= ID card) | |
| attendance | employee_id + date (unique), status, station_id?, shift_id?, half_day, check_in?, check_out?, per_day_salary (snapshot), extra_amount, amount | amount = per-day (½ if half day) + extra |
| salaries | employee_id, date_from, date_to, days_present, extra_total, earned, earned_manual, allowances, deductions, advance, net_pay, status (generated/paid), paid_at | |
| advances | employee_id, date, amount, note, salary_id? | recovered from the next salary |
| work_logs | date, employee_id?, content, station_ids JSON, all_stations, created_by | |
| holidays | date (unique), name | display only ("H" column), no pay effect |
| enquiries | name, phone, email, company, message, is_read, created_at | home-page enquiry form |
| site_settings | key, value | website contact details and social links |
| site_pages | slug (terms / faq), content, updated_at, updated_by | editable Terms & FAQ |
| backup_logs | user_id, kind (manual / daily), created_at | who downloaded a backup and when |

**Schema changes:** there is no Alembic. New tables are created automatically at start-up
(`create_all`). For a new column on an existing table write a small, idempotent step that works on
PostgreSQL (e.g. `ALTER TABLE … ADD COLUMN IF NOT EXISTS …`) and run it once, after a `pg_dump`.
`upgrade_schema()` only contains the old SQLite-era steps and skips on PostgreSQL. Never drop data.

**Admin tools** (run from `backend/` with the `.env` loaded):
- `python -m tools.sqlite_to_pg --sqlite <file.db> --pg <url> [--force]` – copy SQLite → PostgreSQL, compares row counts.
- `python -m tools.import_attendance marks.json [--apply]` – import attendance marks from the Excel sheet (dry run without `--apply`).
- `python -m tools.recalc_month <from> <to> [--apply]` – re-price days at each employee's current per-day rate.

**Backups:**
- In the app: **Backup** page (menu, or *More* on phones) – "Download now" gives a full `.sql` file;
  on a desktop browser the user can choose a folder and the app saves one backup a day there when opened.
- On the server: nightly `.sql` at 02:00 in `/var/www/ksamjg/backups` (30 days kept) + a dump before every deploy.
- Restore: `psql -U ksamjg -d <empty database> -f ksamjg-backup-….sql`.

## 6. Main flows

- **Login** → `/api/auth/login` → JWT in localStorage. Interceptors: `authInterceptor` (adds the token,
  logs out on 401), `loadingInterceptor` (loader), `notifyInterceptor` (success / error toasts).
  `pwGuard` forces a password change when `must_change_password` is set. Logout → public home page.
  Unknown URLs redirect to the home page.
- **Attendance** → Register (employees × days 1 → 31, opens at today) and Records (list, newest first).
  Tap a cell → popup: Present / Half day / Absent / Clear, optional station and shift (plain dropdowns),
  check-in/out, extra amount. Any past date is editable. Tap a date header → holiday.
- **Payroll** → choose From/To → **Go** → *Calculate salary* (daily: sum of day amounts; monthly: fixed
  salary), skips `in_payroll = false`, subtracts pending advances. Allowances, deductions and earned are
  editable and kept on recalculation. Mark paid / unpaid; paid rows stay editable.
- **Work Done** → date, text, stations (one, many or all); report and exports.
- **Reports** → Attendance, Work Done, Employee; monthly, quarterly, custom range. Exports CSV / Excel /
  PDF / Word with logo + centred bold company name and the Vidhai Nilam footer (clickable in PDF).
- **Website** → public home page with services, enquiry form (alerts admins with bell + sound),
  contact / social links and Terms & FAQ editable in *Masters → Website*.
- **Install app** → Android/desktop Chrome or Edge show the install prompt; iPhone shows "Share → Add to Home Screen" steps.
- **Staff** → own dashboard (days worked, daily quote), own attendance, own profile – never salary.

## 7. Deploy (live)

Full steps, folder layout and rollback: **`deploy/README.md`**. In short:
- Server folder `/var/www/ksamjg/` with `repo/`, `backend/`, `frontend/`, `uploads/`, `backups/`, `releases/`.
- Always `pg_dump` and copy the current release into `releases/<date>/` first.
- Upload the **whole** `frontend/dist/frontend/browser` folder – never only `index.html`
  (otherwise the page is blank with "MIME type text/html" errors).
- `systemctl restart ksamjg-api`, then check `curl 127.0.0.1:8130/api/health` and log in.
- The VPS hosts other clients' sites: touch only KSAMJG folders, its own systemd units and its own Caddy block.

## 8. Conventions & gotchas

- Money is masked as `₹ ***00` with an eye toggle; exports contain full values.
- Mobile first: popups are bottom sheets ≤ 640px, tables become cards, menu becomes a bottom tab bar.
- Scrollbars are hidden everywhere except a thin horizontal bar on tables (`.table-wrap`, `.reg-wrap`).
  `<app-data-table [stickyFirst]="true">` keeps the first column and header fixed (Employees table).
- New CSS must be scoped (component `.scss` or a new class) so other pages don't change.
- Every popup uses the shared `.modal` + close (✕) styles in `styles.scss`.
- Windows: don't round-trip source files through PowerShell `Get-Content/Set-Content` (breaks ₹ and emoji).
- The service worker never caches `/api`; bump `CACHE` in `public/ksamjg-sw.js` if caching rules change.

---

## 9. API list

All URLs start with `/api`. "Perm" = permission the role needs (`require(...)`, any one of the listed).
Read-only roles may call GETs only. `—` = public (no login), `login` = any logged-in user.
Interactive docs while running locally: **http://127.0.0.1:8000/docs**.

### Health & auth (`routers/users.py`, `main.py`)
| Method | URL | Perm | Purpose |
|---|---|---|---|
| GET | /health | — | `{"status":"ok"}` – used after every deploy |
| POST | /auth/login | — | form `username`, `password` → JWT. Locked for a while after repeated failures (per user + IP) |
| GET | /auth/me | login | current user, role, permissions |
| POST | /auth/change-password | login | change own password (clears `must_change_password`) |
| GET | /permissions | login | list of all permission names (for the Roles screen) |

### Users & roles (`routers/users.py`)
| Method | URL | Perm | Purpose |
|---|---|---|---|
| GET | /users | users | paged list (q, sort, order, page, page_size) |
| POST | /users | users | create login (temp password, optional employee link) |
| PUT | /users/{id} | users | edit / reset password / activate-deactivate |
| GET | /users/employee-options | users | employees for the "link to employee" dropdown |
| GET | /roles | roles, users | list roles (Super Admin hidden from non-super) |
| POST | /roles | roles | create role (permissions, read_only) |
| PUT | /roles/{id} | roles | edit role |
| DELETE | /roles/{id} | roles | delete role (only if no user uses it) |

### Masters (`routers/masters.py`)
| Method | URL | Perm | Purpose |
|---|---|---|---|
| GET | /stations | stations | paged list |
| GET | /stations/options | attendance, stations, reports | dropdown list |
| POST | /stations | stations | add (name required, code optional & unique) |
| POST | /stations/bulk | stations | add many at once |
| PUT / DELETE | /stations/{id} | stations | edit / delete (non-super: hide) |
| GET | /shifts, /shifts/options | shifts (+attendance, reports for options) | list / dropdown |
| POST / PUT / DELETE | /shifts, /shifts/{id} | shifts | add / edit / delete |
| GET | /designations, /designations/options | employees (+attendance, reports for options) | list / dropdown |
| POST / PUT / DELETE | /designations, /designations/{id} | employees | add / edit / delete |

### Employees (`routers/employees.py`)
| Method | URL | Perm | Purpose |
|---|---|---|---|
| GET | /employees | employees | paged list (q, status, sort) – money hidden without `salary` |
| POST | /employees | employees | create (code generated) |
| PUT | /employees/{id} | employees | edit |
| DELETE | /employees/{id} | employees | delete (non-super: set inactive) |
| POST | /employees/{id}/documents/{kind} | employees | upload Aadhaar / ID-card photo (`kind` = aadhaar / idcard) |
| GET | /employees/{id}/documents/{kind} | employees | view photo |
| DELETE | /employees/{id}/documents/{kind} | employees | remove photo |

### Attendance & holidays (`routers/attendance.py`, `routers/extra.py`)
| Method | URL | Perm | Purpose |
|---|---|---|---|
| GET | /attendance/register?month=YYYY-MM | attendance | employees × days grid for the Register |
| GET | /attendance | attendance, reports | records list, newest first (filters: q, station, employee, shift, dates) |
| POST | /attendance | attendance | mark / update one day (present, half day, absent, station, shift, times, extra) |
| DELETE | /attendance/{id} | attendance | clear a day |
| GET | /attendance/employees | attendance | employees for marking |
| GET | /holidays?date_from&date_to | attendance, reports, salary | holiday list |
| POST | /holidays | attendance | set holiday (display only) |
| DELETE | /holidays/{date} | attendance | remove holiday |

### Payroll & advances (`routers/salary.py`)
| Method | URL | Perm | Purpose |
|---|---|---|---|
| GET | /salary | salary | payroll rows for a From/To period |
| POST | /salary/generate | salary | calculate salary for the period (keeps manual allowances / deductions / earned) |
| PUT | /salary/{id} | salary | edit earned, allowances, deductions, paid / unpaid |
| DELETE | /salary/{id} | salary | delete a payroll row |
| GET / POST | /salary/advances | salary | list / add advance |
| DELETE | /salary/advances/{id} | salary | delete an advance not yet recovered |

### Work done (`routers/worklog.py`)
| Method | URL | Perm | Purpose |
|---|---|---|---|
| GET | /worklog | worklog (staff: own) | list with filters |
| POST / PUT / DELETE | /worklog, /worklog/{id} | worklog | add / edit / delete |
| GET | /worklog/options | worklog | stations & employees for dropdowns |

### Reports (`routers/reports.py`)
| Method | URL | Perm | Purpose |
|---|---|---|---|
| GET | /reports/dashboard | login | KPI cards and attendance donut for a range |
| GET | /reports/trend | login | daily chart data |
| GET | /reports/monthly-attendance | reports | per-employee totals (month or custom range) |
| GET | /reports/monthly-attendance.csv | reports | CSV of the above |
| GET | /reports/salary.csv | salary | payroll CSV |
| GET | /reports/month-sheet | reports, salary | day-wise sheet used for Excel / PDF / Word exports |

### Staff self-service (`routers/me.py`) – never returns money
| Method | URL | Perm | Purpose |
|---|---|---|---|
| GET | /me/summary | login (linked employee) | days worked in a range |
| GET | /me/attendance | login | own attendance |
| GET | /me/profile | login | own profile |
| GET | /me/documents/{kind} | login | own ID photos |

### Website, enquiries, Terms & FAQ (`routers/extra.py`, `routers/pages.py`)
| Method | URL | Perm | Purpose |
|---|---|---|---|
| GET | /site | — | contact details and social links for the public site |
| PUT | /site | users | save them |
| POST | /enquiries | — | public enquiry form (max 5 per hour per IP) |
| GET | /enquiries | users | history, newest first |
| POST | /enquiries/{id}/read | users | mark read |
| DELETE | /enquiries/{id} | users | delete |
| GET | /enquiries/alerts | login (admins/viewers) | unread count for the bell (polled; skipped by the loader) |
| POST | /enquiries/seen | login | mark all as seen |
| GET | /pages/{slug} | — | Terms (`terms`) or FAQ (`faq`) content |
| PUT | /pages/{slug} | users | save Terms / FAQ |

### Backup (`routers/backup.py`)
| Method | URL | Perm | Purpose |
|---|---|---|---|
| GET | /backup/sql?kind=manual\|daily | backup | full `.sql` dump download (logged in `backup_logs`) |
| GET | /backup/status | backup | last backups (who, when) |

## 10. Key functions (where to look)

**Backend**
- `auth.py` – `hash_password`, `verify_password`, `create_token`, `get_current_user`, `require(*perms)`
  (permission check + read-only block).
- `routers/users.py` – `login` (with lockout `_locked`), `_guard_super` (nobody but Super Admin touches the Super Admin).
- `routers/attendance.py` – `mark` (amount = per-day snapshot, ½ on half day, + extra), `register`, `with_paid` (marks days already paid).
- `routers/salary.py` – `generate` (daily = sum of day amounts, monthly = `reports.fixed_pay`), `apply_advances`, `paid_till`, `paid_days`.
- `routers/reports.py` – `_period` (month / custom range), `_monthly`, `fixed_pay`, `month_sheet`.
- `routers/extra.py` – `_throttle` (enquiry spam limit), `_site` settings.
- `backup_dump.py` – `dump_sql(db)`; `nightly_backup.py` – server job.
- `pagination.py` – shared paging and sorting.

**Frontend**
- `core/api.ts` – all HTTP calls, `download()` for files.
- `core/auth.ts` – `Auth` service (token, user, `can(perm)`, `readOnly`), guards, the 3 interceptors.
- `core/backup.ts` – download now, choose folder, daily auto-save.
- `core/install.ts` – install prompt / iPhone help.
- `shared/data-table.ts` – table with paging, sort, cards on phones, `stickyFirst`.
- `shared/report-exports.ts` / `export.ts` – CSV, Excel, PDF, Word with logo and footer.
- `shared/height-var.ts` – keeps sticky headers below the top bar.
- `pages/attendance.ts` – Register, Records, mark popup; `pages/salary.ts` – Payroll; `pages/dashboard.ts` – charts.

## 11. Troubleshooting

| Problem | Cause | Fix |
|---|---|---|
| Blank page, console says *MIME type "text/html"* for `main-….js` / `styles-….css` | only `index.html` was uploaded, or old and new builds mixed | upload the **whole** `dist/frontend/browser` folder again; hard refresh (Ctrl+Shift+R) |
| Old screens after a deploy | browser / service-worker cache | hard refresh; if needed bump `CACHE` in `public/ksamjg-sw.js` and redeploy |
| "Server not reachable" / every call fails | API stopped | server: `systemctl status ksamjg-api`, `journalctl -u ksamjg-api -n 100`; local: restart the backend window |
| API won't start: database error | PostgreSQL down or wrong `DATABASE_URL` | `systemctl status postgresql`; check `backend/.env`; test with `psql -U ksamjg -h 127.0.0.1 ksamjg` |
| Login says too many attempts | lockout after repeated wrong passwords | wait ~15 minutes, or restart the API (lockout is in memory) |
| User forgot password | — | Masters → Users → edit → set a temp password (forced change at next login) |
| 403 on save | role is read-only or lacks the permission | Masters → Roles → tick the permission (Super Admin / Administrator) |
| Salary column shows `***00` | masked by design | eye icon; or the role lacks `salary` |
| Payroll total looks wrong | per-day rate changed after days were marked (each day keeps its own rate) | `python -m tools.recalc_month <from> <to>` (dry run) then `--apply`, then recalculate payroll |
| Backend changes not picked up locally | `--reload` stuck on Windows | Ctrl+C and start again |
| `python` not found (Windows) | not on PATH | use `py` or `.venv/Scripts/python` |
| E2E fails with `spawn UNKNOWN` | Windows App Control blocks Playwright's bundled Chromium | allow it, or run Playwright with installed Chrome (`channel: 'chrome'`) |
| ₹ / emoji turned into `â‚¹` in a file | file round-tripped through PowerShell | restore from git; edit with the editor or tools that keep UTF-8 |
| Backup "Choose folder" missing | browser has no folder access (Safari, Firefox, some phones) | use "Download now"; Chrome/Edge on desktop support daily folder save |
| Port 4200 / 8000 already in use | an old dev server is still running | close that window or end the process, then start again |
| Need to undo a bad release | — | see `DEPLOYMENT_KSAMJG.md` → Rollback |
