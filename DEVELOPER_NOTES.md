# KSAMJG TECHNOLOGIES PRIVATE LIMITED — Developer Notes / KT

Employee management, attendance, payroll, work-done and reports web app.
Developed & maintained by **Vidhai Nilam** (vidhainilam.com).

> This repository is public. Never commit passwords, `.env`, the database (`*.db`) or `backend/uploads/`.
> Ask the project owner for server access and live credentials.

## 1. Stack

| Layer | Tech |
|---|---|
| Frontend | Angular 22 (standalone components, signals, `@if/@for`), SCSS, Prettier, Vitest (`ng test`) |
| Backend | Python 3, FastAPI, SQLAlchemy 2, Pydantic, JWT (python-jose), passlib |
| Database | SQLite (`backend/ksamjg.db`), auto-created + auto-migrated at startup |
| Hosting | Linux VPS · systemd service `ksamjg-api` (uvicorn :8130) · Caddy (HTTPS + static files + `/api` proxy) |

## 2. Folder structure

```
backend/
  requirements.txt
  app/
    main.py         FastAPI app, CORS, router registration, startup (create tables, upgrade_schema, seed)
    database.py     engine/session + upgrade_schema()  ← in-place migrations
    models.py       all tables (see §5)
    schemas.py      Pydantic request/response models
    auth.py         JWT, password hashing, current_user, require(*perms)
    pagination.py   page/size/sort helper used by list endpoints
    seed.py         first-run roles + superadmin (dev only)
    routers/        auth/users/roles, masters (stations, shifts, designations), employees,
                    attendance, salary (+advances), worklog, reports, me (staff self-service)
  uploads/          Aadhaar / ID-card photos (git-ignored)
frontend/src/app/
  core/api.ts       HttpClient wrapper, types, file download / DocViewer
  core/auth.ts      session, guards (authGuard, pwGuard, permGuard), interceptors
  shared/           data-table, pick (searchable dropdown), toast, doc-viewer, range-picker,
                    export/report-exports (CSV/Excel/PDF/Word), fmt helpers, month-sheet
  pages/            home (public site), login, shell (layout/menu), dashboard, attendance,
                    my-attendance, work-done, salary, reports, profile, details/* (masters)
  app.routes.ts     routes + guards
start.bat           runs backend + frontend locally on Windows
```

## 3. Run locally

```bash
# backend
cd backend
python -m venv .venv
.venv/Scripts/pip install -r requirements.txt        # Linux: .venv/bin/pip
.venv/Scripts/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload

# frontend (proxies /api → :8000)
cd frontend
npm install
npx ng serve --host 0.0.0.0        # http://localhost:4200 (phone on same Wi-Fi: http://<pc-ip>:4200)
```

A fresh database is created and seeded with a `superadmin` dev login (see `backend/app/seed.py`).
Change it immediately on any shared/live install.

Quality checks before every push:

```bash
cd frontend
npx prettier --write "src/**/*.{ts,html,scss,json}"
npm run test -- --watch=false
npx ng build
npm run e2e                  # E2E: mobile, tablet, desktop – starts its own servers (:8011 API on a DB copy, :4310 site)
```

## 4. Roles & permissions

- Permissions (stored as a JSON list on `roles.permissions`): `attendance`, `employees`, `stations`,
  `shifts`, `designations`, `salary`, `worklog`, `reports`, `users`, `roles`.
- `roles.is_super` — locked Super Admin role, hidden from everyone else.
- `roles.read_only` — "View-only": every GET allowed for the granted permissions, all writes get **403**
  (enforced in `auth.require()`; the UI also hides add/edit/delete via the `.ro` class).
- **Salary visibility**: only roles with the `salary` permission ever see money. Staff (no permissions,
  linked to an employee via `users.employee_id`) use `/api/me/*` endpoints, which never return salary.
- Non-super roles "hide" (deactivate) records instead of deleting them.
- Current business setup: Administrator (full CRUD + salary), Viewer (read-only, all modules incl.
  salary), Employee/staff (own dashboard, own attendance, own profile only — no Work Done, no reports).

## 5. Database (SQLite)

| Table | Key columns | Notes |
|---|---|---|
| roles | name, permissions JSON, is_super, read_only | |
| users | username, password_hash, role_id, employee_id?, must_change_password, is_active | temp password → forced change at first login |
| stations | name, code (optional, unique), is_active | |
| shifts | shift_type (A/B/C/G/DS), details, start/end time | |
| designations | name, code, in_payroll | |
| employees | emp_code, name, designation_id, dob, joining_date, id_no, notes, gender, blood_group, salary_type (daily/monthly), per_day_salary, monthly_salary, in_payroll, status, aadhaar_file, pan_file (= ID card photo) | |
| attendance | employee_id, date (unique pair), station_id?, shift_id?, half_day, check_in?, check_out?, per_day_salary (snapshot), extra_amount, amount | amount = per-day (½ if half day) + extra |
| salaries | employee_id, date_from, date_to, days_present, extra_total, earned, earned_manual, allowances, deductions, advance, net_pay, status (generated/paid), paid_at | |
| advances | employee_id, date, amount, note, salary_id? | recovered by the next salary |
| work_logs | date, employee_id?, content, station_ids JSON, all_stations, created_by | station optional |
| holidays | date (unique), name | display only: grey "H" column in the register / day-wise sheet, no pay effect |
| enquiries | name, phone, email, company, message, is_read, created_at | public home-page form |
| site_settings | key, value | public contact details & social links, edited in Masters → Website |
| users.enquiries_seen_at | | per-user enquiry alert marker (bell + dashboard bar) |

