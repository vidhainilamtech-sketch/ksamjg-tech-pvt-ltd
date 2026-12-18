# KSAMJG TECHNOLOGIES PRIVATE LIMITED – Employee Management & Attendance System

Developed & Maintained by **Vidhai Nilam** · Target URL: https://ksamjg.vidhainilam.com

**Stack:** Angular 22 (frontend) · Python FastAPI + SQLAlchemy (backend) · SQLite by default (set `DATABASE_URL` for PostgreSQL/MySQL) · JWT auth

## Run locally

```powershell
# Backend (http://localhost:8000, API docs at /docs)
cd backend
py -m venv .venv
$env:DISABLE_SQLALCHEMY_CEXT='1'          # only needed where Windows App Control blocks compiled DLLs
.\.venv\Scripts\python -m pip install --no-binary sqlalchemy -r requirements.txt
.\.venv\Scripts\python -m app.seed        # creates initial accounts + 60 days sample attendance
.\.venv\Scripts\python -m uvicorn app.main:app --port 8000

# Frontend (http://localhost:4200, /api proxied to :8000)
cd frontend
npm install
npx ng serve
```

## Initial accounts

| Username | Password | Role | Access |
|---|---|---|---|
| superadmin | Admin@123 | Super Admin | Everything (locked role) |
| asstmgr1 | Asst@123 | Administrator | Everything except managing Super Admin accounts |
| manager | Manager@123 | Manager | Dashboard only until Super Admin grants permissions |
| asstmgr2 | Asst@123 | Assistant Manager | Dashboard only until Super Admin grants permissions |

Everyone signs in at `/login`. Change these passwords after first login (My Profile). Set `SECRET_KEY` in production.

## Roles & permissions
Roles are managed in **Details → Roles**. Each role is a set of permissions: Attendance, Stations, Shifts, Employees (incl. Aadhaar/PAN documents), Salary, Reports, Users, Roles. To give someone access, tick permissions on their role, or move them to another role in **Details → Users**. Only Super Admin can create, edit or assign Super Admin accounts.

## Features
- **Details**: Stations (name + code, both required; bulk add with one `Name, Code` per line), Shifts (A Morning, B Afternoon, C Night, G General, DS Double Shift asks for an extra amount when marking; all editable). 3 sample stations are pre-loaded (Airport SAP, Thirumangalam STM, Koyambedu SKO), edit or replace them when uploading the full list, Employees (name, DOB, gender, blood group, per-day salary, status, Aadhaar & PAN upload, PDF/JPG/PNG up to 5 MB, stored privately in `backend/uploads/` and only downloadable with the Employees permission), Users, Roles.
- **Attendance register**: employees as rows, days of the month as columns (newest first). Green ✓ = present, – = not marked. Clicking a cell opens a popup: station, shift, optional check-in/out times, read-only per-day salary, and for DS an **Extra amount** box (day's pay = per-day salary + extra). Saving marks the employee present; "Remove" unmarks. Future dates are locked. The **Records** tab lists every attendance entry, newest first, with filters.
- All tables: server-side pagination and click-to-sort.
- **Salary**: monthly earned = Σ day's pay, i.e. per-day salary (at the time of marking) + any DS extra. Example: 9 × ₹1,000 + (₹1,000 + ₹500) = ₹10,500; allowances/deductions; paid salaries are locked; CSV export.
- **MIS reports**: monthly days per employee by shift and earnings; CSV export.

## Production deployment
`npx ng build` → serve `frontend/dist/frontend/browser` with Nginx, and reverse-proxy `/api` to uvicorn (`--host 127.0.0.1 --port 8000`). Set `SECRET_KEY`, `DATABASE_URL` and `CORS_ORIGINS` as environment variables.