**Migrations:** there is no Alembic. `database.upgrade_schema()` runs at startup and applies small,
idempotent steps (`ALTER TABLE … ADD COLUMN` if missing, table rebuilds when a column must become
nullable). To change the schema: edit `models.py`, then add a guarded step at the end of
`upgrade_schema()`. Never drop data in a step. Always back up the live DB before deploying.

## 6. Main flows

- **Login** → `/api/auth/login` (OAuth2 form) → JWT stored in localStorage. `authInterceptor` adds the
  token and logs out on 401; `loadingInterceptor` drives the top progress bar; `notifyInterceptor`
  shows success / warning / error toasts. `pwGuard` sends users with `must_change_password` to
  My Account until they set a new password.
- **Attendance** → grid (employees × dates). Tap a cell → popup: Present / Half-day, optional station,
  shift, check-in/out, extra amount (any shift). Saved per (employee, date); any past date editable.
- **Payroll** → choose From/To → **Go** → *Calculate salary* sums attendance amounts (daily) or uses the
  fixed monthly salary, excludes `in_payroll = false` employees/designations, subtracts pending
  advances. Allowances, deductions and earned can be edited by hand (kept on recalculation).
  Mark paid / back to unpaid. Reports read the same salary rows, so edits flow into reports.
- **Advances** → added per employee; deducted from the next calculated salary and linked to it.
- **Work Done** → admins record date, text and stations (one, many or all); Work Done report.
- **Reports** → Attendance, Work Done, Employee; ranges 7/30 days, month, quarter, custom.
  Exports CSV / Excel / PDF / Word with logo + centred bold company name, plain black-and-white
  tables and the "Software developed by Vidhai Nilam" footer.
- **Staff** → own dashboard (days worked, total working days, daily quote), own attendance, own profile.

## 7. Deploy / redeploy (live)

Layout on the server: code `/opt/ksamjg/backend`, venv `/opt/ksamjg/backend/.venv`,
env file `/opt/ksamjg/backend/.env` (`SECRET_KEY`, `CORS_ORIGINS`), DB `/opt/ksamjg/backend/ksamjg.db`,
uploads `/opt/ksamjg/backend/uploads`, static site `/var/www/ksamjg`, backups `/opt/ksamjg/backups`.

**The live database is the source of truth — never overwrite it with a local DB.**

1. `cd frontend && npx ng build` → `dist/frontend/browser/`.
2. On the server: back up `ksamjg.db` and the code to `/opt/ksamjg/backups/` (timestamped).
3. Replace only `backend/app/` and `/var/www/ksamjg/` contents; `pip install -r requirements.txt` if changed.
4. `systemctl restart ksamjg-api` → check `curl 127.0.0.1:8130/api/health` and `journalctl -u ksamjg-api`.
5. Caddy site block `ksamjg.vidhainilam.com` serves `/var/www/ksamjg` (SPA fallback to index.html) and
   proxies `/api/*` to `127.0.0.1:8130`. Validate with `caddy validate` before `systemctl reload caddy`.

DNS: `A` record `ksamjg` → server IP (Hostinger DNS for vidhainilam.com).

## 8. Conventions & gotchas

- Money is masked as `₹ ***00` with an eye toggle; exports contain full values.
- Mobile first: popups are bottom sheets ≤ 640px, dropdowns use `app-pick`, tables become cards.
- Windows: don't round-trip source files through PowerShell `Get-Content/Set-Content` (breaks ₹ and emoji).
- Keep every new popup using the shared `.modal` + `.m-x` close button styles in `styles.scss`.

## Database: PostgreSQL (since 19 Dec 2026)
- Live and local run on PostgreSQL via the pure-Python driver `pg8000`:
  `DATABASE_URL=postgresql+pg8000://ksamjg:<password>@127.0.0.1:5432/ksamjg` in `backend/.env` (never committed; `start.bat` loads it).
  Without `DATABASE_URL` the app falls back to SQLite (`backend/ksamjg.db`).
- New tables are created by `create_all` at start-up. `upgrade_schema()` only runs its old SQLite steps on SQLite – write future changes so they work on PostgreSQL.
- Tools (run from `backend/`): `python -m tools.sqlite_to_pg` (one-time copy SQLite → PostgreSQL, compares row counts),
  `python -m tools.import_attendance marks.json [--apply]` (Excel marks), `python -m tools.recalc_month <from> <to> [--apply]` (re-price days at current rates).
- E2E on PostgreSQL: `E2E_PG_URL=postgresql+pg8000://…/ksamjg_e2e npm run e2e` (a throwaway database, filled from a copy of the local data).
- Server layout and deploy steps: `deploy/README.md`.
